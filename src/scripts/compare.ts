import { applyLoginBlurGuard } from './auth-guard.js';
import { API_BASE_URL as COMPARE_API_BASE_URL } from './runtime-config.js';

export {};

console.log('📊 ChaekMate Compare 로드 완료!');

const SELECTED_BOOKS_STORAGE_KEY = 'allBookSelectedIds';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
const FALLBACK_COVER_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='280'%3E%3Crect fill='%23ddd' width='200' height='280'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%23999' font-size='14'%3E이미지 없음%3C/text%3E%3C/svg%3E";
let selectedBookIds: number[] = [];
const selectedBooksById: Record<number, Book> = {};
const ACCESS_TOKEN_KEY = 'access_token';
const TOKEN_FALLBACK_KEY = 'token';

interface Book {
    id: number;
    title: string;
    author: string;
    publisher: string;
    isbn: string;
    cover_image: string;
    description: string;
    price: number;
    rating: number;
    theme: string;
}

interface LocalStoredReview {
    bookId: number;
    rating: number;
}

interface CompareResponse {
    success: boolean;
    books?: Book[];
    comparison_summary?: {
        lowest_price: number | null;
        highest_price: number | null;
        average_price: number | null;
        lowest_rating: number | null;
        highest_rating: number | null;
        average_rating: number | null;
    };
    data?: {
        books: Book[];
        comparison_summary: {
            lowest_price: number | null;
            highest_price: number | null;
            average_price: number | null;
            lowest_rating: number | null;
            highest_rating: number | null;
            average_rating: number | null;
        };
    };
}

interface PersonalizedBookFit {
    id: number;
    title: string;
    author: string;
    fit_score: number;
    fit_reason: string;
    facet_scores: Record<string, number>;
    ai_fit_score?: number;
    blended_fit_score?: number;
    ai_pros?: string[];
    ai_cons?: string[];
    ai_comment?: string;
}

interface PersonalizedCompareResponse {
    success: boolean;
    recommended_book_id: number;
    recommended_reason: string;
    books: PersonalizedBookFit[];
    not_found_ids: number[];
    ai_summary?: string;
    ai_provider?: string;
    ai_model?: string;
}

interface CompareSummary {
    lowest_price: number | null;
    highest_price: number | null;
    average_price: number | null;
    lowest_rating: number | null;
    highest_rating: number | null;
    average_rating: number | null;
}

interface PersonalizedMeta {
    recommendedBookId: number;
    recommendedReason: string;
    aiSummary: string;
    aiProvider?: string;
    aiModel?: string;
    fitMap: Map<number, PersonalizedBookFit>;
}

type PersonalizedRequestResult =
    | { type: 'ok'; data: PersonalizedCompareResponse }
    | { type: 'skip'; reason: 'no_token' | 'unauthorized' | 'profile_missing' | 'server_error'; message: string };

function escapeHtml(value: string): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function getCurrentPathWithQuery(): string {
    return `${window.location.pathname}${window.location.search}`;
}

function getLoginRedirectUrl(): string {
    return `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
}

function getAccessToken(): string | null {
    const raw = localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(TOKEN_FALLBACK_KEY);
    if (!raw) return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return token || null;
}

function persistSelectedBookIds(): void {
    try {
        sessionStorage.setItem(SELECTED_BOOKS_STORAGE_KEY, JSON.stringify(selectedBookIds));
    } catch (error) {
        console.error('선택 도서 저장 실패:', error);
    }
}

function normalizeAuthor(author: string): string {
    if (!author) return '저자 미상';
    const formatted = author
        .split('^')
        .map((item) => item.trim())
        .filter(Boolean)
        .join(', ');
    return formatted || author.trim() || '저자 미상';
}

function toKoreanThemeLabel(theme: string): string {
    const key = String(theme || '').trim().toLowerCase();
    if (!key) return '미분류';

    const themeMap: Record<string, string> = {
        work: '업무/성장',
        healing: '힐링/위로',
        growth: '자기계발',
        goals: '목표/동기부여',
        relationship: '관계',
        love: '사랑',
        life: '삶',
        psychology: '심리',
        human: '인문',
        humanities: '인문',
        society: '사회',
        social: '사회',
        economy: '경제',
        business: '경영',
        science: '과학',
        history: '역사',
        philosophy: '철학',
        novel: '소설',
        essay: '에세이',
        poetry: '시',
        selfhelp: '자기계발',
        health: '건강',
        travel: '여행'
    };

    return themeMap[key] || theme || '미분류';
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

function buildLocalRatingMap(): Map<number, { average: number; count: number }> {
    const map = new Map<number, { sum: number; count: number }>();
    const raw = localStorage.getItem(LOCAL_REVIEW_STORAGE_KEY);
    if (!raw) return new Map();

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return new Map();

        parsed
            .map(parseLocalStoredReview)
            .filter((item): item is LocalStoredReview => item !== null)
            .forEach((review) => {
                const current = map.get(review.bookId) || { sum: 0, count: 0 };
                current.sum += review.rating;
                current.count += 1;
                map.set(review.bookId, current);
            });
    } catch (error) {
        console.warn('로컬 리뷰 파싱 실패:', error);
        return new Map();
    }

    const averaged = new Map<number, { average: number; count: number }>();
    map.forEach((value, key) => {
        averaged.set(key, {
            average: value.count > 0 ? value.sum / value.count : 0,
            count: value.count
        });
    });
    return averaged;
}

function resolveDisplayRating(bookId: number, localRatingMap: Map<number, { average: number; count: number }>): number {
    const local = localRatingMap.get(bookId);
    if (!local || local.count <= 0) return 0;
    return toSafeRating(local.average);
}

function buildUniqueSelectedBookIds(ids: number[]): number[] {
    return Array.from(new Set(ids)).filter((id) => Number.isInteger(id) && id > 0).slice(0, 3);
}

function upsertSelectedBook(book: Book): void {
    selectedBooksById[book.id] = book;
}

async function fetchBookById(bookId: number): Promise<Book | null> {
    try {
        const response = await fetch(`${COMPARE_API_BASE_URL}/books/${bookId}`);
        if (!response.ok) return null;

        const result = await response.json();
        const book = result?.data;
        if (!book) return null;

        return {
            id: book.id,
            title: book.title || `도서 #${book.id}`,
            author: book.author || '저자 미상',
            publisher: book.publisher || '출판사 정보 없음',
            isbn: book.isbn || '',
            cover_image: book.cover_image || '',
            description: book.description || '',
            price: typeof book.price === 'number' ? book.price : 0,
            rating: typeof book.rating === 'number' ? book.rating : 0,
            theme: book.theme || ''
        };
    } catch (error) {
        console.error(`도서(${bookId}) 정보 조회 실패:`, error);
        return null;
    }
}

async function hydrateSelectedBooks(ids: number[]): Promise<void> {
    const missingIds = ids.filter((id) => !selectedBooksById[id]);
    if (missingIds.length === 0) return;

    const books = await Promise.all(missingIds.map((id) => fetchBookById(id)));
    books.forEach((book) => {
        if (book) upsertSelectedBook(book);
    });
}

// URL 파라미터에서 도서 정보 추출
function getBookFromUrl(): Book | null {
    const urlParams = new URLSearchParams(window.location.search);
    const raw = urlParams.get('book');
    if (!raw) return null;

    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.id !== 'number') return null;

        return {
            id: parsed.id,
            title: parsed.title || `도서 #${parsed.id}`,
            author: parsed.author || '저자 미상',
            publisher: parsed.publisher || '출판사 정보 없음',
            isbn: parsed.isbn || '',
            cover_image: parsed.cover_image || '',
            description: parsed.description || '',
            price: typeof parsed.price === 'number' ? parsed.price : 0,
            rating: typeof parsed.rating === 'number' ? parsed.rating : 0,
            theme: parsed.theme || ''
        };
    } catch (error) {
        console.error('book 파라미터 파싱 실패:', error);
        return null;
    }
}

// URL 파라미터에서 도서 ID 추출
function getBookIdsFromUrl(): number[] {
    const urlParams = new URLSearchParams(window.location.search);
    const idsParam = urlParams.get('ids');
    
    if (!idsParam) {
        return [];
    }
    
    return idsParam.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id));
}

function renderEmptySlot(slotEl: HTMLElement, index: number): void {
    const slotContent = slotEl.querySelector('.slot-content');
    const removeBtn = slotEl.querySelector('.btn-remove-book') as HTMLButtonElement | null;

    slotEl.classList.add('empty');
    slotEl.classList.remove('filled');

    if (slotContent) {
        const ordinal = index === 1 ? '첫번째' : index === 2 ? '두번째' : '세번째';
        slotContent.innerHTML = `
            <i class="fa-solid fa-plus"></i>
            <p class="slot-title">${ordinal} 도서 선택하기</p>
            <p class="slot-desc">클릭 시 전체 도서 페이지로 이동</p>
        `;
    }

    if (removeBtn) {
        removeBtn.style.display = 'none';
    }
}

function renderFilledSlot(slotEl: HTMLElement, selectedBook: Book): void {
    const slotContent = slotEl.querySelector('.slot-content');
    const removeBtn = slotEl.querySelector('.btn-remove-book') as HTMLButtonElement | null;

    slotEl.classList.remove('empty');
    slotEl.classList.add('filled');

    if (slotContent) {
        slotContent.innerHTML = `
            <div class="selected-book-cover">
                <img src="${selectedBook.cover_image || FALLBACK_COVER_IMAGE}" alt="${selectedBook.title}">
            </div>
            <div class="selected-book-info">
                <p class="selected-book-title">${selectedBook.title}</p>
                <p class="selected-book-author">${normalizeAuthor(selectedBook.author)}</p>
            </div>
        `;
    }

    if (removeBtn) {
        removeBtn.style.display = 'flex';
    }
}

function goToAllBookPage(): void {
    persistSelectedBookIds();
    window.location.href = '/all-book.html';
}

function initSelectionSlots(): void {
    const slots = document.querySelectorAll('.selection-slot');
    slots.forEach((slot, index) => {
        slot.addEventListener('click', () => {
            goToAllBookPage();
        });

        const removeBtn = slot.querySelector('.btn-remove-book') as HTMLButtonElement | null;
        removeBtn?.addEventListener('click', (event: Event) => {
            event.stopPropagation();
            selectedBookIds.splice(index, 1);
            selectedBookIds = buildUniqueSelectedBookIds(selectedBookIds);
            persistSelectedBookIds();
            renderSlotState();
            updateCompareButtonState();
        });
    });
}

function renderSlotState(): void {
    for (let index = 1; index <= 3; index += 1) {
        const slotEl = document.getElementById(`slot${index}`);
        if (!slotEl) continue;

        const selectedId = selectedBookIds[index - 1];

        if (!selectedId) {
            renderEmptySlot(slotEl, index);
            continue;
        }

        const selectedBook = selectedBooksById[selectedId];
        if (selectedBook) {
            renderFilledSlot(slotEl, selectedBook);
        } else {
            renderEmptySlot(slotEl, index);
        }
    }
}

function updateCompareButtonState(): void {
    const compareBtn = document.getElementById('btnCompare') as HTMLButtonElement | null;
    const compareHint = document.querySelector('.compare-hint');
    if (!compareBtn) return;

    const enabled = selectedBookIds.length >= 2;
    compareBtn.disabled = !enabled;

    if (compareHint) {
        compareHint.textContent = enabled
            ? '비교하기 버튼을 눌러 도서를 비교하세요'
            : '최소 2권의 도서를 선택해주세요';
    }
}

async function requestBasicCompare(bookIds: number[]): Promise<{ books: Book[]; summary: CompareSummary }> {
    const response = await fetch(`${COMPARE_API_BASE_URL}/books/compare`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            book_ids: bookIds
        })
    });

    const data: CompareResponse = await response.json();

    if (!response.ok) {
        throw new Error('도서 비교에 실패했습니다.');
    }

    const books = data.data?.books || data.books;
    const summary = data.data?.comparison_summary || data.comparison_summary;
    if (!books || !summary) {
        throw new Error('응답 데이터가 올바르지 않습니다.');
    }

    return {
        books,
        summary,
    };
}

async function requestPersonalizedCompare(bookIds: number[]): Promise<PersonalizedRequestResult> {
    const token = getAccessToken();
    if (!token) {
        return {
            type: 'skip',
            reason: 'no_token',
            message: '로그인하면 AI 맞춤 도서 비교를 이용할 수 있습니다.'
        };
    }

    try {
        const response = await fetch(`${COMPARE_API_BASE_URL}/recommendations/compare/personalized`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                book_ids: bookIds
            })
        });

        if (response.status === 401) {
            return {
                type: 'skip',
                reason: 'unauthorized',
                message: '로그인이 만료되었습니다. 다시 로그인하면 AI 비교를 사용할 수 있습니다.'
            };
        }

        if (response.status === 404) {
            const errorPayload = await response.json().catch(() => null);
            const detail = typeof errorPayload?.detail === 'string' ? errorPayload.detail : '';
            if (detail.toLowerCase().includes('taste profile not found')) {
                return {
                    type: 'skip',
                    reason: 'profile_missing',
                    message: '독서 성향이 아직 없습니다. 성향 등록 후 AI 맞춤 비교를 사용할 수 있습니다.'
                };
            }
            return {
                type: 'skip',
                reason: 'server_error',
                message: detail || 'AI 맞춤 비교를 사용할 수 없습니다.'
            };
        }

        if (!response.ok) {
            const errorPayload = await response.json().catch(() => null);
            const detail = typeof errorPayload?.detail === 'string' ? errorPayload.detail : 'AI 맞춤 비교에 실패했습니다.';
            return {
                type: 'skip',
                reason: 'server_error',
                message: detail
            };
        }

        const payload = await response.json() as PersonalizedCompareResponse;
        if (!payload?.success || !Array.isArray(payload.books) || payload.books.length < 2) {
            return {
                type: 'skip',
                reason: 'server_error',
                message: 'AI 맞춤 비교 응답 형식이 올바르지 않습니다.'
            };
        }

        return {
            type: 'ok',
            data: payload,
        };
    } catch (error) {
        console.error('AI 맞춤 비교 호출 실패:', error);
        return {
            type: 'skip',
            reason: 'server_error',
            message: 'AI 맞춤 비교 호출 중 오류가 발생했습니다.'
        };
    }
}

function mapPersonalizedBooksToDetails(fitBooks: PersonalizedBookFit[]): Book[] {
    return fitBooks.map((fit) => {
        const detailed = selectedBooksById[fit.id];
        if (detailed) {
            return detailed;
        }
        return {
            id: fit.id,
            title: fit.title || `도서 #${fit.id}`,
            author: fit.author || '저자 미상',
            publisher: '출판사 정보 없음',
            isbn: '',
            cover_image: '',
            description: '',
            price: 0,
            rating: 0,
            theme: '',
        };
    });
}

function buildSummaryFromBooks(
    books: Book[],
    localRatingMap: Map<number, { average: number; count: number }>
): CompareSummary {
    const validPrices = books.map((book) => Number(book.price)).filter((price) => Number.isFinite(price) && price > 0);
    const displayRatings = books.map((book) => resolveDisplayRating(book.id, localRatingMap));
    const validRatings = displayRatings.filter((rating) => Number.isFinite(rating) && rating > 0);

    return {
        lowest_price: validPrices.length ? Math.min(...validPrices) : null,
        highest_price: validPrices.length ? Math.max(...validPrices) : null,
        average_price: validPrices.length ? Math.round(validPrices.reduce((acc, price) => acc + price, 0) / validPrices.length) : null,
        lowest_rating: validRatings.length ? Math.min(...validRatings) : null,
        highest_rating: validRatings.length ? Math.max(...validRatings) : null,
        average_rating: validRatings.length ? Number((validRatings.reduce((acc, rating) => acc + rating, 0) / validRatings.length).toFixed(2)) : null,
    };
}

function applyCompareHint(message: string): void {
    const compareHint = document.querySelector('.compare-hint');
    if (compareHint) {
        compareHint.textContent = message;
    }
}

function buildPersonalizedMeta(payload: PersonalizedCompareResponse): PersonalizedMeta {
    return {
        recommendedBookId: payload.recommended_book_id,
        recommendedReason: payload.recommended_reason || '',
        aiSummary: payload.ai_summary || '',
        aiProvider: payload.ai_provider,
        aiModel: payload.ai_model,
        fitMap: new Map(payload.books.map((item) => [item.id, item]))
    };
}

// 도서 비교 API 호출
async function compareBooks(bookIds: number[]): Promise<void> {
    const loadingState = document.getElementById('loadingState');
    const errorState = document.getElementById('errorState');
    const compareContainer = document.getElementById('compareContainer');
    
    if (!loadingState || !errorState || !compareContainer) return;
    
    // 검증
    if (bookIds.length < 2) {
        showError('최소 2권 이상의 도서가 필요합니다.');
        return;
    }
    
    if (bookIds.length > 3) {
        showError('최대 3권까지 비교할 수 있습니다.');
        return;
    }
    
    try {
        loadingState.style.display = 'block';
        errorState.style.display = 'none';
        compareContainer.style.display = 'none';
        loadingState.scrollIntoView({ behavior: 'smooth', block: 'start' });

        await hydrateSelectedBooks(bookIds);
        let usedPersonalized = false;
        let personalizedMeta: PersonalizedMeta | undefined;
        let compareBooksData: Book[];
        let compareSummary: CompareSummary;

        const personalizedResult = await requestPersonalizedCompare(bookIds);
        if (personalizedResult.type === 'ok') {
            compareBooksData = mapPersonalizedBooksToDetails(personalizedResult.data.books);
            const localRatingMap = buildLocalRatingMap();
            compareSummary = buildSummaryFromBooks(compareBooksData, localRatingMap);
            personalizedMeta = buildPersonalizedMeta(personalizedResult.data);
            usedPersonalized = true;
            applyCompareHint('AI 맞춤 비교 결과입니다.');
        } else {
            if (personalizedResult.reason === 'no_token' || personalizedResult.reason === 'unauthorized') {
                applyCompareHint(`${personalizedResult.message} (기본 비교 결과 표시 중)`);
            } else if (personalizedResult.reason === 'profile_missing') {
                applyCompareHint(`${personalizedResult.message} (기본 비교 결과 표시 중)`);
            } else {
                applyCompareHint('AI 비교를 불러오지 못해 기본 비교 결과를 표시합니다.');
            }

            const basicResult = await requestBasicCompare(bookIds);
            compareBooksData = basicResult.books;
            compareSummary = basicResult.summary;
        }

        loadingState.style.display = 'none';
        compareContainer.style.display = 'block';

        renderComparison(compareBooksData, compareSummary, personalizedMeta);
        console.log(`비교 렌더링 완료 (${usedPersonalized ? 'AI 맞춤' : '기본 비교'})`);
    } catch (error) {
        console.error('도서 비교 에러:', error);
        showError('도서 정보를 불러오는데 실패했습니다.');
    }
}

// 에러 표시
function showError(message: string): void {
    const loadingState = document.getElementById('loadingState');
    const errorState = document.getElementById('errorState');
    
    if (loadingState) loadingState.style.display = 'none';
    if (errorState) {
        errorState.style.display = 'block';
        const errorMessage = errorState.querySelector('p');
        if (errorMessage) {
            errorMessage.textContent = message;
        }
    }
}

// 비교 결과 렌더링
function renderComparison(
    books: Book[],
    summary: CompareSummary,
    personalizedMeta?: PersonalizedMeta
): void {
    const localRatingMap = buildLocalRatingMap();
    renderSummary(books, summary, localRatingMap, personalizedMeta);
    renderTable(books, summary, localRatingMap, personalizedMeta);
}

function buildAiFactorSummary(books: Book[], personalizedMeta: PersonalizedMeta): string {
    const factors: Array<{ key: string; label: string; lowerIsBetter?: boolean }> = [
        { key: 'theme', label: '테마' },
        { key: 'category', label: '카테고리' },
        { key: 'keyword', label: '키워드' },
        { key: 'page_length', label: '분량' },
        { key: 'quality', label: '품질' },
        { key: 'avoid_penalty', label: '회피요소', lowerIsBetter: true },
    ];

    const winnerBookId = personalizedMeta.recommendedBookId;
    const winnerBook = books.find((book) => book.id === winnerBookId) || books[0];
    const winnerFit = personalizedMeta.fitMap.get(winnerBookId)
        || (winnerBook ? personalizedMeta.fitMap.get(winnerBook.id) : undefined);

    const getFactorValue = (fit: PersonalizedBookFit | undefined, key: string): number => {
        const raw = Number(fit?.facet_scores?.[key] ?? 0);
        return Number.isFinite(raw) ? raw : 0;
    };

    const otherFits = books
        .filter((book) => book.id !== (winnerBook?.id || winnerBookId))
        .map((book) => personalizedMeta.fitMap.get(book.id))
        .filter((fit): fit is PersonalizedBookFit => Boolean(fit));

    let superiorLabels = factors.filter((factor) => {
        if (!winnerFit) return false;
        if (otherFits.length === 0) return true;

        const winnerValue = getFactorValue(winnerFit, factor.key);
        const others = otherFits.map((fit) => getFactorValue(fit, factor.key));
        if (others.length === 0) return true;

        if (factor.lowerIsBetter) return winnerValue <= Math.min(...others) + 1e-6;
        return winnerValue >= Math.max(...others) - 1e-6;
    }).map((factor) => factor.label);

    if (superiorLabels.length === 0 && winnerFit) {
        superiorLabels = factors
            .map((factor) => {
                const winnerValue = getFactorValue(winnerFit, factor.key);
                const others = otherFits.map((fit) => getFactorValue(fit, factor.key));
                const avgOthers = others.length > 0
                    ? others.reduce((acc, value) => acc + value, 0) / others.length
                    : winnerValue;
                const margin = factor.lowerIsBetter ? (avgOthers - winnerValue) : (winnerValue - avgOthers);
                return { label: factor.label, margin };
            })
            .sort((a, b) => b.margin - a.margin)
            .slice(0, 3)
            .map((item) => item.label);
    }

    const tooltipText = superiorLabels.length > 0
        ? superiorLabels.join(' · ')
        : factors.map((factor) => factor.label).join(' · ');

    return `
        <div class="ai-factor-compact">
            <p class="ai-factor-compact-line">
                <span class="compare-group-hint" data-tooltip="${escapeHtml(tooltipText)}">여러 비교군</span>에서
                "${escapeHtml(winnerBook?.title || '-')}" 도서가 우위를 보였습니다.
            </p>
        </div>
    `;
}

// 비교 요약 렌더링
function renderSummary(
    books: Book[],
    summary: CompareSummary,
    localRatingMap: Map<number, { average: number; count: number }>,
    personalizedMeta?: PersonalizedMeta
): void {
    const summaryContainer = document.getElementById('compareSummary');
    if (!summaryContainer) return;
    const ratings = books.map((book) => resolveDisplayRating(book.id, localRatingMap));
    const averageRating = ratings.length > 0
        ? ratings.reduce((acc, rating) => acc + rating, 0) / ratings.length
        : 0;

    const aiBlock = personalizedMeta
        ? `
        <div class="ai-summary-box">
            <div class="ai-summary-title">AI 맞춤 비교 요약</div>
            <div class="ai-summary-meta">
                <span class="ai-summary-recommend">적합 도서: <strong>${escapeHtml(books.find((book) => book.id === personalizedMeta.recommendedBookId)?.title || `도서 #${personalizedMeta.recommendedBookId}`)}</strong></span>
            </div>
            <div class="ai-summary-text">${escapeHtml(personalizedMeta.aiSummary || personalizedMeta.recommendedReason || '사용자 독서 성향을 기반으로 우선순위를 정했습니다.')}</div>
            ${buildAiFactorSummary(books, personalizedMeta)}
        </div>
        `
        : '';

    const baseSummaryBlock = personalizedMeta
        ? ''
        : `
        <div class="summary-item">
            <span class="summary-label">최저가:</span>
            <span class="summary-value">${summary.lowest_price ? summary.lowest_price.toLocaleString() + '원' : '정보 없음'}</span>
        </div>
        <div class="summary-item">
            <span class="summary-label">최고가:</span>
            <span class="summary-value">${summary.highest_price ? summary.highest_price.toLocaleString() + '원' : '정보 없음'}</span>
        </div>
        <div class="summary-item">
            <span class="summary-label">평균 가격:</span>
            <span class="summary-value">${summary.average_price ? Math.round(summary.average_price).toLocaleString() + '원' : '정보 없음'}</span>
        </div>
        <div class="summary-item">
            <span class="summary-label">평균 평점:</span>
            <span class="summary-value">${toSafeRating(averageRating).toFixed(1)}</span>
        </div>
        `;

    const html = `
        <h3>비교 요약</h3>
        ${aiBlock}
        ${baseSummaryBlock}
    `;
    
    summaryContainer.innerHTML = html;
}

// 별점 생성
function getStarRating(rating: number): string {
    const safeRating = toSafeRating(rating);
    const fullStars = Math.floor(safeRating);
    const emptyStars = 5 - fullStars;
    return '★'.repeat(fullStars) + '☆'.repeat(emptyStars);
}

function renderMultilineComment(value: string): string {
    return escapeHtml(value || '').replace(/\n/g, '<br>');
}

// 비교 테이블 렌더링 (카드형)
function renderTable(
    books: Book[],
    summary: CompareSummary,
    localRatingMap: Map<number, { average: number; count: number }>,
    personalizedMeta?: PersonalizedMeta
): void {
    const tableContainer = document.getElementById('compareTable');
    if (!tableContainer) return;
    const ratingByBookId = new Map<number, number>();
    books.forEach((book) => {
        ratingByBookId.set(book.id, resolveDisplayRating(book.id, localRatingMap));
    });
    const highestDisplayRating = books.length > 0
        ? Math.max(...books.map((book) => ratingByBookId.get(book.id) || 0))
        : 0;
    
    const cardsHtml = books.map(book => {
        const isLowestPrice = book.price === summary.lowest_price;
        const safeBookRating = ratingByBookId.get(book.id) || 0;
        const isHighestRating = highestDisplayRating > 0 && safeBookRating === highestDisplayRating;
        const fit = personalizedMeta?.fitMap.get(book.id);
        const isRecommended = personalizedMeta?.recommendedBookId === book.id;
        
        let cardClass = 'book-compare-card';
        if (isRecommended) cardClass += ' recommended-card';
        else if (!personalizedMeta && isLowestPrice) cardClass += ' best-price';
        if (isHighestRating) cardClass += ' best-rating';
        
        const badges = [];
        if (isRecommended) {
            badges.push('<span class="badge badge-price">적합</span>');
        } else if (isLowestPrice) {
            badges.push('<span class="badge badge-price">최저가</span>');
        }
        if (isHighestRating) badges.push('<span class="badge badge-rating">최고평점</span>');
        
        return `
            <div class="${cardClass}" data-book-id="${book.id}" role="link" tabindex="0" aria-label="${escapeHtml(book.title)} 상세 페이지로 이동">
                <div class="card-badges">
                    ${badges.join('')}
                </div>
                
                <div class="card-cover">
                    <img src="${book.cover_image}" alt="${book.title}"
                         onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'200\\' height=\\'280\\'%3E%3Crect fill=\\'%23ddd\\' width=\\'200\\' height=\\'280\\'/%3E%3Ctext x=\\'50%25\\' y=\\'50%25\\' text-anchor=\\'middle\\' dy=\\'.3em\\' fill=\\'%23999\\'%3E이미지 없음%3C/text%3E%3C/svg%3E'">
                </div>
                
                <div class="card-info">
                    <h3 class="card-title">${escapeHtml(book.title)}</h3>
                    
                    <div class="info-row">
                        <span class="info-label">저자</span>
                        <span class="info-value">${escapeHtml(book.author)}</span>
                    </div>
                    
                    <div class="info-row">
                        <span class="info-label">출판사</span>
                        <span class="info-value">${escapeHtml(book.publisher)}</span>
                    </div>
                    
                    <div class="info-row">
                        <span class="info-label">ISBN</span>
                        <span class="info-value">${escapeHtml(book.isbn || '정보 없음')}</span>
                    </div>
                    
                    <div class="info-row">
                        <span class="info-label">평점</span>
                        <span class="info-value">
                            <div class="rating-display">
                                <span class="stars">${getStarRating(safeBookRating)}</span>
                                <span class="rating-number">${safeBookRating.toFixed(1)}</span>
                            </div>
                        </span>
                    </div>
                    
                    <div class="info-row">
                        <span class="info-label">테마</span>
                        <span class="info-value">${escapeHtml(toKoreanThemeLabel(book.theme || ''))}</span>
                    </div>

                    ${fit ? `
                    <div class="info-row ai-fit-row">
                        <span class="info-label">적합도</span>
                        <span class="info-value ${isRecommended ? 'recommended-fit-score' : ''}">${Number.isFinite(fit.blended_fit_score as number) ? Number(fit.blended_fit_score).toFixed(1) : fit.fit_score.toFixed(1)} / 100</span>
                    </div>
                    <div class="ai-fit-box">
                        <div class="ai-fit-line">
                            <span class="ai-fit-tag positive">강점</span>
                            <span class="ai-fit-text">${escapeHtml((Array.isArray(fit.ai_pros) && fit.ai_pros.length > 0 ? fit.ai_pros[0] : fit.fit_reason) || '성향과 맞는 요소가 있습니다.')}</span>
                        </div>
                        ${Array.isArray(fit.ai_cons) && fit.ai_cons.length > 0 ? `
                        <div class="ai-fit-line">
                            <span class="ai-fit-tag caution">주의</span>
                            <span class="ai-fit-text">${escapeHtml(fit.ai_cons[0])}</span>
                        </div>` : ''}
                    </div>
                    ` : ''}
                    
                    ${fit?.ai_comment ? `
                    <div class="card-description ai-comment-box">
                        ${renderMultilineComment(fit.ai_comment)}
                    </div>
                    ` : ''}
                </div>
                
                <div class="card-price">
                    <div class="price-label">가격</div>
                    <div class="price-value ${!personalizedMeta && isLowestPrice ? 'lowest' : ''}">
                        ${book.price.toLocaleString()}원
                    </div>
                </div>
            </div>
        `;
    }).join('');
    
    tableContainer.innerHTML = cardsHtml;

    tableContainer.querySelectorAll('.book-compare-card').forEach((card) => {
        const cardEl = card as HTMLElement;
        const bookId = Number(cardEl.dataset.bookId || '0');
        if (!bookId) return;

        const moveToDetail = (): void => {
            window.location.href = `/book-detail.html?id=${bookId}`;
        };

        cardEl.addEventListener('click', (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && target.closest('a, button')) return;
            moveToDetail();
        });

        cardEl.addEventListener('keydown', (event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                moveToDetail();
            }
        });
    });
}

// 검색 기능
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
        if (e.key === 'Enter') handleSearch();
    });

    console.log('✅ 검색 기능 초기화 완료');
}

function initCompareButton(): void {
    const compareBtn = document.getElementById('btnCompare');
    if (!compareBtn) return;

    compareBtn.addEventListener('click', () => {
        if (selectedBookIds.length < 2) return;
        compareBooks(selectedBookIds);
    });
}

// 초기화
async function initCompare(): Promise<void> {
    console.log('🎬 ChaekMate Compare 초기화 시작...');

    initSearch();

    const guestLocked = applyLoginBlurGuard({
        targets: ['#bookSelectionArea', '.compare-action', '#compareContainer', '#loadingState', '#errorState'],
        overlayContainer: '.main',
        message: '도서 비교 기능은 로그인 후 이용할 수 있습니다.',
        title: '도서 비교 잠금',
    });
    if (guestLocked) return;

    initSelectionSlots();
    initCompareButton();
    
    const preselectedBook = getBookFromUrl();
    if (preselectedBook) upsertSelectedBook(preselectedBook);

    const idsFromUrl = getBookIdsFromUrl();
    if (idsFromUrl.length > 0) {
        selectedBookIds = buildUniqueSelectedBookIds(idsFromUrl);
    } else if (preselectedBook) {
        selectedBookIds = [preselectedBook.id];
    } else {
        selectedBookIds = [];
    }

    persistSelectedBookIds();
    await hydrateSelectedBooks(selectedBookIds);

    renderSlotState();
    updateCompareButtonState();
    
    console.log('✨ ChaekMate Compare 초기화 완료!');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCompare);
} else {
    initCompare();
}
