export { };
console.log('📚 ChaekMate New Books 로드 완료!');

const API_BASE_URL = 'http://localhost:8000/api/v1';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';

interface Book {
    id: number;
    title: string;
    author: string;
    publisher: string;
    price: number;
    cover_image: string;
    rating: number;
    category: string;
    published_date?: string;
    page_count?: number;
    theme?: string;
}

interface LocalStoredReview {
    bookId: number;
    rating: number;
}

interface NewBooksResponse {
    success: boolean;
    data: Book[];
    pagination?: {
        total: number;
        page: number;
        limit: number;
        total_pages: number;
    };
}

// 현재 필터 상태
let currentFilters = {
    period: null as string | null,  // ✨ null로 시작 (전체 도서)
    category: 'all',
    sort: 'recent',
    page: 1
};

const ITEMS_PER_PAGE = 9;
const PAGE_GROUP_SIZE = 5;

// API 호출: 신간 도서 조회
async function loadNewBooks(): Promise<void> {
    console.log(`신간 도서 로드: 페이지 ${currentFilters.page}`);

    showLoading();

    try {
        const params = new URLSearchParams({
            sort: currentFilters.sort,
            page: currentFilters.page.toString(),
            limit: ITEMS_PER_PAGE.toString()
        });

        // ✨ period가 있을 때만 추가
        if (currentFilters.period) {
            params.append('period', currentFilters.period);
        }

        // category가 'all'이 아닐 때만 추가
        if (currentFilters.category !== 'all') {
            params.append('category', currentFilters.category);
        }

        console.log('현재 필터:', currentFilters);
        console.log('API 호출:', `${API_BASE_URL}/books/new-books?${params}`);

        const response = await fetch(`${API_BASE_URL}/books/new-books?${params}`);
        const data: NewBooksResponse = await response.json();

        console.log('API 응답:', data);
        console.log('받은 도서 개수:', data.data?.length);

        hideLoading();

        if (data.success && data.data.length > 0) {
            renderBooks(data.data);
            if (data.pagination) {
                renderPagination(data.pagination.total, data.pagination.total_pages);
            }
        } else {
            showEmptyState();
        }
    } catch (error) {
        console.error('신간 도서 로드 에러:', error);
        hideLoading();
        showEmptyState();
    }
}

// 도서 렌더링
function renderBooks(books: Book[]): void {
    const booksGrid = document.getElementById('booksGrid');
    if (!booksGrid) return;
    const localRatingMap = buildLocalRatingMap();

    const html = books.map((book) => {
        const displayRating = resolveDisplayRating(book.id, localRatingMap);

        return `
            <div class="book-card" data-book-id="${book.id}">
                <div class="book-badge new">NEW</div>
                <div class="book-cover">
                    <img src="${book.cover_image}" 
                        alt="${book.title}"
                        onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'200\\' height=\\'280\\'%3E%3Crect fill=\\'%23ddd\\' width=\\'200\\' height=\\'280\\'/%3E%3Ctext x=\\'50%25\\' y=\\'50%25\\' text-anchor=\\'middle\\' dy=\\'.3em\\' fill=\\'%23999\\' font-size=\\'16\\'%3E이미지 없음%3C/text%3E%3C/svg%3E'">
                </div>
                <div class="book-info">
                    <p class="book-category">${getThemeLabel(book.theme || book.category || '도서')}</p>
                    <h3 class="book-title">${book.title}</h3>
                    <p class="book-author">${book.author}</p>
                    <p class="book-publisher">${book.publisher}</p>
                    <div class="book-rating">
                        <span class="stars">${getStarRating(displayRating)}</span>
                        <span class="rating-score">${displayRating.toFixed(1)}</span>
                    </div>
                    <p class="book-price">
                        <span class="price">${book.price.toLocaleString()}원</span>
                    </p>
                </div>
            </div>
        `;
    }).join('');

    booksGrid.innerHTML = html;

    // 책 클릭 이벤트 다시 등록
    initBookClick();

    console.log('✅ 신간 도서 렌더링 완료:', books.length);
}

// 테마 한글 라벨
function getThemeLabel(theme: string): string {
    const labels: { [key: string]: string } = {
        'work': '업무/성장',
        'healing': '힐링/위로',
        'growth': '자기계발',
        'goals': '목표달성',
        'novel': '소설',
        'essay': '에세이',
        'self-improvement': '자기계발',
        'economics': '경제경영',
        'humanities': '인문',
        'science': '과학',
        'children': '아동',
        'comic': '만화'
    };
    return labels[theme] || theme;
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

// 별점 생성
function getStarRating(rating: number): string {
    const safeRating = toSafeRating(rating);
    const fullStars = Math.floor(safeRating);
    const emptyStars = 5 - fullStars;
    return '★'.repeat(fullStars) + '☆'.repeat(emptyStars);
}

// 페이지네이션 렌더링
function renderPagination(total: number, totalPages: number): void {
    const pagination = document.querySelector('.pagination');
    if (!pagination) return;

    if (totalPages === 0) {
        pagination.innerHTML = '';
        return;
    }

    const startPage = Math.floor((currentFilters.page - 1) / PAGE_GROUP_SIZE) * PAGE_GROUP_SIZE + 1;
    const endPage = Math.min(totalPages, startPage + PAGE_GROUP_SIZE - 1);
    let html = `<button class="page-btn prev" ${startPage === 1 ? 'disabled' : ''}>이전</button>`;

    for (let i = startPage; i <= endPage; i++) {
        html += `<button class="page-btn ${i === currentFilters.page ? 'active' : ''}" data-page="${i}">${i}</button>`;
    }

    html += `<button class="page-btn next" ${endPage >= totalPages ? 'disabled' : ''}>다음</button>`;

    pagination.innerHTML = html;

    // 페이지네이션 이벤트 다시 등록
    initPagination(totalPages);

    console.log('✅ 페이지네이션 렌더링 완료');
}

// 로딩 표시
function showLoading(): void {
    const booksGrid = document.getElementById('booksGrid');
    if (booksGrid) {
        booksGrid.innerHTML = '<p style="text-align: center; padding: 100px 0; font-size: 18px; color: #666;">로딩 중...</p>';
    }
}

// 로딩 숨기기
function hideLoading(): void {
    // renderBooks에서 처리됨
}

// 빈 상태 표시
function showEmptyState(): void {
    const booksGrid = document.getElementById('booksGrid');
    if (booksGrid) {
        booksGrid.innerHTML = '<p style="text-align: center; padding: 100px 0; font-size: 18px; color: #666;">해당 조건의 도서가 없습니다.</p>';
    }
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

// ✨ 필터 기능 - 토글 방식
function initFilters(): void {
    // 기간 필터 - 토글 방식
    const filterBtns = document.querySelectorAll('.filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const period = btn.getAttribute('data-period');
            
            // ✨ 이미 active인 버튼을 다시 클릭하면 해제 (전체로 복귀)
            if (btn.classList.contains('active')) {
                btn.classList.remove('active');
                currentFilters.period = null;
                currentFilters.page = 1;
                loadNewBooks();
                console.log('📅 기간 필터 해제 - 전체 도서 표시');
            } else {
                // 다른 버튼 클릭 시
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                if (period) {
                    currentFilters.period = period;
                    currentFilters.page = 1;
                    loadNewBooks();
                    console.log(`📅 기간 필터 적용: ${period}`);
                }
            }
        });
    });

    // 카테고리 선택
    const categorySelect = document.getElementById('categorySelect') as HTMLSelectElement;
    categorySelect?.addEventListener('change', () => {
        currentFilters.category = categorySelect.value;
        currentFilters.page = 1;
        loadNewBooks();
        console.log(`🔍 카테고리 필터: ${categorySelect.value}`);
    });

    // 정렬 선택
    const sortSelect = document.getElementById('sortSelect') as HTMLSelectElement;
    sortSelect?.addEventListener('change', () => {
        currentFilters.sort = sortSelect.value;
        currentFilters.page = 1;
        loadNewBooks();
        console.log(`🔄 정렬 변경: ${sortSelect.value}`);
    });

    console.log('✅ 필터 기능 초기화 완료');
}

// 책 클릭 이벤트
function initBookClick(): void {
    const bookCards = document.querySelectorAll('.book-card');

    bookCards.forEach(card => {
        card.addEventListener('click', () => {
            const bookId = card.getAttribute('data-book-id');
            if (bookId) {
                window.location.href = `/book-detail.html?id=${bookId}`;
            }
        });
    });

    console.log('✅ 책 클릭 이벤트 초기화 완료');
}

// 페이지네이션
function initPagination(totalPages: number): void {
    const pageBtns = document.querySelectorAll('.page-btn');

    pageBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.hasAttribute('disabled')) return;

            const currentGroupStart = Math.floor((currentFilters.page - 1) / PAGE_GROUP_SIZE) * PAGE_GROUP_SIZE + 1;

            if (btn.classList.contains('prev')) {
                currentFilters.page = Math.max(1, currentGroupStart - PAGE_GROUP_SIZE);
                loadNewBooks();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else if (btn.classList.contains('next')) {
                const nextGroupStart = currentGroupStart + PAGE_GROUP_SIZE;
                if (nextGroupStart <= totalPages) {
                    currentFilters.page = nextGroupStart;
                    loadNewBooks();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            } else {
                const pageNum = btn.getAttribute('data-page');
                if (pageNum) {
                    currentFilters.page = parseInt(pageNum);
                    loadNewBooks();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            }
        });
    });

    console.log('✅ 페이지네이션 초기화 완료');
}

// 메인 초기화
function initNewBooks(): void {
    console.log('🎬 ChaekMate New Books 초기화 시작...');

    initSearch();
    initFilters();
    loadNewBooks();  // ✨ 초기 로드 시 period=null (전체 도서)

    console.log('✨ ChaekMate New Books 초기화 완료!');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNewBooks);
} else {
    initNewBooks();
}
