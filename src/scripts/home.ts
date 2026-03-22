import { API_BASE_URL as HOME_API_BASE_URL } from './runtime-config.js';

export {};

console.log('HOME TS START');


interface Book {
  id: number;
  title: string;
  author: string;
  cover_image: string;
  price: number;
  rating: number;
  theme?: string;
  description?: string;
  reason?: string;
  match_score?: number | null;
}

interface ApiResponse {
  success: boolean;
  data: Book[];
}

interface PersonalizedBooksResponse {
  success: boolean;
  books: Book[];
}

interface HeroSlide {
  titleHtml: string;
  descriptionHtml: string;
  imageUrl: string;
  imageAlt: string;
  monthlyLabel: string;
  monthlyTitleHtml: string;
  ctaText: string;
  ctaHref: string;
}

// 베스트셀러 페이지네이션 상태
let bestsellersData: Book[] = [];
let currentFeaturedIndex = 0;
const MINI_TRACK_COUNT = 4;
const AUTO_ROTATE_MS = 6000;
let bestsellerAutoRotateTimer: number | null = null;
const CURATOR_ROTATE_MS = 7000;
const CURATOR_DISPLAY_COUNT = 5;
let curatorAutoRotateTimer: number | null = null;
let curatorPicksPool: Book[] = [];
const HOME_SECTION_CACHE_TTL_MS = 1000 * 60 * 5;
const HOME_POPULAR_CACHE_KEY = 'chaekmate_home_popular_cache';
const HOME_CURATOR_CACHE_KEY = 'chaekmate_home_curator_cache';
const HERO_ROTATE_MS = 6000;
let heroRotateTimer: number | null = null;
const HOME_BETA_WELCOME_STORAGE_KEY = 'chaekmate_beta_welcome_pending';
const HOME_BETA_WELCOME_DISMISS_DATE_KEY = 'chaekmate_beta_welcome_dismiss_date';
const HOME_TASTE_PROMPT_AFTER_LOGIN_KEY = 'chaekmate_taste_prompt_after_login';
const HOME_TASTE_SETUP_URL = '/taste-profile-setup.html';
const HOME_PERSONALIZATION_CONSENT_API_PATH = '/recommendations/personalization-consent/me';

const heroSlides: HeroSlide[] = [
  {
    titleHtml: '베타테스트, 함께 만들어 가요',
    descriptionHtml: '정식 출시 전, 베타 테스터 분들의 의견으로<br>ChaekMate를 더 빠르게 개선하고 있습니다.',
    imageUrl: 'https://images.unsplash.com/photo-1552664730-d307ca884978?w=1200',
    imageAlt: 'Beta testers',
    monthlyLabel: 'Beta Hub',
    monthlyTitleHtml: '피드백으로 완성되는<br>다음 버전',
    ctaText: '베타테스트 설문 바로가기',
    ctaHref: '/beta-hub.html',
  },
  {
    titleHtml: '지금의 감정에 맞는<br>한 권을 추천받아보세요',
    descriptionHtml: '읽고 싶은데 무엇을 읽어야 할지 모르겠다면<br>ChaekMate가 현재 관심사에 맞춰 도서를 큐레이션합니다.',
    imageUrl: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800',
    imageAlt: 'Reading Mood',
    monthlyLabel: "Editor's Choice",
    monthlyTitleHtml: '오늘의 집중을<br>만들어 주는 책',
    ctaText: '맞춤 추천 보기',
    ctaHref: '/recommend.html',
  },
  {
    titleHtml: '문장으로 시작해<br>취향으로 완성하는 독서',
    descriptionHtml: '인상 깊은 문장을 기록하고 공유하면<br>비슷한 취향의 독자와 책을 더 깊게 만날 수 있습니다.',
    imageUrl: 'https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=800',
    imageAlt: 'Book Community',
    monthlyLabel: 'Sentence Pick',
    monthlyTitleHtml: '마음을 남기는<br>이번 달의 문장',
    ctaText: '문장 SNS 가기',
    ctaHref: '/sentence-sns.html',
  },
];
let hiddenFeatureTrackIndex = 0;
let hiddenMiniTrackIndex = 0;

const normalizeIndex = (index: number, total: number): number => {
  if (total <= 0) return 0;
  return ((index % total) + total) % total;
};

const getNextTrackBooks = (books: Book[], baseIndex: number, count: number): Array<{ book: Book; index: number; rank: number; order: number }> => {
  const total = books.length;
  const items: Array<{ book: Book; index: number; rank: number; order: number }> = [];
  if (total === 0) return items;

  for (let offset = 1; offset <= count; offset += 1) {
    const index = normalizeIndex(baseIndex + offset, total);
    items.push({
      book: books[index],
      index,
      rank: index + 1,
      order: offset - 1,
    });
  }

  return items;
};

const readHomeSectionCache = <T>(key: string): T | null => {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expiresAt?: number; data?: T } | null;
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()) {
      sessionStorage.removeItem(key);
      return null;
    }
    return parsed.data ?? null;
  } catch {
    return null;
  }
};

const writeHomeSectionCache = <T>(key: string, data: T): void => {
  try {
    sessionStorage.setItem(key, JSON.stringify({
      expiresAt: Date.now() + HOME_SECTION_CACHE_TTL_MS,
      data,
    }));
  } catch {
    // ignore cache write failure
  }
};

const waitForNextFrame = (): Promise<void> => new Promise((resolve) => {
  window.requestAnimationFrame(() => resolve());
});

const updateMiniRankAnchors = (container: Element): void => {
  const miniCards = container.querySelectorAll('.bestseller-mini-card');
  miniCards.forEach((card) => {
    const cardEl = card as HTMLElement;
    const imgEl = cardEl.querySelector('.mini-cover') as HTMLImageElement | null;
    if (!imgEl) return;

    const applyPosition = (): void => {
      const cw = cardEl.clientWidth;
      const ch = cardEl.clientHeight;
      const iw = imgEl.naturalWidth;
      const ih = imgEl.naturalHeight;
      if (!cw || !ch || !iw || !ih) return;

      const cardRatio = cw / ch;
      const imgRatio = iw / ih;

      let renderedW = cw;
      let renderedH = ch;
      if (imgRatio > cardRatio) {
        renderedH = cw / imgRatio;
      } else {
        renderedW = ch * imgRatio;
      }

      const offsetX = (cw - renderedW) / 2;
      const offsetY = (ch - renderedH) / 2;

      cardEl.style.setProperty('--mini-img-offset-x', `${offsetX}px`);
      cardEl.style.setProperty('--mini-img-offset-y', `${offsetY}px`);
    };

    if (imgEl.complete && imgEl.naturalWidth > 0) {
      applyPosition();
    } else {
      imgEl.addEventListener('load', applyPosition, { once: true });
    }
  });
};

const stopBestsellerAutoRotate = (): void => {
  if (bestsellerAutoRotateTimer !== null) {
    window.clearInterval(bestsellerAutoRotateTimer);
    bestsellerAutoRotateTimer = null;
  }
};

const startBestsellerAutoRotate = (containerSelector: string): void => {
  stopBestsellerAutoRotate();
  if (bestsellersData.length <= 1) return;

  bestsellerAutoRotateTimer = window.setInterval(() => {
    currentFeaturedIndex = normalizeIndex(currentFeaturedIndex + 1, bestsellersData.length);
    renderBestsellers(bestsellersData, containerSelector);
  }, AUTO_ROTATE_MS);
};

const resetBestsellerAutoRotate = (containerSelector: string): void => {
  startBestsellerAutoRotate(containerSelector);
};

const renderHeroSlide = (slide: HeroSlide): void => {
  const heroTitle = document.querySelector('.hero-title') as HTMLElement | null;
  const heroDescription = document.querySelector('.hero-description') as HTMLElement | null;
  const heroImage = document.querySelector('.hero-image') as HTMLImageElement | null;
  const monthlyLabel = document.querySelector('.monthly-pick-label') as HTMLElement | null;
  const monthlyTitle = document.querySelector('.monthly-pick-title') as HTMLElement | null;
  const heroCta = document.querySelector('.hero-cta') as HTMLButtonElement | null;
  if (!heroTitle || !heroDescription || !heroImage || !monthlyLabel || !monthlyTitle || !heroCta) return;

  heroTitle.innerHTML = slide.titleHtml;
  heroDescription.innerHTML = slide.descriptionHtml;
  heroImage.src = slide.imageUrl;
  heroImage.alt = slide.imageAlt;
  monthlyLabel.textContent = slide.monthlyLabel;
  monthlyTitle.innerHTML = slide.monthlyTitleHtml;
  heroCta.innerHTML = `${slide.ctaText} <i class="fa-solid fa-arrow-right"></i>`;
  heroCta.onclick = () => { location.href = slide.ctaHref; };
};

const initHeroCarousel = (): void => {
  if (heroSlides.length <= 1) return;
  let activeIndex = 0;
  let isHeroPaused = false;
  renderHeroSlide(heroSlides[activeIndex]);

  const heroBanner = document.getElementById('hero-banner');
  const start = (): void => {
    if (isHeroPaused) return;
    if (heroRotateTimer !== null) window.clearInterval(heroRotateTimer);
    heroRotateTimer = window.setInterval(() => {
      activeIndex = normalizeIndex(activeIndex + 1, heroSlides.length);
      renderHeroSlide(heroSlides[activeIndex]);
    }, HERO_ROTATE_MS);
  };
  const stop = (): void => {
    if (heroRotateTimer !== null) {
      window.clearInterval(heroRotateTimer);
      heroRotateTimer = null;
    }
  };

  if (heroBanner && !heroBanner.querySelector('.hero-controls')) {
    const controls = document.createElement('div');
    controls.className = 'hero-controls';
    controls.innerHTML = `
      <button type="button" class="hero-control-btn prev" aria-label="이전 배너">◀</button>
      <button type="button" class="hero-control-btn toggle" aria-label="자동 전환 중단">❚❚</button>
      <button type="button" class="hero-control-btn next" aria-label="다음 배너">▶</button>
    `;
    heroBanner.appendChild(controls);

    const prevBtn = controls.querySelector('.hero-control-btn.prev') as HTMLButtonElement | null;
    const nextBtn = controls.querySelector('.hero-control-btn.next') as HTMLButtonElement | null;
    const toggleBtn = controls.querySelector('.hero-control-btn.toggle') as HTMLButtonElement | null;

    prevBtn?.addEventListener('click', () => {
      activeIndex = normalizeIndex(activeIndex - 1, heroSlides.length);
      renderHeroSlide(heroSlides[activeIndex]);
      start();
    });
    nextBtn?.addEventListener('click', () => {
      activeIndex = normalizeIndex(activeIndex + 1, heroSlides.length);
      renderHeroSlide(heroSlides[activeIndex]);
      start();
    });
    toggleBtn?.addEventListener('click', () => {
      isHeroPaused = !isHeroPaused;
      if (isHeroPaused) {
        stop();
        toggleBtn.textContent = '▶';
        toggleBtn.setAttribute('aria-label', '자동 전환 재생');
      } else {
        toggleBtn.textContent = '❚❚';
        toggleBtn.setAttribute('aria-label', '자동 전환 중단');
        start();
      }
    });
  }

  heroBanner?.addEventListener('mouseenter', stop);
  heroBanner?.addEventListener('mouseleave', () => {
    if (!isHeroPaused) start();
  });
  start();
};

const syncHiddenTracks = (baseIndex: number, totalBooks: number): void => {
  const normalized = normalizeIndex(baseIndex, totalBooks);
  hiddenFeatureTrackIndex = normalized;
  hiddenMiniTrackIndex = normalized;
  currentFeaturedIndex = normalized;
};

const ensureBestsellerStage = (container: Element): void => {
  const stage = container.querySelector('.bestseller-stage');
  if (stage) return;

  container.innerHTML = `
    <div class="bestseller-stage">
      <button type="button" class="bestseller-side-nav prev" aria-label="이전 도서">❮</button>
      <article class="bestseller-feature">
        <div class="feature-cover-wrap" data-book-id="">
          <img src="" alt="" class="feature-cover">
        </div>
        <div class="feature-info">
          <p class="feature-rank"></p>
          <h4 class="feature-title"></h4>
          <p class="feature-author"></p>
          <p class="feature-price"></p>
        </div>
      </article>
      <div class="bestseller-mini-track"></div>
      <button type="button" class="bestseller-side-nav next" aria-label="다음 도서">❯</button>
    </div>
  `;
};

const bindBestsellerStageEvents = (container: Element, containerSelector: string): void => {
  const stage = container.querySelector('.bestseller-stage') as HTMLElement | null;
  if (!stage || stage.dataset.bound === '1') return;

  stage.dataset.bound = '1';
  stage.addEventListener('mouseenter', stopBestsellerAutoRotate);
  stage.addEventListener('mouseleave', () => startBestsellerAutoRotate(containerSelector));

  const featureCover = container.querySelector('.feature-cover-wrap') as HTMLElement | null;
  const featureCard = container.querySelector('.bestseller-feature') as HTMLElement | null;
  featureCover?.addEventListener('click', () => {
    const id = parseInt(featureCover.dataset.bookId || '0', 10);
    if (id > 0) {
      window.location.href = `/book-detail.html?id=${id}`;
    }
  });
  featureCard?.addEventListener('click', () => {
    const id = parseInt(featureCard.dataset.bookId || '0', 10);
    if (id > 0) {
      window.location.href = `/book-detail.html?id=${id}`;
    }
  });

  const prevBtn = container.querySelector('.bestseller-side-nav.prev');
  const nextBtn = container.querySelector('.bestseller-side-nav.next');
  prevBtn?.addEventListener('click', () => {
    runBestsellerTransition(hiddenFeatureTrackIndex - 1, bestsellersData, containerSelector);
    resetBestsellerAutoRotate(containerSelector);
  });
  nextBtn?.addEventListener('click', () => {
    runBestsellerTransition(hiddenFeatureTrackIndex + 1, bestsellersData, containerSelector);
    resetBestsellerAutoRotate(containerSelector);
  });
};

const updateBestsellerView = (books: Book[], containerSelector: string): void => {
  const container = document.querySelector(containerSelector);
  if (!container) {
    console.log('Container not found:', containerSelector);
    return;
  }

  if (books.length === 0) {
    container.innerHTML = '<p style="color:#777;">베스트셀러가 없습니다.</p>';
    return;
  }

  ensureBestsellerStage(container);
  bindBestsellerStageEvents(container, containerSelector);

  const totalBooks = books.length;
  const featuredIndex = normalizeIndex(hiddenFeatureTrackIndex, totalBooks);
  const featuredBook = books[featuredIndex];
  const nextTrackBooks = getNextTrackBooks(books, hiddenMiniTrackIndex, MINI_TRACK_COUNT);

  const featureCoverWrap = container.querySelector('.feature-cover-wrap') as HTMLElement | null;
  const featureCard = container.querySelector('.bestseller-feature') as HTMLElement | null;
  const featureCover = container.querySelector('.feature-cover') as HTMLImageElement | null;
  const featureRank = container.querySelector('.feature-rank') as HTMLElement | null;
  const featureTitle = container.querySelector('.feature-title') as HTMLElement | null;
  const featureAuthor = container.querySelector('.feature-author') as HTMLElement | null;
  const featurePrice = container.querySelector('.feature-price') as HTMLElement | null;
  const miniTrack = container.querySelector('.bestseller-mini-track') as HTMLElement | null;

  if (!featureCoverWrap || !featureCard || !featureCover || !featureRank || !featureTitle || !featureAuthor || !featurePrice || !miniTrack) {
    return;
  }

  const applyFeatureBook = (book: Book, rank: number): void => {
    featureCoverWrap.dataset.bookId = String(book.id);
    featureCard.dataset.bookId = String(book.id);
    featureCover.src = book.cover_image;
    featureCover.alt = book.title;
    featureRank.textContent = String(rank);
    featureTitle.textContent = book.title;
    featureAuthor.textContent = book.author;
    featurePrice.textContent = `${book.price.toLocaleString()}원`;
  };

  applyFeatureBook(featuredBook, featuredIndex + 1);

  miniTrack.innerHTML = nextTrackBooks.map((item) => {
    return `
      <button type="button" class="bestseller-mini-card" data-index="${item.index}" data-book-id="${item.book.id}" style="--stagger:${item.order}">
        <span class="mini-rank">${item.rank}</span>
        <img src="${item.book.cover_image}" alt="${item.book.title}" class="mini-cover">
      </button>
    `;
  }).join('');

  const miniCards = container.querySelectorAll('.bestseller-mini-card');
  miniCards.forEach((card) => {
    card.addEventListener('mouseenter', () => {
      const target = card as HTMLElement;
      const index = parseInt(target.dataset.index || '0', 10);
      const previewIndex = Number.isNaN(index) ? featuredIndex : normalizeIndex(index, totalBooks);
      const previewBook = books[previewIndex];
      applyFeatureBook(previewBook, previewIndex + 1);
    });
    card.addEventListener('mouseleave', () => {
      const restoreIndex = normalizeIndex(hiddenFeatureTrackIndex, totalBooks);
      const restoreBook = books[restoreIndex];
      applyFeatureBook(restoreBook, restoreIndex + 1);
    });
    card.addEventListener('click', () => {
      const target = card as HTMLElement;
      const bookId = parseInt(target.dataset.bookId || '0', 10);
      if (bookId > 0) {
        window.location.href = `/book-detail.html?id=${bookId}`;
      }
    });
  });

  updateMiniRankAnchors(container);
};

const runBestsellerTransition = (
  nextIndex: number,
  books: Book[],
  containerSelector: string,
): void => {
  if (books.length === 0) return;
  syncHiddenTracks(nextIndex, books.length);
  requestAnimationFrame(() => {
    updateBestsellerView(books, containerSelector);
  });
};

const fetchBooks = async (endpoint: string, token?: string | null): Promise<Book[]> => {
  try {
    const headers: HeadersInit = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(HOME_API_BASE_URL + endpoint, { headers });
    if (!response.ok) {
      console.error('Home books fetch failed:', endpoint, response.status);
      return [];
    }
    const data: ApiResponse = await response.json();
    return data.data || [];
  } catch (error) {
    console.error('Error:', error);
    return [];
  }
};

// V-BOOKS 스타일 베스트셀러 렌더링
const renderBestsellers = (books: Book[], containerSelector: string): void => {
  if (books.length === 0) {
    const container = document.querySelector(containerSelector);
    if (container) {
      container.innerHTML = '<p style="color:#777;">베스트셀러가 없습니다.</p>';
    }
    return;
  }

  syncHiddenTracks(currentFeaturedIndex, books.length);
  updateBestsellerView(books, containerSelector);
  console.log('Rendered', books.length, 'bestsellers');
};

// V-BOOKS 스타일 큐레이터 추천 렌더링
const renderCuratorPicks = (books: Book[], containerSelector: string): void => {
  const container = document.querySelector(containerSelector);
  if (!container) {
    console.log('Container not found:', containerSelector);
    return;
  }

  if (books.length === 0) {
    container.innerHTML = '<p class="book-empty-state">추천 도서를 준비 중입니다.</p>';
    return;
  }

  const html = books.map(book => `
    <div class="book-card" onclick="location.href='/book-detail.html?id=${book.id}'">
      <div class="book-cover-wrapper">
        <img src="${book.cover_image}" alt="${book.title}" class="book-cover">
        <button class="book-add-btn">
          <i class="fa-solid fa-plus"></i>
        </button>
      </div>
      <h4 class="book-title">${book.title}</h4>
      <p class="book-author">${book.author}</p>
    </div>
  `).join('');

  container.innerHTML = html;
  console.log('Rendered', books.length, 'curator picks');
};

const stopCuratorAutoRotate = (): void => {
  if (curatorAutoRotateTimer) {
    window.clearInterval(curatorAutoRotateTimer);
    curatorAutoRotateTimer = null;
  }
};

const renderRandomCuratorPicks = (containerSelector: string): void => {
  const displayBooks = pickRandomBooks(curatorPicksPool, Math.min(CURATOR_DISPLAY_COUNT, curatorPicksPool.length || CURATOR_DISPLAY_COUNT));
  renderCuratorPicks(displayBooks, containerSelector);
};

const startCuratorAutoRotate = (containerSelector: string): void => {
  stopCuratorAutoRotate();
  if (curatorPicksPool.length === 0) return;
  renderRandomCuratorPicks(containerSelector);
  curatorAutoRotateTimer = window.setInterval(() => {
    renderRandomCuratorPicks(containerSelector);
  }, CURATOR_ROTATE_MS);
};

const pickRandomBooks = (books: Book[], count: number): Book[] => {
  if (books.length <= count) return books.slice(0, count);
  const shuffled = [...books];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled.slice(0, count);
};

const renderHomeAICurationCards = (books: Book[]): void => {
  const container = document.getElementById('homeAiCurationCards');
  if (!container) return;

  const fallbackBooks = books.length > 0 ? books : [
    {
      id: 0,
      title: '추천 도서를 준비 중입니다',
      author: '잠시 후 다시 시도해주세요',
      cover_image: 'https://via.placeholder.com/200x280?text=Book',
      price: 0,
      rating: 0,
      description: '추천 데이터가 준비되면 이 영역에 도서가 표시됩니다.',
      match_score: null,
    },
  ];

  const displayBooks = pickRandomBooks(fallbackBooks, 2);
  const html = displayBooks.map((book) => {
    const matchLabel = book.match_score != null
      ? `${Math.max(0, Math.min(100, Math.round(Number(book.match_score))))}% 매칭`
      : 'AI 추천';
    const description = String(book.reason || book.description || '추천 페이지에서 선별한 도서입니다.').trim();
    const safeDescription = description.length > 72 ? `${description.slice(0, 72)}...` : description;
    const clickAttr = book.id > 0 ? `onclick="location.href='/book-detail.html?id=${book.id}'"` : '';

    return `
      <div class="ai-match-card" ${clickAttr}>
        <div class="match-book-cover">
          <img src="${book.cover_image}" alt="${book.title}">
        </div>
        <div class="match-info">
          <span class="match-badge">${matchLabel}</span>
          <h5 class="match-title">${book.title}</h5>
          <p class="match-description">${safeDescription}</p>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = html;
};

const setHomeCuratorLockState = (isLoggedIn: boolean): void => {
  const curatorList = document.getElementById('curator-list');
  curatorList?.classList.toggle('is-locked', !isLoggedIn);
};

const setHomeAIPreviewLockState = (mode: 'open' | 'login' | 'taste-missing'): void => {
  const cards = document.getElementById('homeAiCurationCards');
  if (!cards) return;

  cards.classList.toggle('is-locked', mode !== 'open');
  if (mode === 'login') {
    cards.setAttribute('data-lock-message', '로그인 후 자세히 볼 수 있습니다');
  } else if (mode === 'taste-missing') {
    cards.setAttribute('data-lock-message', '독서 성향 기록 후에 추천이 가능합니다');
  } else {
    cards.removeAttribute('data-lock-message');
  }
};

const fetchHomeAIPreviewBooks = async (token?: string | null): Promise<Book[]> => {
  if (!token) {
    return [];
  }

  try {
    const response = await fetch(`${HOME_API_BASE_URL}/recommendations/home/personalized-books?limit=4`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      return [];
    }

    const payload = await response.json() as PersonalizedBooksResponse;
    if (!payload.success || !Array.isArray(payload.books)) {
      return [];
    }

    return payload.books.slice(0, 4);
  } catch (error) {
    console.error('홈 AI 큐레이션 로드 실패:', error);
    return [];
  }
};

const applyPopularBooksToHome = (books: Book[]): void => {
  bestsellersData = books;
  syncHiddenTracks(0, bestsellersData.length);
  renderBestsellers(bestsellersData, '#book-list');
  startBestsellerAutoRotate('#book-list');
};

const applyCuratorBooksToHome = (books: Book[]): void => {
  curatorPicksPool = books;
  startCuratorAutoRotate('#curator-list');
};

const loadAllBooks = async (): Promise<void> => {
  console.log('Loading all books...');
  const token = getHomeAccessToken();
  const loggedIn = isLoggedInUser();
  setHomeCuratorLockState(loggedIn);

  const cachedPopular = readHomeSectionCache<Book[]>(HOME_POPULAR_CACHE_KEY) || [];
  const cachedCurator = readHomeSectionCache<Book[]>(HOME_CURATOR_CACHE_KEY) || [];

  if (cachedPopular.length > 0) {
    applyPopularBooksToHome(cachedPopular);
    renderHomeAICurationCards(cachedPopular.slice(0, 4));
  }
  if (cachedCurator.length > 0) {
    applyCuratorBooksToHome(cachedCurator);
  }

  if (!loggedIn) {
    setHomeAIPreviewLockState('login');
  }

  const popularPromise = fetchBooks('/books/popular?limit=20').then((books) => {
    if (books.length > 0) {
      writeHomeSectionCache(HOME_POPULAR_CACHE_KEY, books);
      applyPopularBooksToHome(books);
    }
    return books;
  });

  const curatorPromise = fetchBooks('/books/curator-picks?limit=10', token).then((books) => {
    if (books.length > 0) {
      writeHomeSectionCache(HOME_CURATOR_CACHE_KEY, books);
      applyCuratorBooksToHome(books);
    }
    return books;
  });

  void (async () => {
    await waitForNextFrame();
    const popularBooks = (await popularPromise);
    const fallbackPreviewBooks = (popularBooks.length > 0 ? popularBooks : cachedPopular).slice(0, 4);
    const [aiPreviewBooks, tasteProfileStatus] = await Promise.all([
      fetchHomeAIPreviewBooks(token),
      loggedIn ? fetchTasteProfileStatus() : Promise.resolve<'unauthorized'>('unauthorized'),
    ]);

    renderHomeAICurationCards(aiPreviewBooks.length > 0 ? aiPreviewBooks : fallbackPreviewBooks);

    if (!loggedIn) {
      setHomeAIPreviewLockState('login');
    } else if (tasteProfileStatus === 'missing') {
      setHomeAIPreviewLockState('taste-missing');
    } else {
      setHomeAIPreviewLockState('open');
    }
  })();

  const [popularResult, curatorResult] = await Promise.allSettled([popularPromise, curatorPromise]);
  console.log('Popular:', popularResult.status === 'fulfilled' ? popularResult.value.length : cachedPopular.length);
  console.log('Curator Picks:', curatorResult.status === 'fulfilled' ? curatorResult.value.length : cachedCurator.length);

  if (cachedPopular.length === 0 && popularResult.status === 'fulfilled' && popularResult.value.length === 0) {
    renderHomeAICurationCards([]);
  }
};

// 검색 기능
const handleHomeSearch = (): void => {
  const searchInput = document.getElementById('searchInput') as HTMLInputElement;
  if (searchInput && searchInput.value.trim()) {
    location.href = `/search.html?q=${encodeURIComponent(searchInput.value.trim())}`;
  }
};

const updateHomeSidebarPosition = (): void => {
  const sidebar = document.getElementById('sidebar') as HTMLElement | null;
  const bestsellerHeader = document.querySelector('#main-section .section-container .section-header') as HTMLElement | null;
  if (!sidebar || !bestsellerHeader) return;

  if (window.innerWidth <= 968) {
    sidebar.style.top = '';
    sidebar.style.maxHeight = '';
    return;
  }

  const fixedTop = 90;
  const headerBottom = bestsellerHeader.getBoundingClientRect().bottom;
  const footer = (document.getElementById('main-footer') || document.querySelector('footer')) as HTMLElement | null;

  let nextTop = Math.max(fixedTop, Math.round(headerBottom));
  if (footer) {
    const footerTopInViewport = footer.getBoundingClientRect().top;
    const sidebarHeight = sidebar.offsetHeight;
    const maxTopBeforeFooter = Math.round(footerTopInViewport - sidebarHeight - 12);
    nextTop = Math.min(nextTop, maxTopBeforeFooter);
  }

  const clampedTop = Math.max(8, nextTop);
  sidebar.style.maxHeight = `calc(100vh - ${clampedTop + 8}px)`;
  sidebar.style.top = `${clampedTop}px`;
};

const getTodayDismissStamp = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const initBetaWelcomeNotice = (): void => {
  if (!isLoggedInUser()) return;

  sessionStorage.removeItem(HOME_BETA_WELCOME_STORAGE_KEY);
  if (localStorage.getItem(HOME_BETA_WELCOME_DISMISS_DATE_KEY) === getTodayDismissStamp()) {
    return;
  }

  const overlay = document.createElement('div');
  overlay.className = 'home-beta-welcome-overlay';
  overlay.innerHTML = `
    <article class="home-beta-welcome-modal" role="dialog" aria-modal="true" aria-labelledby="homeBetaWelcomeTitle">
      <h3 id="homeBetaWelcomeTitle" class="home-beta-welcome-title">환영합니다!</h3>
      <div class="home-beta-welcome-copy">
        <p class="home-beta-welcome-desc">저희 서비스의 베타테스터로 참여해주셔서 진심으로 감사드립니다.</p>
        <p class="home-beta-welcome-desc">여러분은 정식 출시 전에 서비스를 가장 먼저 경험하고, 직접 의견을 남길 수 있는 소중한 분들입니다.<br>베타 기간 동안 보내주시는 피드백 하나하나가 서비스 개선에 큰 도움이 됩니다.</p>
        <p class="home-beta-welcome-desc">사용 중 불편한 점이나 개선 아이디어가 있다면 언제든지 자유롭게 의견을 전달해주세요.<br>여러분의 경험이 곧 서비스의 방향이 됩니다.</p>
        <p class="home-beta-welcome-desc">앞으로의 여정에 함께해주셔서 감사합니다. 좋은 경험을 드릴 수 있도록 최선을 다하겠습니다.</p>
        <p class="home-beta-welcome-desc home-beta-welcome-desc--note">여러분들의 의견과 서비스 개선 사항들은 아래 경로에서 남기실 수 있습니다.</p>
        <p class="home-beta-welcome-highlight">로그인 → 내 프로필 클릭 → 베타 허브</p>
      </div>
      <div class="home-beta-welcome-footer">
        <button type="button" class="home-beta-welcome-btn">확인</button>
        <label class="home-beta-welcome-dismiss">
          <input type="checkbox" class="home-beta-welcome-dismiss-checkbox">
          <span>오늘 그만보기</span>
        </label>
      </div>
    </article>
  `;

  document.body.appendChild(overlay);
  document.body.classList.add('home-beta-welcome-open');
  requestAnimationFrame(() => overlay.classList.add('is-visible'));

  const closeButton = overlay.querySelector('.home-beta-welcome-btn') as HTMLButtonElement | null;
  const dismissCheckbox = overlay.querySelector('.home-beta-welcome-dismiss-checkbox') as HTMLInputElement | null;

  const closeWelcome = (): void => {
    if (dismissCheckbox?.checked) {
      localStorage.setItem(HOME_BETA_WELCOME_DISMISS_DATE_KEY, getTodayDismissStamp());
    }
    overlay.classList.remove('is-visible');
    document.body.classList.remove('home-beta-welcome-open');
    document.removeEventListener('keydown', handleEscClose);
    window.setTimeout(() => overlay.remove(), 220);
  };

  const handleEscClose = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      closeWelcome();
    }
  };

  closeButton?.addEventListener('click', closeWelcome);
  overlay.addEventListener('click', (event: MouseEvent) => {
    if (event.target === overlay) {
      closeWelcome();
    }
  });
  document.addEventListener('keydown', handleEscClose);
};

const getHomeAccessToken = (): string | null => {
  const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
  if (!raw) return null;

  const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
  if (!token) return null;

  if (localStorage.getItem('access_token') !== token) {
    localStorage.setItem('access_token', token);
  }
  if (localStorage.getItem('token') !== token) {
    localStorage.setItem('token', token);
  }
  return token;
};

const isLoggedInUser = (): boolean => {
  if (localStorage.getItem('isLoggedIn') === 'true') return true;
  return Boolean(getHomeAccessToken());
};

const ensureTasteProfileModal = (): void => {
  if (document.querySelector('.home-taste-profile-overlay')) return;

  const overlay = document.createElement('div');
  overlay.className = 'home-taste-profile-overlay';
  overlay.innerHTML = `
    <article class="home-taste-profile-modal" role="dialog" aria-modal="true" aria-labelledby="homeTasteProfileTitle">
      <h3 id="homeTasteProfileTitle" class="home-taste-profile-title">독서 성향을 먼저 기록해볼까요?</h3>
      <p class="home-taste-profile-desc">감명 깊게 읽은 책을 기록하면 비교 기능에서 개인 맞춤 추천을 받을 수 있습니다.</p>
      <p class="home-taste-profile-note">지금 건너뛰어도 되지만, 성향을 등록하기 전까지 홈에 올 때마다 다시 안내됩니다.</p>
      <div class="home-taste-profile-actions">
        <button type="button" class="home-taste-profile-primary">지금 기록하기</button>
        <button type="button" class="home-taste-profile-secondary">다음에 하기</button>
      </div>
    </article>
  `;

  const closeModal = (): void => {
    overlay.classList.remove('is-visible');
    document.body.classList.remove('home-taste-profile-open');
    document.removeEventListener('keydown', handleEscClose);
    window.setTimeout(() => overlay.remove(), 180);
  };

  const handleEscClose = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      closeModal();
    }
  };

  const primaryButton = overlay.querySelector('.home-taste-profile-primary') as HTMLButtonElement | null;
  const secondaryButton = overlay.querySelector('.home-taste-profile-secondary') as HTMLButtonElement | null;

  primaryButton?.addEventListener('click', () => {
    closeModal();
    window.location.href = HOME_TASTE_SETUP_URL;
  });
  secondaryButton?.addEventListener('click', closeModal);
  overlay.addEventListener('click', (event: MouseEvent) => {
    if (event.target === overlay) {
      closeModal();
    }
  });

  document.body.appendChild(overlay);
  document.body.classList.add('home-taste-profile-open');
  requestAnimationFrame(() => overlay.classList.add('is-visible'));
  document.addEventListener('keydown', handleEscClose);
};

const showTasteProfilePromptWhenReady = (): void => {
  let attempts = 0;
  const tryOpen = (): void => {
    const betaOverlay = document.querySelector('.home-beta-welcome-overlay.is-visible');
    if (betaOverlay && attempts < 30) {
      attempts += 1;
      window.setTimeout(tryOpen, 180);
      return;
    }
    ensureTasteProfileModal();
  };
  tryOpen();
};

const fetchTasteProfileStatus = async (): Promise<'exists' | 'missing' | 'unauthorized' | 'error'> => {
  const token = getHomeAccessToken();
  if (!token) return 'unauthorized';

  try {
    const response = await fetch(`${HOME_API_BASE_URL}/recommendations/taste-profile/me`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.ok) return 'exists';
    if (response.status === 404) return 'missing';
    if (response.status === 401) return 'unauthorized';
    return 'error';
  } catch (error) {
    console.error('독서 성향 조회 실패:', error);
    return 'error';
  }
};

const fetchPersonalizationConsentStatus = async (): Promise<'agreed' | 'declined' | 'pending' | 'unauthorized' | 'error'> => {
  const token = getHomeAccessToken();
  if (!token) return 'unauthorized';

  try {
    const response = await fetch(`${HOME_API_BASE_URL}${HOME_PERSONALIZATION_CONSENT_API_PATH}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) return 'unauthorized';
    if (!response.ok) return 'error';

    const result = await response.json() as { status?: string };
    const status = String(result?.status || '').toLowerCase();
    if (status === 'agreed' || status === 'declined' || status === 'pending') {
      return status;
    }
    return 'error';
  } catch (error) {
    console.error('개인화 동의 상태 조회 실패:', error);
    return 'error';
  }
};

const initTasteProfilePrompt = async (): Promise<void> => {
  if (!isLoggedInUser()) return;

  const consentStatus = await fetchPersonalizationConsentStatus();
  if (consentStatus === 'pending' || consentStatus === 'declined') {
    sessionStorage.removeItem(HOME_TASTE_PROMPT_AFTER_LOGIN_KEY);
    return;
  }
  if (consentStatus === 'unauthorized') {
    sessionStorage.removeItem(HOME_TASTE_PROMPT_AFTER_LOGIN_KEY);
    return;
  }

  const forcePrompt = sessionStorage.getItem(HOME_TASTE_PROMPT_AFTER_LOGIN_KEY) === '1';
  const status = await fetchTasteProfileStatus();

  if (status === 'exists') {
    sessionStorage.removeItem(HOME_TASTE_PROMPT_AFTER_LOGIN_KEY);
    return;
  }

  if (status === 'unauthorized') {
    sessionStorage.removeItem(HOME_TASTE_PROMPT_AFTER_LOGIN_KEY);
    return;
  }

  if (status === 'missing' || (forcePrompt && status === 'error')) {
    sessionStorage.removeItem(HOME_TASTE_PROMPT_AFTER_LOGIN_KEY);
    showTasteProfilePromptWhenReady();
  }
};

document.addEventListener('DOMContentLoaded', () => {
  console.log('DOM READY');
  initHeroCarousel();
  loadAllBooks();
  initBetaWelcomeNotice();
  void initTasteProfilePrompt();

  // Enter 키로 검색
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.addEventListener('keypress', (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        handleHomeSearch();
      }
    });
  }

  window.addEventListener('resize', () => {
    const bookList = document.querySelector('#book-list');
    if (bookList) updateMiniRankAnchors(bookList);
    updateHomeSidebarPosition();
  });

  window.addEventListener('scroll', updateHomeSidebarPosition, { passive: true });
  updateHomeSidebarPosition();
});

console.log('HOME TS END');
