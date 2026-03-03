export { };
console.log('📖 ChaekMate Recommend 로드 완료!');

// ==================== API 설정 ====================
const API_BASE_URL = 'http://localhost:8000/api/v1';
const CURATOR_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000;
const PERSONALIZED_CACHE_TTL_MS = 20 * 60 * 1000;
const PERSONALIZED_CACHE_STALE_TTL_MS = 6 * 60 * 60 * 1000;
const CURATOR_CACHE_STALE_TTL_MS = 8 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 4500;
const PERSONALIZED_POOL_SIZE = 8;
const PERSONALIZED_DISPLAY_SIZE = 4;

// ==================== 인터페이스 ====================
interface BookAPI {
    id: number;
    title: string;
    author: string;
    publisher: string;
    price: number;
    cover_image: string;
    rating?: number;
    description?: string;
    theme?: string;
    reason?: string;
    match_score?: number | null;
    ranking?: number;
    ranking_change?: number | null;
}

interface CuratorPickResponse {
    success: boolean;
    data: BookWithCurator[];
    cached?: boolean;
    cache_fresh?: boolean;
    refreshed_at?: string;
    cache_expires_at?: string;
    selection_ai_provider?: string;
    selection_ai_model?: string;
}

interface BookWithCurator extends BookAPI {
    curator_name?: string;
    curator_specialty?: string;
    curator_avatar?: string;
    curator_comment?: string;
}

interface AgeBookResponse {
    success: boolean;
    age: string;
    data: BookAPI[];
}

interface PopularBookResponse {
    success: boolean;
    data: BookAPI[];
}

interface PersonalizedRecommendationResponse {
    success: boolean;
    message: string;
    books: BookAPI[];
    ai_provider?: string;
    ai_model?: string;
    fallback_applied?: boolean;
    fallback_reason?: string | null;
}

interface LocalCachePayload<T> {
    value: T;
    storedAt: number;
    freshUntil: number;
    staleUntil: number;
}

let curatorRefreshTimer: number | null = null;
let personalizedRotationLocked = false;

function escapeHtml(value: string): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function getAccessToken(): string | null {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw) return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return token || null;
}

function getFallbackCover(): string {
    return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='280'%3E%3Crect fill='%23ddd' width='200' height='280'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%23999' font-size='14'%3E책 표지%3C/text%3E%3C/svg%3E";
}

function buildScopedCacheKey(base: string): string {
    const token = getAccessToken();
    if (!token) return `${base}:guest`;
    const scope = token.slice(-24);
    return `${base}:${scope}`;
}

function readLocalCache<T>(key: string, allowStale = true): T | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as LocalCachePayload<T>;
        if (!parsed || typeof parsed !== 'object') return null;
        const now = Date.now();
        if (!allowStale && now > Number(parsed.freshUntil || 0)) return null;
        if (now > Number(parsed.staleUntil || 0)) return null;
        return parsed.value;
    } catch {
        return null;
    }
}

function writeLocalCache<T>(key: string, value: T, freshMs: number, staleMs: number): void {
    try {
        const now = Date.now();
        const payload: LocalCachePayload<T> = {
            value,
            storedAt: now,
            freshUntil: now + freshMs,
            staleUntil: now + staleMs,
        };
        localStorage.setItem(key, JSON.stringify(payload));
    } catch {
        // ignore
    }
}

async function fetchWithTimeout(input: string, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timeoutId);
    }
}

function pickPersonalizedDisplayBooks(pool: BookAPI[], count = PERSONALIZED_DISPLAY_SIZE): BookAPI[] {
    if (!Array.isArray(pool) || pool.length === 0) return [];
    if (pool.length <= count) return pool.slice(0, count);

    const cursorKey = buildScopedCacheKey('recommend:personalized:cursor');
    let cursor = Number(localStorage.getItem(cursorKey) || '0');
    if (!Number.isFinite(cursor) || cursor < 0) cursor = 0;
    cursor = Math.floor(cursor) % pool.length;

    const picked: BookAPI[] = [];
    for (let i = 0; i < pool.length && picked.length < count; i += 1) {
        picked.push(pool[(cursor + i) % pool.length]);
    }

    if (!personalizedRotationLocked) {
        localStorage.setItem(cursorKey, String((cursor + 1) % pool.length));
        personalizedRotationLocked = true;
    }

    return picked;
}

// ==================== 검색 기능 ====================
function initSearch(): void {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput') as HTMLInputElement;

    const handleSearch = (): void => {
        const keyword = searchInput?.value.trim();
        if (keyword) {
            window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
        }
    };

    searchBtn?.addEventListener('click', handleSearch);

    searchInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
            handleSearch();
        }
    });

    console.log('✅ 검색 기능 초기화 완료');
}

// ==================== AI 맞춤 추천 로드 ====================
async function fetchPopularFallbackBooks(limit = 4): Promise<BookAPI[]> {
    const response = await fetch(`${API_BASE_URL}/books/popular?limit=${limit}`);
    if (!response.ok) return [];
    const payload: PopularBookResponse = await response.json();
    if (!payload.success || !Array.isArray(payload.data)) return [];
    return payload.data.slice(0, limit);
}

function renderPersonalizedAIBooks(books: BookAPI[]): void {
    const grid = document.querySelector('.ai-books-grid') as HTMLElement | null;
    if (!grid) return;

    if (!books.length) {
        grid.innerHTML = `
            <div class="ai-book-card book-card">
                <div class="book-cover">
                    <img src="${getFallbackCover()}" alt="추천 도서">
                    <div class="match-badge">AI PICK</div>
                </div>
                <div class="book-info">
                    <h3>추천 도서를 준비 중입니다</h3>
                    <p class="book-author">잠시 후 다시 시도해주세요</p>
                </div>
            </div>
        `;
        return;
    }

    grid.innerHTML = books.map((book) => {
        const title = escapeHtml(book.title || '제목 없음');
        const author = escapeHtml((book.author || '저자 미상').replace(/\^/g, ', '));
        const cover = escapeHtml(book.cover_image || getFallbackCover());
        const score = Number(book.match_score);
        const badgeLabel = Number.isFinite(score) && score > 0
            ? `${Math.round(score)}% MATCH`
            : 'AI PICK';

        return `
            <div class="ai-book-card book-card" data-book-id="${book.id}">
                <div class="book-cover">
                    <img src="${cover}" alt="${title}">
                    <div class="match-badge">${escapeHtml(badgeLabel)}</div>
                </div>
                <div class="book-info">
                    <h3>${title}</h3>
                    <p class="book-author">${author}</p>
                </div>
            </div>
        `;
    }).join('');

    initAIPersonalizedBooks();
}

function renderPersonalizedAISkeleton(count = 4): void {
    const grid = document.querySelector('.ai-books-grid') as HTMLElement | null;
    if (!grid) return;

    grid.innerHTML = Array.from({ length: count })
        .map(
            () => `
            <div class="ai-book-card book-card is-loading" aria-hidden="true">
                <div class="book-cover skeleton-block"></div>
                <div class="book-info">
                    <div class="skeleton-line skeleton-title"></div>
                    <div class="skeleton-line skeleton-author"></div>
                </div>
            </div>
        `,
        )
        .join('');
}

async function loadPersonalizedAIBooks(): Promise<void> {
    const token = getAccessToken();
    const cacheKey = buildScopedCacheKey('recommend:personalized');

    try {
        if (!token) {
            const fallbackBooks = await fetchPopularFallbackBooks(4);
            renderPersonalizedAIBooks(fallbackBooks);
            return;
        }

        const cachedBooks = readLocalCache<BookAPI[]>(cacheKey, true);
        const hasCachedBooks = Array.isArray(cachedBooks) && cachedBooks.length > 0;
        if (hasCachedBooks) {
            renderPersonalizedAIBooks(pickPersonalizedDisplayBooks(cachedBooks, PERSONALIZED_DISPLAY_SIZE));
            return;
        } else {
            renderPersonalizedAISkeleton(4);
        }

        const response = await fetchWithTimeout(`${API_BASE_URL}/recommendations/home/personalized-books?limit=${PERSONALIZED_POOL_SIZE}`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });

        if (response.status === 401 || response.status === 403) {
            const fallbackBooks = await fetchPopularFallbackBooks(4);
            renderPersonalizedAIBooks(fallbackBooks);
            return;
        }

        if (!response.ok) {
            throw new Error(`Failed to fetch personalized books: ${response.status}`);
        }

        const payload: PersonalizedRecommendationResponse = await response.json();
        if (!payload.success || !Array.isArray(payload.books)) {
            throw new Error('Invalid personalized recommendation response');
        }

        const nextPool = payload.books.slice(0, PERSONALIZED_POOL_SIZE);
        renderPersonalizedAIBooks(pickPersonalizedDisplayBooks(nextPool, PERSONALIZED_DISPLAY_SIZE));
        writeLocalCache(cacheKey, nextPool, PERSONALIZED_CACHE_TTL_MS, PERSONALIZED_CACHE_STALE_TTL_MS);

        console.log(
            `✅ 개인화 AI 추천 로드 완료: ${payload.books.length}권 (${payload.ai_provider || '-'} / ${payload.ai_model || '-'})`,
        );
    } catch (error) {
        console.error('❌ 개인화 AI 추천 로드 실패:', error);
        const fallbackBooks = await fetchPopularFallbackBooks(4);
        renderPersonalizedAIBooks(fallbackBooks);
    }
}

function initAIPersonalizedBooks(): void {
    const cards = document.querySelectorAll('.ai-book-card[data-book-id]');
    cards.forEach((card) => {
        card.addEventListener('click', () => {
            const bookId = card.getAttribute('data-book-id');
            if (!bookId) return;
            window.location.href = `/book-detail.html?id=${bookId}`;
        });
    });
}

// ==================== 큐레이터 추천 로드 ====================
async function loadCuratorPicks(): Promise<void> {
    try {
        console.log('🔄 큐레이터 추천 로딩 중...');
        const token = getAccessToken();
        const cacheKey = buildScopedCacheKey('recommend:curator-picks:3');

        if (!token) {
            renderCuratorPicksFallback();
            scheduleNextCuratorRefresh();
            return;
        }

        const cachedPicks = readLocalCache<BookWithCurator[]>(cacheKey, true);
        const hasCachedPicks = Array.isArray(cachedPicks) && cachedPicks.length > 0;
        if (hasCachedPicks) {
            renderCuratorPicks(cachedPicks.slice(0, 3));
            scheduleNextCuratorRefresh();
            return;
        }

        const response = await fetchWithTimeout(`${API_BASE_URL}/books/curator-picks?limit=3`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });

        if (!response.ok) {
            throw new Error('Failed to fetch curator picks');
        }

        const result: CuratorPickResponse = await response.json();

        console.log('📦 API 응답:', result);

        if (result.success && result.data.length > 0) {
            const nextPicks = result.data.slice(0, 3);
            renderCuratorPicks(nextPicks);
            const expiresAtMs = result.cache_expires_at ? Date.parse(result.cache_expires_at) : NaN;
            const freshMs = Number.isFinite(expiresAtMs) ? Math.max(5_000, expiresAtMs - Date.now()) : CURATOR_REFRESH_INTERVAL_MS;
            writeLocalCache(cacheKey, nextPicks, freshMs, CURATOR_CACHE_STALE_TTL_MS);
        } else {
            console.warn('⚠️ 큐레이터 추천 데이터 없음');
        }

        scheduleNextCuratorRefresh(result.cache_expires_at);
        if (result.selection_ai_provider || result.selection_ai_model) {
            console.log(
                `🤖 큐레이터 선정 모델: ${result.selection_ai_provider || '-'} / ${result.selection_ai_model || '-'}`,
            );
        }

        console.log('✅ 큐레이터 추천 로드 완료:', result.data.length);
    } catch (error) {
        console.error('❌ 큐레이터 추천 로드 실패:', error);
        // 폴백: 더미 데이터 표시
        renderCuratorPicksFallback();
        scheduleNextCuratorRefresh();
    }
}

function scheduleNextCuratorRefresh(cacheExpiresAt?: string): void {
    if (curatorRefreshTimer !== null) {
        window.clearTimeout(curatorRefreshTimer);
        curatorRefreshTimer = null;
    }

    let delayMs = CURATOR_REFRESH_INTERVAL_MS;
    if (cacheExpiresAt) {
        const expiresTs = Date.parse(cacheExpiresAt);
        if (Number.isFinite(expiresTs)) {
            delayMs = Math.max(15_000, expiresTs - Date.now() + 1000);
        }
    }

    curatorRefreshTimer = window.setTimeout(() => {
        console.log('🔄 6시간 주기 큐레이터 추천 자동 새로고침');
        loadCuratorPicks();
    }, delayMs);
}

// ==================== 큐레이터 추천 렌더링 ====================
function renderCuratorPicks(books: BookWithCurator[]): void {
    const curatorPicks = document.querySelector('.curator-picks');
    if (!curatorPicks) return;

    console.log('📚 큐레이터 추천 렌더링 시작:', books);

    curatorPicks.innerHTML = books.map((book) => {
        // ✅ API에서 받은 실제 큐레이터 정보 사용 (더미 데이터 사용 안 함)
        const curatorName = escapeHtml(book.curator_name || '서포터즈');
        const curatorSpecialty = escapeHtml(book.curator_specialty || '도서 전문');
        const curatorAvatar = escapeHtml(book.curator_avatar || '책');
        const curatorComment = escapeHtml(book.curator_comment || '이 책을 추천합니다.');
        const bookTitle = escapeHtml(book.title || '제목 없음');
        const bookAuthor = escapeHtml(book.author || '작자 미상');
        const bookPublisher = escapeHtml(book.publisher || '출판사 정보 없음');
        const bookCover = escapeHtml(
            book.cover_image ||
            "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='140'%3E%3Crect fill='%23ddd' width='100' height='140'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%23999' font-size='14'%3E책 표지%3C/text%3E%3C/svg%3E",
        );
        const bookPrice = Number.isFinite(book.price) ? `${book.price.toLocaleString()}원` : '-';

        console.log(`✅ ${bookTitle}`);
        console.log(`   큐레이터: ${curatorName} (${curatorSpecialty})`);
        console.log(`   멘트: ${curatorComment.substring(0, 50)}...`);

        return `
            <div class="curator-card">
                <div class="curator-info">
                    <div class="curator-avatar">${curatorAvatar}</div>
                    <div class="curator-name">
                        <strong>${curatorName}</strong> 서포터즈
                        <span>${curatorSpecialty}</span>
                    </div>
                </div>
                <div class="curator-comment">
                    "${curatorComment}"
                </div>
                <div class="curator-book" data-book-id="${book.id}">
                    <div class="book-cover-small">
                        <img src="${bookCover}" 
                             alt="${bookTitle}"
                             onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'100\' height=\'140\'%3E%3Crect fill=\'%23ddd\' width=\'100\' height=\'140\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dy=\'.3em\' fill=\'%23999\' font-size=\'14\'%3E책 표지%3C/text%3E%3C/svg%3E'">
                    </div>
                    <div class="book-info-small">
                        <h4>${bookTitle}</h4>
                        <p>${bookAuthor} · ${bookPublisher}</p>
                        <p class="price">${bookPrice}</p>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    // 클릭 이벤트 재등록
    initCuratorBooks();

    console.log('✨ 큐레이터 카드 렌더링 완료');
}

// ==================== 폴백 렌더링 (API 실패 시) ====================
function renderCuratorPicksFallback(): void {
    const curatorPicks = document.querySelector('.curator-picks');
    if (!curatorPicks) return;

    console.log('⚠️ 폴백 데이터 사용');

    curatorPicks.innerHTML = `
        <div class="supporters-auth-required">
            <p class="supporters-auth-title">서포터즈 추천은 로그인 후 이용할 수 있습니다.</p>
            <p class="supporters-auth-desc">로그인하면 취향 기반 서포터즈 추천 도서를 확인할 수 있어요.</p>
            <a class="supporters-auth-link" href="/login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}">로그인하러 가기</a>
        </div>
    `;
}

// ==================== 테마 카드 클릭 ====================
function initThemeCards(): void {
    const themeCards = document.querySelectorAll('.theme-card-minimal[data-theme], .theme-card[data-theme]') as NodeListOf<HTMLElement>;

    themeCards.forEach((card: HTMLElement) => {
        const themeKey = card.getAttribute('data-theme') || 'work';
        const goThemePage = (): void => {
            console.log('테마 클릭:', themeKey);
            window.location.href = `/theme-recommend.html?theme=${encodeURIComponent(themeKey)}`;
        };

        card.addEventListener('click', goThemePage);
        card.addEventListener('keydown', (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                goThemePage();
            }
        });

        if (!card.hasAttribute('tabindex')) {
            card.setAttribute('tabindex', '0');
        }
        card.setAttribute('role', 'button');
    });

    console.log('✅ 테마 카드 초기화 완료');
}

// ==================== 큐레이터 추천 도서 클릭 ====================
function initCuratorBooks(): void {
    const curatorBooks = document.querySelectorAll('.curator-book');

    curatorBooks.forEach(book => {
        book.addEventListener('click', () => {
            const bookTitle = book.querySelector('h4')?.textContent;
            const bookId = book.getAttribute('data-book-id') || '1';

            console.log('큐레이터 추천 도서 클릭:', bookTitle);
            window.location.href = `/book-detail.html?id=${bookId}`;
        });
    });

    console.log('✅ 큐레이터 추천 초기화 완료');
}

// ==================== 연령별 추천 로드 ====================
async function loadAgeBooks(age: string): Promise<void> {
    try {
        const response = await fetch(`${API_BASE_URL}/books/by-age?age=${age}&limit=5`);

        if (!response.ok) {
            throw new Error('Failed to fetch age books');
        }

        const result: AgeBookResponse = await response.json();

        if (result.success && result.data.length > 0) {
            renderAgeBooks(result.data, age);
        }

        console.log(`✅ ${age} 연령별 추천 로드 완료:`, result.data.length);
    } catch (error) {
        console.error(`❌ ${age} 연령별 추천 로드 실패:`, error);
    }
}

// ==================== 연령별 추천 렌더링 ====================
function renderAgeBooks(books: BookAPI[], age: string): void {
    const ageBooks = document.getElementById('ageBooks');
    if (!ageBooks) return;

    // 해당 연령대 그리드 찾기
    const targetGrid = ageBooks.querySelector(`[data-age="${age}"]`);
    if (!targetGrid) return;

    targetGrid.innerHTML = books.map(book => `
        <div class="book-card" data-book-id="${book.id}">
            <div class="book-cover">
                <img src="${book.cover_image || 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'200\' height=\'280\'%3E%3Crect fill=\'%23ddd\' width=\'200\' height=\'280\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dy=\'.3em\' fill=\'%23999\' font-size=\'14\'%3E책 표지%3C/text%3E%3C/svg%3E'}" alt="${book.title}">
            </div>
            <div class="book-info">
                <h3>${book.title}</h3>
                <p class="book-author">${book.author}</p>
            </div>
        </div>
    `).join('');

    // 클릭 이벤트 재등록
    initBookCards();
}

// ==================== 연령별 탭 ====================
function initAgeTabs(): void {
    const ageTabs = document.querySelectorAll('.age-tab');
    const ageBookGroups = document.querySelectorAll('.age-books .books-grid');

    ageTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const age = tab.getAttribute('data-age');
            if (!age) return;

            // 탭 활성화
            ageTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            // 책 목록 표시
            ageBookGroups.forEach(group => {
                const groupElement = group as HTMLElement;
                const groupAge = groupElement.getAttribute('data-age');

                groupElement.style.display = (groupAge === age) ? 'grid' : 'none';
            });

            // API 호출 - 데이터가 없는 경우만
            const targetGrid = document.querySelector(`[data-age="${age}"]`);
            if (targetGrid && targetGrid.children.length === 0) {
                loadAgeBooks(age);
            }

            console.log('연령 탭 변경:', age);
        });
    });

    console.log('✅ 연령별 탭 초기화 완료');
}

// ==================== 실시간 인기 도서 로드 ====================
async function loadTrendingBooks(): Promise<void> {
    try {
        const response = await fetch(`${API_BASE_URL}/books/popular?limit=10`);

        if (!response.ok) {
            throw new Error('Failed to fetch trending books');
        }

        const result: PopularBookResponse = await response.json();

        if (result.success && result.data.length > 0) {
            renderTrendingBooks(result.data);
        }

        console.log('✅ 실시간 인기 도서 로드 완료:', result.data.length);
    } catch (error) {
        console.error('❌ 실시간 인기 도서 로드 실패:', error);
    }
}

// ==================== 실시간 인기 도서 렌더링 ====================
function renderTrendingBooks(books: BookAPI[]): void {
    const trendingBooksLeft = document.querySelector('.trending-books-left');
    const trendingBooksRight = document.querySelector('.trending-books-right');

    if (!trendingBooksLeft || !trendingBooksRight) return;

    // 1-5위
    trendingBooksLeft.innerHTML = books.slice(0, 5).map(book => {
        let badgeHTML = '';
        const change = book.ranking_change;

        if (change === null || change === undefined) {
            badgeHTML = '-';
        } else if (change > 0) {
            badgeHTML = `↑ ${change}`;
        } else if (change < 0) {
            badgeHTML = `↓ ${Math.abs(change)}`;
        } else {
            badgeHTML = '-';
        }

        return `
            <div class="trending-item" data-book-id="${book.id}">
                <div>
                    <div class="trending-rank">${book.ranking}</div>
                    <div class="trending-info">
                        <h4>${book.title}</h4>
                        <p>${book.author} · ${book.publisher}</p>
                        <div class="trending-badge up">${badgeHTML}</div>
                    </div>
                </div>
                <div>
                    <div class="trending-price">${book.price.toLocaleString()}원</div>
                </div>
            </div>
        `;
    }).join('');

    // 6-10위 (있다면)
    if (books.length > 5) {
        trendingBooksRight.innerHTML = books.slice(5, 10).map(book => {
            let badgeHTML = '';
            const change = book.ranking_change;

            if (change === null || change === undefined) {
                badgeHTML = '-';
            } else if (change > 0) {
                badgeHTML = `↑ ${change}`;
            } else if (change < 0) {
                badgeHTML = `↓ ${Math.abs(change)}`;
            } else {
                badgeHTML = '-';
            }

            return `
                <div class="trending-item" data-book-id="${book.id}">
                    <div>
                        <div class="trending-rank">${book.ranking}</div>
                        <div class="trending-info">
                            <h4>${book.title}</h4>
                            <p>${book.author} · ${book.publisher}</p>
                            <div class="trending-badge up">${badgeHTML}</div>
                        </div>
                    </div>
                    <div>
                        <div class="trending-price">${book.price.toLocaleString()}원</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // 클릭 이벤트 재등록
    initTrendingBooks();
}

// ==================== 책 카드 클릭 ====================
function initBookCards(): void {
    const bookCards = document.querySelectorAll('.book-card');

    bookCards.forEach(card => {
        card.addEventListener('click', () => {
            const bookId = card.getAttribute('data-book-id') || '1';
            console.log('도서 클릭:', bookId);
            window.location.href = `/book-detail.html?id=${bookId}`;
        });
    });

    console.log('✅ 책 카드 클릭 초기화 완료');
}

// ==================== 실시간 인기 도서 클릭 ====================
function initTrendingBooks(): void {
    const trendingItems = document.querySelectorAll('.trending-item');

    trendingItems.forEach(item => {
        item.addEventListener('click', () => {
            const bookTitle = item.querySelector('h4')?.textContent;
            const bookId = item.getAttribute('data-book-id') || '1';

            console.log('실시간 인기 도서 클릭:', bookTitle);
            window.location.href = `/book-detail.html?id=${bookId}`;
        });
    });

    console.log('✅ 실시간 인기 도서 초기화 완료');
}

// ==================== 스크롤 애니메이션 ====================
function initScrollAnimations(): void {
    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        },
        { threshold: 0.1 }
    );

    const animatedElements = document.querySelectorAll(
        '.theme-card, .curator-card, .book-card, .trending-item'
    );

    animatedElements.forEach(el => observer.observe(el));

    console.log('✅ 스크롤 애니메이션 초기화 완료');
}

// ==================== AI 추천 배너 클릭 ====================
function initAIBanner(): void {
    const bannerBtn = document.querySelector('.banner-btn');
    const bannerMoreBtn = document.querySelector('.banner-more-btn');

    bannerBtn?.addEventListener('click', (e: Event) => {
        e.preventDefault();
        console.log('AI 추천 배너 클릭');
        window.location.href = '/ai-recommend.html';
    });

    bannerMoreBtn?.addEventListener('click', (e: Event) => {
        e.preventDefault();
        console.log('내 취향 더보기 클릭');
        const section = document.getElementById('aiPersonalizedSection');
        section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    console.log('✅ AI 배너 초기화 완료');
}

// ==================== 메인 초기화 ====================
function initRecommend(): void {
    console.log('🎬 ChaekMate Recommend 초기화 시작...');

    initSearch();
    initThemeCards();
    initAgeTabs();
    initScrollAnimations();
    initAIBanner();

    // API 데이터 로드
    loadPersonalizedAIBooks();
    loadCuratorPicks();
    loadAgeBooks('20s'); // 기본 20대 데이터 로드
    loadTrendingBooks();

    console.log('✨ ChaekMate Recommend 초기화 완료!');
}

// DOMContentLoaded 이벤트에서 초기화
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initRecommend);
} else {
    initRecommend();
}
