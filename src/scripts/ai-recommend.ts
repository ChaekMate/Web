import { applyLoginBlurGuard } from './auth-guard.js';
import { API_BASE_URL as AI_RECOMMEND_API_BASE_URL } from './runtime-config.js';

export {};

console.log('AI Recommend Start');

const ACCESS_TOKEN_KEY = 'access_token';
const TOKEN_FALLBACK_KEY = 'token';
const AI_RECOMMEND_DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const AI_RECOMMEND_RESTORE_HISTORY_KEY = 'ai_recommend_restore_history';

interface Book {
  id: number;
  title: string;
  author: string;
  cover_image: string;
  price: number;
  rating: number;
  theme: string;
  reason: string;
}

interface RecommendResponse {
  success: boolean;
  message: string;
  books: Book[];
  ai_provider?: string;
  ai_model?: string;
}

type RecommendFetchResult =
  | { ok: true; data: RecommendResponse }
  | { ok: false; code: 'login_required' | 'network_error' | 'api_error'; message: string };

interface WeightedPreference {
  name: string;
  weight: number;
}

interface TasteProfileResponse {
  preferred_themes: WeightedPreference[];
  preferred_categories: WeightedPreference[];
  preferred_keywords: WeightedPreference[];
  avoided_themes?: WeightedPreference[];
  avoided_categories?: WeightedPreference[];
}

interface RecommendationHistoryItem {
  id: number;
  user_message: string;
  ai_response: string;
  theme?: string;
  created_at?: string;
}

interface RecommendationHistoryListResponse {
  success: boolean;
  total: number;
  data: RecommendationHistoryItem[];
}

interface RecommendationHistoryDetailResponse {
  success: boolean;
  data?: {
    books?: RestorableHistoryBook[];
  };
}

interface PopularBookItem {
  id: number;
  title: string;
  theme?: string;
}

interface PopularBookResponse {
  success: boolean;
  data: PopularBookItem[];
}

interface RestorableHistoryBook {
  id: number;
  title: string;
  author: string;
  cover_image?: string;
  price?: number;
  rating?: number;
  theme?: string;
}

interface RestorableHistoryPayload {
  id: number;
  user_message: string;
  ai_response: string;
  theme?: string;
  created_at?: string;
  books?: RestorableHistoryBook[];
}

let cachedTasteProfile: TasteProfileResponse | null = null;
const recommendedBookMap = new Map<number, Book>();
let activeBookActionMenu: HTMLElement | null = null;
let bookActionMenuOutsideHandler: ((event: MouseEvent) => void) | null = null;
let bookActionMenuKeyHandler: ((event: KeyboardEvent) => void) | null = null;

const getUserProfileImageUrl = (): string => {
  try {
    const raw = localStorage.getItem('userInfo');
    if (raw) {
      const parsed = JSON.parse(raw) as { profileImage?: string };
      if (parsed.profileImage && parsed.profileImage.trim()) {
        return parsed.profileImage.trim();
      }
    }
  } catch {
    // no-op
  }

  const headerProfileImage = document.querySelector('#user-profile-area .profile-image-wrapper img') as HTMLImageElement | null;
  if (headerProfileImage?.src) {
    return headerProfileImage.src;
  }

  return AI_RECOMMEND_DEFAULT_PROFILE_IMAGE;
};

const mapRestoredBookToBook = (
  restored: RestorableHistoryBook,
  fallbackTheme?: string,
): Book => ({
  id: Number(restored.id || 0),
  title: restored.title || '제목 없음',
  author: restored.author || '저자 미상',
  cover_image: restored.cover_image || '',
  price: Number(restored.price || 0),
  rating: Number(restored.rating || 0),
  theme: restored.theme || fallbackTheme || 'general',
  reason: '이전 대화 추천 도서',
});

const consumeRestoreHistoryPayload = (): RestorableHistoryPayload | null => {
  const raw = sessionStorage.getItem(AI_RECOMMEND_RESTORE_HISTORY_KEY);
  if (!raw) return null;

  sessionStorage.removeItem(AI_RECOMMEND_RESTORE_HISTORY_KEY);

  try {
    const parsed = JSON.parse(raw) as RestorableHistoryPayload;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
};

const restoreHistoryConversationFromSession = (): void => {
  const payload = consumeRestoreHistoryPayload();
  if (!payload) return;

  const userMessage = String(payload.user_message || '').trim();
  const aiResponse = String(payload.ai_response || '').trim();
  const books = Array.isArray(payload.books) ? payload.books : [];

  hideWelcomeMessage();

  if (userMessage) {
    addUserMessage(userMessage);
  }

  const mappedBooks = books
    .map((book) => mapRestoredBookToBook(book, payload.theme))
    .filter((book) => book.id > 0);

  if (mappedBooks.length > 0) {
    addAIMessageWithBooks(aiResponse || '이전 대화 응답입니다.', mappedBooks);
    return;
  }

  if (aiResponse) {
    addAIMessage(aiResponse);
  }
};

// 현재 시간 포맷팅 (ES5 호환)
const getCurrentTimestamp = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = ('0' + (now.getMonth() + 1)).slice(-2);
  const day = ('0' + now.getDate()).slice(-2);
  const hours = ('0' + now.getHours()).slice(-2);
  const minutes = ('0' + now.getMinutes()).slice(-2);
  return `READ ${year}.${month}.${day} ${hours}:${minutes}`;
};

// 사용자 메시지 추가
const addUserMessage = (text: string): void => {
  const chatContent = document.getElementById('chat-content');
  if (!chatContent) {
    console.error('Chat content element not found');
    return;
  }
  const profileImageUrl = getUserProfileImageUrl();

  const messageDiv = document.createElement('div');
  messageDiv.className = 'message user-message';
  messageDiv.innerHTML = `
    <div class="message-avatar user-avatar">
      <img class="user-avatar-image" src="${escapeHtml(profileImageUrl)}" alt="내 프로필 이미지">
    </div>
    <div class="message-content">
      <p class="message-text user-text">${escapeHtml(text)}</p>
    </div>
  `;

  const avatarImg = messageDiv.querySelector('.user-avatar-image') as HTMLImageElement | null;
  if (avatarImg) {
    avatarImg.addEventListener('error', () => {
      avatarImg.src = AI_RECOMMEND_DEFAULT_PROFILE_IMAGE;
    });
  }

  chatContent.appendChild(messageDiv);
  scrollToBottom();
};

// AI 메시지 추가 (텍스트만)
const addAIMessage = (text: string): void => {
  const chatContent = document.getElementById('chat-content');
  if (!chatContent) {
    console.error('Chat content element not found');
    return;
  }

  const messageDiv = document.createElement('div');
  messageDiv.className = 'message ai-message';
  messageDiv.innerHTML = `
    <div class="message-avatar">AI</div>
    <div class="message-content">
      <p class="message-text">${escapeHtml(text)}</p>
    </div>
  `;

  chatContent.appendChild(messageDiv);
  scrollToBottom();
};

// 최근 읽은 책 업데이트
const updateRecentReads = (books: Book[]): void => {
  const recentReadsContainer = document.getElementById('recentReadsContainer');
  if (!recentReadsContainer) return;

  if (!books || books.length === 0) {
    recentReadsContainer.innerHTML = '<p class="recent-placeholder">아직 추천받은 책이 없습니다</p>';
    return;
  }

  recentReadsContainer.innerHTML = '';

  // 최대 5개까지만 표시
  const recentBooks = books.slice(0, 5);
  
  recentBooks.forEach(book => {
    const recentItem = document.createElement('div');
    recentItem.className = 'recent-item';
    recentItem.innerHTML = `
      <div class="recent-thumbnail">
        <img src="${escapeHtml(book.cover_image)}" alt="${escapeHtml(book.title)}">
      </div>
      <div class="recent-info">
        <h4>${escapeHtml(book.title)}</h4>
        <p>${escapeHtml(book.author)}</p>
      </div>
    `;
    
    // 클릭 시 책 상세 페이지로 이동
    recentItem.addEventListener('click', () => {
      location.href = `/book-detail.html?id=${book.id}`;
    });
    
    recentReadsContainer.appendChild(recentItem);
  });

};

interface ClassifiedAnalysisRow {
  keyword: string;
  percent: number;
}

function clampPercent(value: number): number {
  const safe = Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(100, Math.round(safe)));
}

const KOREAN_KEYWORD_MAP: Record<string, string> = {
  novel: '소설',
  literature: '문학',
  essay: '에세이',
  poetry: '시',
  selfhelp: '자기계발',
  'self-help': '자기계발',
  business: '경영',
  economy: '경제',
  science: '과학',
  technology: '기술',
  history: '역사',
  philosophy: '철학',
  psychology: '심리',
  healing: '힐링',
  growth: '성장',
  goals: '목표',
  work: '일',
  romance: '로맨스',
  mystery: '추리',
  thriller: '스릴러',
  fantasy: '판타지',
  sf: 'SF',
  classic: '고전',
  human: '인문',
  humanities: '인문',
  art: '예술',
  travel: '여행',
  cooking: '요리',
  children: '아동',
  youth: '청소년',
  religion: '종교',
  politics: '정치',
  society: '사회',
  education: '교육',
  memoir: '회고',
  comic: '만화',
  webnovel: '웹소설',
  development: '개발',
  programming: '프로그래밍',
};

const ALLOWED_GAUGE_KEYWORDS = Array.from(new Set(Object.values(KOREAN_KEYWORD_MAP)));
const ANALYSIS_SIMILAR_KEYWORD_FAMILY: Record<string, string> = {
  성장: 'growth',
  자기계발: 'growth',
  목표: 'growth',
  일: 'work',
  경영: 'work',
  경제: 'work',
  문학: 'literature',
  소설: 'literature',
  시: 'literature',
  에세이: 'literature',
  고전: 'literature',
};
const ANALYSIS_FALLBACK_KEYWORDS = ['성장', '인문', '심리', '과학', '역사', '힐링', '철학', '예술'];
const ANALYSIS_KEYWORD_ALIAS_MAP: Record<string, string> = {
  삶: '인문',
  인생: '인문',
  인간: '인문',
  마음: '심리',
  감정: '심리',
  기술: '기술',
  미래: '과학',
};
const ANALYSIS_KEYWORD_STOPWORDS = new Set([
  '출간',
  '위해',
  '것이다',
  '동시에',
  '받은',
  '자신의',
  '타인의',
  '스스로',
  '때문이다',
  '지금',
  '당신이',
  '다시',
  '한국',
  '최고의',
  '만드는',
  '힘을',
  '맞춰',
  '30만',
]);

function normalizeKoreanKeyword(raw: string | undefined | null, fallback = '일반'): string {
  const input = String(raw || '').trim();
  if (!input) return fallback;
  const normalized = input.toLowerCase().replace(/\s+/g, '').replace(/_/g, '-');
  if (KOREAN_KEYWORD_MAP[normalized]) return KOREAN_KEYWORD_MAP[normalized];
  if (/^[a-z0-9-]+$/i.test(input)) return fallback;
  return input;
}

function normalizeGaugeKeyword(raw: string | undefined | null, fallback = '문학'): string {
  const mapped = normalizeKoreanKeyword(raw, fallback);
  if (ALLOWED_GAUGE_KEYWORDS.includes(mapped)) return mapped;

  const input = String(raw || '').trim();
  if (input) {
    const matched = ALLOWED_GAUGE_KEYWORDS.find((keyword) => input.includes(keyword));
    if (matched) return matched;
  }

  if (ALLOWED_GAUGE_KEYWORDS.includes(fallback)) return fallback;
  return '문학';
}

function getAnalysisKeywordFamily(keyword: string): string {
  const normalized = normalizeGaugeKeyword(keyword, '문학');
  return ANALYSIS_SIMILAR_KEYWORD_FAMILY[normalized] || normalized;
}

function normalizeAnalysisDisplayKeyword(raw: string | undefined | null): string | null {
  const normalizedInput = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!normalizedInput) return null;

  const stripped = normalizedInput.replace(/(을|를|이|가|은|는|와|과|의)$/u, '').trim();
  if (!stripped || ANALYSIS_KEYWORD_STOPWORDS.has(stripped)) return null;

  const direct = normalizeKoreanKeyword(stripped, '');
  if (direct && ALLOWED_GAUGE_KEYWORDS.includes(direct)) return direct;

  const compact = stripped.toLowerCase().replace(/\s+/g, '').replace(/_/g, '-');
  if (ANALYSIS_KEYWORD_ALIAS_MAP[stripped]) return ANALYSIS_KEYWORD_ALIAS_MAP[stripped];
  if (ANALYSIS_KEYWORD_ALIAS_MAP[compact]) return ANALYSIS_KEYWORD_ALIAS_MAP[compact];

  const matched = ALLOWED_GAUGE_KEYWORDS.find((keyword) => stripped.includes(keyword));
  return matched || null;
}

function buildUniqueAnalysisRows(
  candidates: Array<{ keyword: string; percent: number }>,
  desiredCount = 4,
): ClassifiedAnalysisRow[] {
  const rows: ClassifiedAnalysisRow[] = [];
  const seenKeywords = new Set<string>();
  const seenFamilies = new Set<string>();

  candidates.forEach((candidate) => {
    const normalizedKeyword = normalizeAnalysisDisplayKeyword(candidate.keyword);
    if (!normalizedKeyword) return;
    const family = getAnalysisKeywordFamily(normalizedKeyword);
    if (seenKeywords.has(normalizedKeyword) || seenFamilies.has(family)) return;

    rows.push({
      keyword: normalizedKeyword,
      percent: clampPercent(candidate.percent),
    });
    seenKeywords.add(normalizedKeyword);
    seenFamilies.add(family);
  });

  let fallbackPercent = rows.length
    ? Math.max(10, Math.min(40, rows[rows.length - 1].percent - 8))
    : 28;

  for (const fallbackKeyword of ANALYSIS_FALLBACK_KEYWORDS) {
    if (rows.length >= desiredCount) break;

    const family = getAnalysisKeywordFamily(fallbackKeyword);
    if (seenKeywords.has(fallbackKeyword) || seenFamilies.has(family)) continue;

    rows.push({
      keyword: fallbackKeyword,
      percent: fallbackPercent,
    });
    seenKeywords.add(fallbackKeyword);
    seenFamilies.add(family);
    fallbackPercent = Math.max(10, fallbackPercent - 6);
  }

  return rows.slice(0, desiredCount);
}

function toPreferenceRows(source: WeightedPreference[], maxItems = 3): Array<{ name: string; percent: number }> {
  if (!Array.isArray(source) || source.length === 0) return [];
  return source
    .filter((item) => item && typeof item.name === 'string')
    .sort((a, b) => Number(b.weight || 0) - Number(a.weight || 0))
    .slice(0, maxItems)
    .map((item) => ({
      name: item.name || '미분류',
      percent: clampPercent(Number(item.weight || 0) * 100),
    }));
}

function toThemeRowsFromBooks(books: Book[], maxItems = 3): Array<{ name: string; percent: number }> {
  if (!Array.isArray(books) || books.length === 0) return [];
  const counter = new Map<string, number>();
  books.forEach((book) => {
    const key = (book.theme || '').trim() || '미분류';
    counter.set(key, (counter.get(key) || 0) + 1);
  });

  const total = books.length;
  return Array.from(counter.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxItems)
    .map(([name, count]) => ({
      name,
      percent: clampPercent((count / total) * 100),
    }));
}

const renderAnalysisRows = (rows: ClassifiedAnalysisRow[]): void => {
  const analysisContainer = document.getElementById('analysisContainer');
  if (!analysisContainer) return;

  if (!rows.length) {
    analysisContainer.innerHTML = '<p class="analysis-placeholder">독서 성향 데이터가 없습니다</p>';
    return;
  }

  analysisContainer.innerHTML = `
    <div class="analysis-bars">
      ${rows.map((row) => `
        <div class="analysis-item">
          <div class="analysis-header">
            <span>${escapeHtml(normalizeGaugeKeyword(row.keyword, '문학'))}</span>
            <span>${row.percent}%</span>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" style="width: ${row.percent}%"></div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
};

const updateUserAnalysisFromProfile = (profile: TasteProfileResponse | null): void => {
  if (!profile) {
    renderAnalysisRows([]);
    return;
  }

  const candidates = [
    ...toPreferenceRows(profile.preferred_categories || [], 2).map((item) => ({
      keyword: item.name,
      percent: item.percent,
    })),
    ...toPreferenceRows(profile.preferred_themes || [], 2).map((item) => ({
      keyword: item.name,
      percent: item.percent,
    })),
    ...toPreferenceRows(profile.preferred_keywords || [], 2).map((item) => ({
      keyword: item.name,
      percent: item.percent,
    })),
    ...toPreferenceRows([
      ...((profile.avoided_categories || []).slice(0, 1)),
      ...((profile.avoided_themes || []).slice(0, 1)),
    ], 1).map((item) => ({
      keyword: item.name,
      percent: item.percent,
    })),
  ];

  const rows = buildUniqueAnalysisRows(candidates, 4);

  renderAnalysisRows(rows);
};

const updateUserAnalysisFromBooks = (books: Book[]): void => {
  const themeRows = toThemeRowsFromBooks(books, 3);
  const candidates = [
    ...themeRows.map((item) => ({
      keyword: item.name,
      percent: item.percent,
    })),
    {
      keyword: themeRows[0]?.name || '성장',
      percent: Math.max(0, (themeRows[0]?.percent ?? 0) - 12),
    },
    {
      keyword: themeRows[1]?.name || '인문',
      percent: Math.max(0, (themeRows[1]?.percent ?? themeRows[0]?.percent ?? 0) - 18),
    },
  ];

  const rows = buildUniqueAnalysisRows(candidates, 4);

  renderAnalysisRows(rows);
};

// AI 메시지 + 도서 추천 추가
const addAIMessageWithBooks = (text: string, books: Book[]): void => {
  const chatContent = document.getElementById('chat-content');
  if (!chatContent) return;
  books.forEach((book) => {
    if (book?.id) {
      recommendedBookMap.set(book.id, book);
    }
  });

  const messageDiv = document.createElement('div');
  messageDiv.className = 'message ai-message';

  // 도서 카드 HTML 생성
  const booksHTML = books.map(book => `
    <div class="book-card" data-book-id="${book.id}" role="button" tabindex="0" aria-label="${escapeHtml(book.title)} 상세 페이지로 이동">
      <div class="book-cover">
        <img src="${escapeHtml(book.cover_image)}" alt="${escapeHtml(book.title)}">
      </div>
      <h3 class="book-title">${escapeHtml(book.title)}</h3>
      <p class="book-author">${escapeHtml(book.author)}</p>
      <div class="book-footer">
        <span class="book-price">₩${book.price.toLocaleString()}</span>
        <button class="btn-add" data-book-id="${book.id}">
          <i class="fa-solid fa-plus"></i>
        </button>
      </div>
    </div>
  `).join('');

  messageDiv.innerHTML = `
    <div class="message-avatar">AI</div>
    <div class="message-content full-width">
      <p class="message-text">${escapeHtml(text)}</p>
      <div id="recommendation-grid">
        ${booksHTML}
      </div>
    </div>
  `;

  chatContent.appendChild(messageDiv);
  scrollToBottom();

  // 사이드바 업데이트
  if (books.length > 0) {
    updateRecentReads(books);
    if (cachedTasteProfile) {
      updateUserAnalysisFromProfile(cachedTasteProfile);
    } else {
      updateUserAnalysisFromBooks(books);
    }
  }

  // 도서 카드 클릭 이벤트(상세 페이지 이동)
  attachBookCardClickListeners();

  // 도서 추가 버튼 이벤트 바인딩
  attachBookAddListeners();
};

// 로딩 메시지 추가
const addLoadingMessage = (): HTMLElement => {
  const chatContent = document.getElementById('chat-content');
  if (!chatContent) return document.createElement('div');

  const loadingDiv = document.createElement('div');
  loadingDiv.className = 'message ai-message loading-message';
  loadingDiv.innerHTML = `
    <div class="message-avatar">AI</div>
    <div class="message-content">
      <p class="message-text">
        <i class="fa-solid fa-spinner fa-spin"></i> 책을 찾고 있습니다...
      </p>
    </div>
  `;

  chatContent.appendChild(loadingDiv);
  scrollToBottom();

  return loadingDiv;
};

// HTML 이스케이프
const escapeHtml = (text: string): string => {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
};

const getCurrentPathWithQuery = (): string => `${window.location.pathname}${window.location.search}`;

const getLoginRedirectUrl = (): string => `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;

const getAccessToken = (): string | null => {
  const raw = localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(TOKEN_FALLBACK_KEY);
  if (!raw) return null;
  const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
  return token || null;
};

const fetchTasteProfile = async (token: string): Promise<TasteProfileResponse | null> => {
  try {
    const response = await fetch(`${AI_RECOMMEND_API_BASE_URL}/recommendations/taste-profile/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (response.status === 404) return null;
    if (!response.ok) return null;

    const payload = await response.json();
    if (!payload || typeof payload !== 'object') return null;
    return payload as TasteProfileResponse;
  } catch (error) {
    console.warn('독서 성향 조회 실패:', error);
    return null;
  }
};

const fetchRecommendationHistories = async (token: string): Promise<RecommendationHistoryItem[]> => {
  try {
    const response = await fetch(`${AI_RECOMMEND_API_BASE_URL}/recommendations/history?limit=20&offset=0`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) return [];
    const payload = await response.json() as RecommendationHistoryListResponse;
    if (!payload?.success || !Array.isArray(payload.data)) return [];
    return payload.data;
  } catch (error) {
    console.warn('추천 히스토리 조회 실패:', error);
    return [];
  }
};

const fetchLatestHistoryBooks = async (token: string, historyId?: number | null): Promise<Book[]> => {
  if (!historyId) return [];

  try {
    const response = await fetch(`${AI_RECOMMEND_API_BASE_URL}/recommendations/history/${historyId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) return [];
    const payload = await response.json() as RecommendationHistoryDetailResponse;
    const books = Array.isArray(payload?.data?.books) ? payload.data.books : [];
    return books
      .map((book) => mapRestoredBookToBook(book))
      .filter((book) => book.id > 0);
  } catch (error) {
    console.warn('최신 추천 도서 조회 실패:', error);
    return [];
  }
};

const fetchPopularBooks = async (): Promise<PopularBookItem[]> => {
  try {
    const response = await fetch(`${AI_RECOMMEND_API_BASE_URL}/books/popular?limit=12`);
    if (!response.ok) return [];
    const payload = await response.json() as PopularBookResponse;
    if (!payload?.success || !Array.isArray(payload.data)) return [];
    return payload.data;
  } catch (error) {
    console.warn('인기 도서 조회 실패:', error);
    return [];
  }
};

function uniqueStrings(values: string[]): string[] {
  const deduped: string[] = [];
  values.forEach((value) => {
    const normalized = value.trim();
    if (!normalized) return;
    if (deduped.includes(normalized)) return;
    deduped.push(normalized);
  });
  return deduped;
}

function buildDynamicStarterQuestions(
  profile: TasteProfileResponse | null,
  histories: RecommendationHistoryItem[],
  popularBooks: PopularBookItem[],
): string[] {
  const sanitizePromptKeyword = (value: string, fallback: string): string => {
    const normalized = String(value || '').trim().replace(/\s+/g, ' ');
    if (!normalized) return fallback;

    const stripped = normalized.replace(/(을|를|이|가|은|는|와|과)$/u, '').trim();
    return stripped || fallback;
  };

  const candidates: string[] = [];
  void histories;
  void popularBooks;

  const profileTheme = normalizeKoreanKeyword(
    toPreferenceRows(profile?.preferred_themes || [])[0]?.name,
    '감성',
  );
  const profileCategory = normalizeKoreanKeyword(
    toPreferenceRows(profile?.preferred_categories || [])[0]?.name,
    '책',
  );
  const profileKeyword = normalizeKoreanKeyword(
    toPreferenceRows(profile?.preferred_keywords || [])[0]?.name,
    '몰입',
  );
  const profileAvoid = normalizeKoreanKeyword(toPreferenceRows([
    ...((profile?.avoided_categories || []).slice(0, 1)),
    ...((profile?.avoided_themes || []).slice(0, 1)),
  ])[0]?.name, '자극');
  const categoryPhrase = profileCategory === '책' ? '책' : `${profileCategory} 책`;

  if (profile) {
    const normalizedProfileKeyword = sanitizePromptKeyword(profileKeyword, '몰입');
    candidates.push(
      `${profileTheme} 분위기를 좋아하는데, 요즘 읽기 좋은 책 추천해줘`,
      `${normalizedProfileKeyword}에 관심이 많은데, 읽기 좋은 ${categoryPhrase} 추천해줘`,
      `지금 내 취향에 가장 잘 맞는 책을 한 권만 골라서 이유까지 알려줘`,
      `${profileAvoid} 분위기는 덜하고 술술 읽히는 책 추천해줘`,
    );
    return uniqueStrings(candidates).slice(0, 4);
  }

  return [
    '요즘 반응 좋은 책 중에서 지금 읽기 좋은 책 추천해줘',
    '가볍게 몰입해서 읽을 수 있는 책 추천해줘',
    '읽고 나서 생각할 거리가 남는 책 추천해줘',
    '퇴근 후 편하게 읽기 좋은 책 추천해줘',
  ];
}

const renderDynamicSuggestionCards = (questions: string[]): void => {
  const cardsContainer = document.getElementById('dynamicSuggestionCards');
  if (!cardsContainer) return;

  if (!questions.length) {
    cardsContainer.innerHTML = '<p class="suggestion-empty">추천 질문을 불러올 수 없습니다.</p>';
    return;
  }

  cardsContainer.innerHTML = questions.map((question) => `
    <button class="suggestion-card" data-question="${escapeHtml(question)}">
      <i class="fa-solid fa-comment-dots"></i>
      <span>${escapeHtml(question)}</span>
    </button>
  `).join('');
};

const loadDynamicAIContext = async (): Promise<void> => {
  const token = getAccessToken();
  const popularBooks = await fetchPopularBooks();

  if (!token) {
    cachedTasteProfile = null;
    updateUserAnalysisFromBooks(popularBooks.map((book) => ({
      id: book.id,
      title: book.title,
      author: '',
      cover_image: '',
      price: 0,
      rating: 0,
      theme: book.theme || '',
      reason: '',
    })));
    const questions = buildDynamicStarterQuestions(null, [], popularBooks);
    renderDynamicSuggestionCards(questions);
    initSuggestionCards();
    return;
  }

  const [profile, histories] = await Promise.all([
    fetchTasteProfile(token),
    fetchRecommendationHistories(token),
  ]);
  const latestHistoryBooks = await fetchLatestHistoryBooks(token, histories[0]?.id);

  cachedTasteProfile = profile;
  if (cachedTasteProfile) {
    updateUserAnalysisFromProfile(cachedTasteProfile);
  } else {
    updateUserAnalysisFromBooks(popularBooks.map((book) => ({
      id: book.id,
      title: book.title,
      author: '',
      cover_image: '',
      price: 0,
      rating: 0,
      theme: book.theme || '',
      reason: '',
    })));
  }

  updateRecentReads(latestHistoryBooks);

  const questions = buildDynamicStarterQuestions(cachedTasteProfile, histories, popularBooks);
  renderDynamicSuggestionCards(questions);
  initSuggestionCards();
};

// 스크롤 최하단으로
const scrollToBottom = (): void => {
  const chatContent = document.getElementById('chat-content');
  if (chatContent) {
    chatContent.scrollTop = chatContent.scrollHeight;
  }
};

// 환영 메시지 숨기기
const hideWelcomeMessage = (): void => {
  const welcomeContainer = document.querySelector('.welcome-container');
  if (welcomeContainer) {
    welcomeContainer.remove();
  }
};

const extractRequestedBookCount = (message: string): number | undefined => {
  const text = String(message || '').trim().toLowerCase();
  if (!text) return undefined;

  const digitMatch = text.match(/(\d+)\s*(권|개)/);
  if (digitMatch) {
    return Math.max(1, Math.min(5, Number(digitMatch[1])));
  }

  const wordMap: Array<[RegExp, number]> = [
    [/(한\s*권|한권|하나만|하나\s*(추천|골라|뽑))/i, 1],
    [/(두\s*권|두권|둘만|둘\s*(추천|골라|뽑))/i, 2],
    [/(세\s*권|세권|셋만|셋\s*(추천|골라|뽑))/i, 3],
    [/(네\s*권|네권|넷만|넷\s*(추천|골라|뽑))/i, 4],
    [/(다섯\s*권|다섯권|다섯만|다섯\s*(추천|골라|뽑))/i, 5],
  ];

  for (const [pattern, count] of wordMap) {
    if (pattern.test(text)) return count;
  }

  return undefined;
};

// AI 추천 API 호출
const getRecommendation = async (message: string): Promise<RecommendFetchResult> => {
  const token = getAccessToken();
  if (!token) {
    return {
      ok: false,
      code: 'login_required',
      message: '로그인이 필요합니다.',
    };
  }

  try {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    const response = await fetch(`${AI_RECOMMEND_API_BASE_URL}/recommendations/chat`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        message,
        book_count: extractRequestedBookCount(message),
      })
    });

    if (response.status === 401) {
      return {
        ok: false,
        code: 'login_required',
        message: '세션이 만료되었습니다. 다시 로그인해주세요.',
      };
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);
      const detail = typeof errorData?.detail === 'string' ? errorData.detail : 'API 호출 실패';
      return {
        ok: false,
        code: 'api_error',
        message: detail,
      };
    }

    const data = await response.json();
    return { ok: true, data };
  } catch (error) {
    console.error('Error:', error);
    return {
      ok: false,
      code: 'network_error',
      message: '네트워크 오류가 발생했습니다.',
    };
  }
};

// 메시지 전송 처리
const handleSendMessage = async (message: string): Promise<void> => {
  if (!message.trim()) return;
  closeBookActionMenu();

  // 환영 메시지 숨기기
  hideWelcomeMessage();

  // 사용자 메시지 추가
  addUserMessage(message);

  // 입력창 초기화
  const chatInput = document.getElementById('chatInput') as HTMLTextAreaElement;
  if (chatInput) {
    chatInput.value = '';
    chatInput.style.height = 'auto';
  }

  // 로딩 메시지 표시
  const loadingMessage = addLoadingMessage();

  // AI 추천 받기
  const result = await getRecommendation(message);

  // 로딩 메시지 제거
  loadingMessage.remove();

  if (!result.ok) {
    const failed = result as Extract<RecommendFetchResult, { ok: false }>;
    if (failed.code === 'login_required') {
      addAIMessage('로그인 후 AI 추천을 이용할 수 있습니다.');
      const shouldMove = window.confirm('로그인 페이지로 이동할까요?');
      if (shouldMove) {
        window.location.href = getLoginRedirectUrl();
      }
      return;
    }

    addAIMessage(failed.message || '죄송합니다. 추천을 가져오는 중 문제가 발생했습니다. 다시 시도해주세요.');
    return;
  }

  if (!result.data.success) {
    addAIMessage('죄송합니다. 추천을 가져오는 중 문제가 발생했습니다. 다시 시도해주세요.');
    return;
  }

  // AI 응답 추가
  if (result.data.books && result.data.books.length > 0) {
    addAIMessageWithBooks(result.data.message, result.data.books);
  } else {
    addAIMessage(result.data.message);
  }
};

// 폼 제출 이벤트
const initChatForm = (): void => {
  const chatForm = document.getElementById('chatForm') as HTMLFormElement;
  const chatInput = document.getElementById('chatInput') as HTMLTextAreaElement;

  if (!chatForm) {
    console.error('Chat form not found');
    return;
  }

  if (!chatInput) {
    console.error('Chat input not found');
    return;
  }

  // 한글 입력 중 여부 추적
  let isComposing = false;

  // 한글 조합 시작
  chatInput.addEventListener('compositionstart', () => {
    isComposing = true;
  });

  // 한글 조합 종료
  chatInput.addEventListener('compositionend', () => {
    isComposing = false;
  });

  // 폼 제출
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    // 한글 조합 중이면 제출하지 않음
    if (isComposing) {
      return;
    }
    
    const message = chatInput.value.trim();
    if (message) {
      handleSendMessage(message);
    }
  });

  // Textarea 자동 높이 조절
  chatInput.addEventListener('input', () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = chatInput.scrollHeight + 'px';
  });

  // Enter 키 처리 (Shift+Enter는 줄바꿈)
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      
      // 한글 조합 중이면 Enter 키 무시
      if (isComposing) {
        return;
      }
      
      const message = chatInput.value.trim();
      if (message) {
        handleSendMessage(message);
      }
    }
  });
};

// 추천 질문 카드 클릭
const initSuggestionCards = (): void => {
  const suggestionCards = document.querySelectorAll('.suggestion-card');

  suggestionCards.forEach(card => {
    card.addEventListener('click', () => {
      const question = card.getAttribute('data-question');
      if (question) {
        handleSendMessage(question);
      }
    });
  });
};

// 추천 도서 카드 클릭 -> 도서 상세 페이지 이동
const attachBookCardClickListeners = (): void => {
  const bookCards = document.querySelectorAll('.book-card');

  bookCards.forEach(card => {
    if (card.hasAttribute('data-card-listener-attached')) return;
    card.setAttribute('data-card-listener-attached', 'true');

    const moveToBookDetail = () => {
      const bookId = card.getAttribute('data-book-id');
      if (!bookId) return;
      location.href = `/book-detail.html?id=${bookId}`;
    };

    card.addEventListener('click', moveToBookDetail);
    card.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        moveToBookDetail();
      }
    });
  });
};

const closeBookActionMenu = (): void => {
  if (bookActionMenuOutsideHandler) {
    document.removeEventListener('click', bookActionMenuOutsideHandler, true);
    bookActionMenuOutsideHandler = null;
  }
  if (bookActionMenuKeyHandler) {
    document.removeEventListener('keydown', bookActionMenuKeyHandler, true);
    bookActionMenuKeyHandler = null;
  }
  if (activeBookActionMenu) {
    activeBookActionMenu.remove();
    activeBookActionMenu = null;
  }
};

const getApiErrorMessage = (payload: any, fallback: string): string => {
  if (!payload) return fallback;
  if (typeof payload.detail === 'string' && payload.detail.trim()) return payload.detail.trim();
  if (typeof payload.message === 'string' && payload.message.trim()) return payload.message.trim();
  return fallback;
};

const addBookToWishlist = async (bookId: number): Promise<void> => {
  const token = getAccessToken();
  if (!token) {
    const shouldMove = window.confirm('로그인 후 위시리스트에 추가할 수 있습니다. 로그인 페이지로 이동할까요?');
    if (shouldMove) {
      window.location.href = getLoginRedirectUrl();
    }
    return;
  }

  try {
    const response = await fetch(`${AI_RECOMMEND_API_BASE_URL}/wishlist`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ book_id: bookId }),
    });

    if (response.status === 401) {
      const shouldMove = window.confirm('로그인 세션이 만료되었습니다. 다시 로그인할까요?');
      if (shouldMove) {
        window.location.href = getLoginRedirectUrl();
      }
      return;
    }

    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      const message = getApiErrorMessage(payload, '위시리스트 추가에 실패했습니다.');
      window.alert(message);
      return;
    }

    window.alert('위시리스트에 추가되었습니다.');
  } catch (error) {
    console.error('위시리스트 추가 실패:', error);
    window.alert('위시리스트 추가 중 오류가 발생했습니다.');
  }
};

const handleBookQuickAction = async (action: string, bookId: number): Promise<void> => {
  if (action === 'wishlist') {
    await addBookToWishlist(bookId);
    return;
  }
  if (action === 'compare') {
    const selectedBook = recommendedBookMap.get(bookId);
    if (selectedBook) {
      const comparePayload = {
        id: selectedBook.id,
        title: selectedBook.title,
        author: selectedBook.author,
        cover_image: selectedBook.cover_image,
        description: '',
        price: selectedBook.price,
        rating: selectedBook.rating,
        theme: selectedBook.theme,
      };
      window.location.href = `/compare.html?book=${encodeURIComponent(JSON.stringify(comparePayload))}`;
      return;
    }
    window.location.href = `/compare.html?ids=${bookId}`;
    return;
  }
  if (action === 'discuss') {
    window.location.href = `/discuss.html?book_id=${bookId}`;
  }
};

const openBookActionMenu = (bookId: number, anchor: HTMLElement): void => {
  closeBookActionMenu();

  const menu = document.createElement('div');
  menu.className = 'book-action-menu';
  menu.innerHTML = `
    <p class="book-action-menu-title">원하는 작업을 선택해주세요</p>
    <button type="button" class="book-action-menu-item" data-action="wishlist">
      <span class="book-action-menu-icon"><i class="fa-solid fa-heart"></i></span>
      <span class="book-action-menu-copy">
        <strong>위시리스트 추가</strong>
        <small>관심 도서로 저장</small>
      </span>
      <i class="fa-solid fa-angle-right"></i>
    </button>
    <button type="button" class="book-action-menu-item" data-action="compare">
      <span class="book-action-menu-icon"><i class="fa-solid fa-scale-balanced"></i></span>
      <span class="book-action-menu-copy">
        <strong>도서 비교</strong>
        <small>다른 책과 비교하기</small>
      </span>
      <i class="fa-solid fa-angle-right"></i>
    </button>
    <button type="button" class="book-action-menu-item" data-action="discuss">
      <span class="book-action-menu-icon"><i class="fa-solid fa-comments"></i></span>
      <span class="book-action-menu-copy">
        <strong>도서 토론</strong>
        <small>AI와 토론 시작</small>
      </span>
      <i class="fa-solid fa-angle-right"></i>
    </button>
  `;

  document.body.appendChild(menu);

  const rect = anchor.getBoundingClientRect();
  const menuWidth = menu.offsetWidth || 260;
  const menuHeight = menu.offsetHeight || 240;
  const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
  const top = Math.max(8, Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 8));

  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;

  menu.querySelectorAll('.book-action-menu-item').forEach((node) => {
    const item = node as HTMLButtonElement;
    item.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const action = (item.dataset.action || '').trim();
      closeBookActionMenu();
      if (!action) return;
      await handleBookQuickAction(action, bookId);
    });
  });

  bookActionMenuOutsideHandler = (event: MouseEvent) => {
    const target = event.target as Node | null;
    if (!target) return;
    if (menu.contains(target)) return;
    closeBookActionMenu();
  };
  document.addEventListener('click', bookActionMenuOutsideHandler, true);

  bookActionMenuKeyHandler = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      closeBookActionMenu();
    }
  };
  document.addEventListener('keydown', bookActionMenuKeyHandler, true);

  activeBookActionMenu = menu;
};

// 도서 추가 버튼 이벤트
const attachBookAddListeners = (): void => {
  const addButtons = document.querySelectorAll('.btn-add');
  
  addButtons.forEach((button) => {
    if (button.hasAttribute('data-listener-attached')) return;
    
    button.setAttribute('data-listener-attached', 'true');
    button.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const bookId = Number((e.currentTarget as HTMLElement).getAttribute('data-book-id') || 0);
      if (!bookId) return;
      openBookActionMenu(bookId, e.currentTarget as HTMLElement);
    });
  });
};

// New Session 버튼
const initNewSessionButton = (): void => {
  const newSessionBtn = document.querySelector('.btn-outline');
  if (newSessionBtn) {
    newSessionBtn.addEventListener('click', () => {
      if (confirm('새로운 세션을 시작하시겠습니까? 현재 대화 내용이 초기화됩니다.')) {
        location.reload();
      }
    });
  }
};

// 이전 대화 버튼
const initShareButton = (): void => {
  const shareBtn = document.getElementById('shareBtn');
  if (shareBtn) {
    shareBtn.addEventListener('click', () => {
      location.href = '/ai-recommend-history.html';
    });
  }
};

// 사이드바 네비게이션
const initSidebarNavigation = (): void => {
  const navButtons = document.querySelectorAll('.nav-btn');
  const routes = ['/', '/ai-recommend', '/bookmarks', '/search'];
  
  navButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
      // 현재 페이지가 아닌 경우에만 이동
      if (!button.classList.contains('active')) {
        location.href = routes[index] + '.html';
      }
    });
  });
};

// 프로필 클릭
const initProfileButton = (): void => {
  const profileImg = document.querySelector('#profile img');
  if (profileImg) {
    profileImg.addEventListener('click', () => {
      location.href = '/mypage.html';
    });
    (profileImg as HTMLElement).style.cursor = 'pointer';
  }
};

// 초기화
document.addEventListener('DOMContentLoaded', () => {
  console.log('DOM Ready - AI Recommend Page');

  const guestLocked = applyLoginBlurGuard({
    targets: ['.ai-recommend-container'],
    overlayContainer: '.main',
    message: 'AI 추천 기능은 로그인 후 이용할 수 있습니다.',
    title: 'AI 기능 잠금',
  });
  if (guestLocked) return;
  
  initChatForm();
  void loadDynamicAIContext().finally(() => {
    restoreHistoryConversationFromSession();
  });
  initNewSessionButton();
  initShareButton();
  initSidebarNavigation();
  initProfileButton();
});

console.log('AI Recommend End');
