export {};

console.log('📊 ChaekMate Compare 로드 완료!');

const COMPARE_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const SELECTED_BOOKS_STORAGE_KEY = 'allBookSelectedIds';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
const FALLBACK_COVER_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='280'%3E%3Crect fill='%23ddd' width='200' height='280'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%23999' font-size='14'%3E이미지 없음%3C/text%3E%3C/svg%3E";
let selectedBookIds: number[] = [];
const selectedBooksById: Record<number, Book> = {};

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

function persistSelectedBookIds(): void {
    try {
        sessionStorage.setItem(SELECTED_BOOKS_STORAGE_KEY, JSON.stringify(selectedBookIds));
    } catch (error) {
        console.error('선택 도서 저장 실패:', error);
    }
}

function normalizeAuthor(author: string): string {
    if (!author) return '저자 미상';
    const authors = author.split('^').filter(Boolean);
    if (authors.length >= 2) return `${authors[0]} 외`;
    return authors[0] || author;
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
        
        console.log('API 응답:', data); // 디버깅용
        
        if (!response.ok) {
            throw new Error('도서 비교에 실패했습니다.');
        }
        
        // 응답 구조 확인
        const books = data.data?.books || data.books;
        const summary = data.data?.comparison_summary || data.comparison_summary;
        
        if (!books || !summary) {
            throw new Error('응답 데이터가 올바르지 않습니다.');
        }
        
        loadingState.style.display = 'none';
        compareContainer.style.display = 'block';
        
        renderComparison(books, summary);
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
function renderComparison(books: Book[], summary: CompareResponse['data']['comparison_summary']): void {
    const localRatingMap = buildLocalRatingMap();
    renderSummary(books, summary, localRatingMap);
    renderTable(books, summary, localRatingMap);
}

// 비교 요약 렌더링
function renderSummary(
    books: Book[],
    summary: CompareResponse['data']['comparison_summary'],
    localRatingMap: Map<number, { average: number; count: number }>
): void {
    const summaryContainer = document.getElementById('compareSummary');
    if (!summaryContainer) return;
    const ratings = books.map((book) => resolveDisplayRating(book.id, localRatingMap));
    const averageRating = ratings.length > 0
        ? ratings.reduce((acc, rating) => acc + rating, 0) / ratings.length
        : 0;
    
    const html = `
        <h3>비교 요약</h3>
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
    
    summaryContainer.innerHTML = html;
}

// 별점 생성
function getStarRating(rating: number): string {
    const safeRating = toSafeRating(rating);
    const fullStars = Math.floor(safeRating);
    const emptyStars = 5 - fullStars;
    return '★'.repeat(fullStars) + '☆'.repeat(emptyStars);
}

// 비교 테이블 렌더링 (카드형)
function renderTable(
    books: Book[],
    summary: any,
    localRatingMap: Map<number, { average: number; count: number }>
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
        
        let cardClass = 'book-compare-card';
        if (isLowestPrice) cardClass += ' best-price';
        if (isHighestRating) cardClass += ' best-rating';
        
        const badges = [];
        if (isLowestPrice) badges.push('<span class="badge badge-price">최저가</span>');
        if (isHighestRating) badges.push('<span class="badge badge-rating">최고평점</span>');
        
        return `
            <div class="${cardClass}">
                <div class="card-badges">
                    ${badges.join('')}
                </div>
                
                <div class="card-cover">
                    <img src="${book.cover_image}" alt="${book.title}"
                         onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'200\\' height=\\'280\\'%3E%3Crect fill=\\'%23ddd\\' width=\\'200\\' height=\\'280\\'/%3E%3Ctext x=\\'50%25\\' y=\\'50%25\\' text-anchor=\\'middle\\' dy=\\'.3em\\' fill=\\'%23999\\'%3E이미지 없음%3C/text%3E%3C/svg%3E'">
                </div>
                
                <div class="card-info">
                    <h3 class="card-title">${book.title}</h3>
                    
                    <div class="info-row">
                        <span class="info-label">저자</span>
                        <span class="info-value">${book.author}</span>
                    </div>
                    
                    <div class="info-row">
                        <span class="info-label">출판사</span>
                        <span class="info-value">${book.publisher}</span>
                    </div>
                    
                    <div class="info-row">
                        <span class="info-label">ISBN</span>
                        <span class="info-value">${book.isbn || '정보 없음'}</span>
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
                        <span class="info-value">${book.theme || '미분류'}</span>
                    </div>
                    
                    ${book.description ? `
                    <div class="card-description">
                        ${book.description.length > 150 ? book.description.substring(0, 150) + '...' : book.description}
                    </div>
                    ` : ''}
                </div>
                
                <div class="card-price">
                    <div class="price-label">가격</div>
                    <div class="price-value ${isLowestPrice ? 'lowest' : ''}">
                        ${book.price.toLocaleString()}원
                    </div>
                </div>
            </div>
        `;
    }).join('');
    
    tableContainer.innerHTML = cardsHtml;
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
