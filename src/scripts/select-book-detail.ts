import { API_BASE_URL } from './runtime-config.js';

export {};

const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
const DEFAULT_IMAGE = 'https://via.placeholder.com/420x600/e0e0e0/999999?text=No+Image';

interface BookDetail {
    id: number;
    title: string;
    author: string;
    publisher: string;
    isbn: string;
    cover_image: string;
    description: string;
    price: number;
    rating: number;
    theme?: string;
    category?: string;
    published_date?: string | null;
    page_count?: number | null;
    match_score?: number | null;
}

interface BookSummary {
    id: number;
    title: string;
    author: string;
    cover_image: string;
}

interface LocalStoredReview {
    bookId: number;
    rating: number;
}

interface ApiDetailResponse {
    success: boolean;
    data?: BookDetail;
}

interface ApiRelatedResponse {
    success: boolean;
    data?: BookSummary[];
}

function formatDate(input?: string | null): string {
    if (!input) return '-';
    return input.replace(/-/g, '.');
}

function resolveCategoryLabel(themeOrCategory?: string): string {
    const normalized = String(themeOrCategory || '').trim().toLowerCase();
    const labelMap: Record<string, string> = {
        work: '경제/경영/자기계발',
        growth: '경제/경영/자기계발',
        goals: '경제/경영/자기계발',
        healing: '인문/사회/역사',
        humanities: '인문/사회/역사',
        science: '과학/기술',
        economics: '경제/경영',
        'self-improvement': '자기계발',
        novel: '소설/시/희곡',
        essay: '에세이',
        art: '예술/디자인',
        children: '아동',
        comic: '만화',
        history: '역사',
        philosophy: '철학',
        technology: '기술',
    };
    return labelMap[normalized] || '도서';
}

function toSafeRating(value: unknown): number {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 0;
    return Math.max(0, Math.min(5, numeric));
}

function parseLocalStoredReview(value: unknown): LocalStoredReview | null {
    if (!value || typeof value !== 'object') return null;
    const item = value as Partial<LocalStoredReview>;
    const bookId = Number.parseInt(String(item.bookId ?? ''), 10);
    const rating = Number.parseInt(String(item.rating ?? ''), 10);

    if (!Number.isFinite(bookId) || bookId <= 0) return null;
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) return null;

    return { bookId, rating };
}

function getLocalBookRatingStats(bookId: number): { average: number; count: number } | null {
    const raw = localStorage.getItem(LOCAL_REVIEW_STORAGE_KEY);
    if (!raw) return null;

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return null;

        const reviews = parsed
            .map(parseLocalStoredReview)
            .filter((item): item is LocalStoredReview => item !== null && item.bookId === bookId);

        if (reviews.length === 0) return null;

        const total = reviews.reduce((acc, item) => acc + item.rating, 0);
        return {
            average: total / reviews.length,
            count: reviews.length
        };
    } catch (error) {
        console.warn('로컬 리뷰 파싱 실패:', error);
        return null;
    }
}

function getBookIdFromQuery(): number | null {
    const params = new URLSearchParams(window.location.search);
    const id = Number(params.get('id') || '0');
    if (!id || Number.isNaN(id)) return null;
    return id;
}

function getAccessToken(): string | null {
    return localStorage.getItem('access_token') || localStorage.getItem('token');
}

function checkLoginStatus(): boolean {
    return !!getAccessToken();
}

function renderBookMatchScore(book: BookDetail): void {
    const fitBox = document.getElementById('bookFitBox');
    const fitScore = document.getElementById('bookFitScore');
    const fitLevel = document.getElementById('bookFitLevel');
    const fitGaugeProgress = document.getElementById('bookFitGaugeProgress') as unknown as SVGPathElement | null;
    const fitLock = document.getElementById('bookFitLock');
    if (!fitBox || !fitScore || !fitLock || !fitGaugeProgress) return;
    const toneClasses = ['fit-tone-red', 'fit-tone-green', 'fit-tone-blue', 'fit-tone-neutral'];
    const clearToneClasses = (): void => {
        toneClasses.forEach((className) => fitBox.classList.remove(className));
    };
    const setToneByScore = (targetScore: number | null): void => {
        clearToneClasses();
        if (targetScore === null) {
            fitBox.classList.add('fit-tone-neutral');
            return;
        }
        if (targetScore >= 67) fitBox.classList.add('fit-tone-blue');
        else if (targetScore >= 34) fitBox.classList.add('fit-tone-green');
        else fitBox.classList.add('fit-tone-red');
    };

    const isLoggedIn = checkLoginStatus();
    const score =
        typeof book.match_score === 'number' && Number.isFinite(book.match_score)
            ? Math.max(0, Math.min(100, Math.round(book.match_score)))
            : null;
    const gaugeLength = 157;

    if (!isLoggedIn) {
        fitBox.classList.add('is-locked');
        setToneByScore(null);
        fitScore.textContent = '--%';
        if (fitLevel) fitLevel.textContent = '로그인 필요';
        fitGaugeProgress.style.strokeDashoffset = `${gaugeLength}`;
        fitLock.textContent = '🔒 로그인 후 확인 가능';
        return;
    }

    fitBox.classList.remove('is-locked');
    fitLock.textContent = '';
    if (score === null) {
        setToneByScore(null);
        fitScore.textContent = '--%';
        if (fitLevel) fitLevel.textContent = '데이터 수집 중';
        fitGaugeProgress.style.strokeDashoffset = `${gaugeLength}`;
        return;
    }

    setToneByScore(score);
    fitScore.textContent = `${score}%`;
    fitGaugeProgress.style.strokeDashoffset = `${gaugeLength * (1 - score / 100)}`;

    if (fitLevel) {
        if (score >= 67) fitLevel.textContent = '높음';
        else if (score >= 34) fitLevel.textContent = '중간';
        else fitLevel.textContent = '낮음';
    }
}

function renderBookDetail(book: BookDetail): void {
    const titleEl = document.getElementById('bookTitle');
    const breadcrumbTitleEl = document.getElementById('breadcrumbTitle');
    const authorEl = document.getElementById('bookAuthor');
    const publisherEl = document.getElementById('bookPublisher');
    const categoryEl = document.getElementById('bookCategory');
    const descEl = document.getElementById('bookDescription');
    const priceEl = document.getElementById('bookPrice');
    const ratingEl = document.getElementById('bookRating');
    const isbnEl = document.getElementById('bookIsbn');
    const dateEl = document.getElementById('bookPublishedDate');
    const pageCountEl = document.getElementById('bookPageCount');
    const imageEl = document.getElementById('bookImage') as HTMLImageElement | null;
    const localStats = getLocalBookRatingStats(book.id);
    const displayRating = localStats ? toSafeRating(localStats.average) : 0;

    if (titleEl) titleEl.textContent = book.title || '제목 없음';
    if (breadcrumbTitleEl) breadcrumbTitleEl.textContent = book.title || '도서 상세';
    if (authorEl) authorEl.textContent = book.author || '저자 정보 없음';
    if (publisherEl) publisherEl.textContent = book.publisher || '출판사 정보 없음';
    if (categoryEl) categoryEl.textContent = resolveCategoryLabel(book.theme || book.category);
    if (descEl) descEl.textContent = book.description || '도서 설명이 없습니다.';
    if (priceEl) priceEl.textContent = `${(book.price || 0).toLocaleString()}원`;
    if (ratingEl) ratingEl.textContent = `★ ${displayRating.toFixed(1)}`;
    if (isbnEl) isbnEl.textContent = book.isbn || '-';
    if (dateEl) dateEl.textContent = formatDate(book.published_date);
    if (pageCountEl) pageCountEl.textContent = book.page_count ? `${book.page_count}페이지` : '-';

    if (imageEl) {
        imageEl.src = book.cover_image || DEFAULT_IMAGE;
        imageEl.alt = book.title || '도서 표지';
        imageEl.onerror = () => {
            imageEl.src = DEFAULT_IMAGE;
        };
    }

    renderBookMatchScore(book);
}

function renderError(message: string): void {
    const container = document.querySelector('.detail-main');
    if (!container) return;

    const errorEl = document.createElement('div');
    errorEl.className = 'error-message';
    errorEl.textContent = message;
    container.appendChild(errorEl);
}

function renderRelatedBooks(books: BookSummary[]): void {
    const grid = document.getElementById('relatedGrid');
    if (!grid) return;

    if (!books.length) {
        grid.innerHTML = '<p class="error-message">연관 도서가 없습니다.</p>';
        return;
    }

    grid.innerHTML = books
        .slice(0, 4)
        .map((book) => `
            <article class="related-card" data-book-id="${book.id}">
                <div class="related-cover">
                    <img src="${book.cover_image || DEFAULT_IMAGE}" alt="${book.title}">
                </div>
                <h3 class="related-title">${book.title}</h3>
                <p class="related-author">${book.author}</p>
            </article>
        `)
        .join('');

    grid.querySelectorAll('.related-card').forEach((card) => {
        card.addEventListener('click', () => {
            const id = Number((card as HTMLElement).getAttribute('data-book-id') || '0');
            if (!id) return;
            window.location.href = `/select-book-detail.html?id=${id}`;
        });
    });
}

async function loadBookDetail(bookId: number): Promise<void> {
    const headers: HeadersInit = {};
    const token = getAccessToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}/books/${bookId}`, { headers });
    const result: ApiDetailResponse = await response.json();

    if (!response.ok || !result.success || !result.data) {
        throw new Error('도서 상세 데이터를 불러오지 못했습니다.');
    }

    renderBookDetail(result.data);
}

async function loadRelatedBooks(bookId: number): Promise<void> {
    try {
        const response = await fetch(`${API_BASE_URL}/books/${bookId}/related?limit=4`);
        const result: ApiRelatedResponse = await response.json();
        if (!response.ok || !result.success || !result.data) {
            return;
        }
        renderRelatedBooks(result.data);
    } catch (error) {
        console.error(error);
    }
}

function initHeaderSearchBridge(): void {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput') as HTMLInputElement | null;

    const handleSearch = (): void => {
        const keyword = searchInput?.value.trim();
        if (!keyword) return;
        window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
    };

    searchBtn?.addEventListener('click', handleSearch);
    searchInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter') handleSearch();
    });
}

function initPageActions(bookId: number): void {
    const backToListBtn = document.getElementById('backToListBtn');
    const selectThisBookBtn = document.getElementById('selectThisBookBtn');
    const goCompareBtn = document.getElementById('goCompareBtn');

    backToListBtn?.addEventListener('click', () => {
        window.location.href = '/all-book.html';
    });

    selectThisBookBtn?.addEventListener('click', () => {
        window.location.href = `/all-book.html?select=${bookId}`;
    });

    goCompareBtn?.addEventListener('click', () => {
        window.location.href = '/all-book.html';
    });
}

async function initSelectBookDetailPage(): Promise<void> {
    initHeaderSearchBridge();

    const bookId = getBookIdFromQuery();
    if (!bookId) {
        renderError('잘못된 도서 접근입니다. 다시 선택해주세요.');
        return;
    }

    initPageActions(bookId);

    try {
        await loadBookDetail(bookId);
        await loadRelatedBooks(bookId);
    } catch (error) {
        console.error(error);
        renderError('도서 상세 정보를 불러오지 못했습니다.');
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initSelectBookDetailPage();
    });
} else {
    initSelectBookDetailPage();
}
