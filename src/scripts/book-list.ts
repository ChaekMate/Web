export {};

const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
const ITEMS_PER_PAGE = 9;
const PAGE_GROUP_SIZE = 5;

interface Book {
    id: number;
    title: string;
    author: string;
    publisher: string;
    price: number;
    cover_image: string;
    rating: number;
    category?: string;
    theme?: string;
}

interface LocalStoredReview {
    bookId: number;
    rating: number;
}

interface BooksResponse {
    success: boolean;
    data: Book[];
    pagination?: {
        total: number;
        page: number;
        limit: number;
        total_pages: number;
    };
}

interface CategoryInfo {
    name: string;
    description: string;
}

const categoryInfoMap: Record<string, CategoryInfo> = {
    all: {
        name: '전체 도서',
        description: '카테고리와 상관없이 전체 도서를 보여드립니다'
    },
    novel: {
        name: '소설/시/희곡',
        description: '서사와 감성이 담긴 문학 도서를 모아봤습니다'
    },
    humanities: {
        name: '인문/사회/역사',
        description: '인간과 사회를 이해하는 깊이 있는 도서 모음'
    },
    economics: {
        name: '경제/경영',
        description: '비즈니스와 경제 흐름을 읽는 핵심 도서를 모았습니다'
    },
    'self-improvement': {
        name: '자기계발',
        description: '습관, 목표, 동기부여 중심의 성장 도서 모음'
    },
    science: {
        name: '과학/기술',
        description: '최신 과학 지식과 기술 트렌드를 다루는 도서'
    },
    art: {
        name: '예술/디자인',
        description: '창의성과 영감을 채워주는 예술·디자인 도서'
    },
    essay: {
        name: '에세이',
        description: '생각과 감정을 담은 에세이 도서 컬렉션'
    },
    children: {
        name: '아동',
        description: '어린이 눈높이에 맞춘 지식과 이야기 도서'
    }
};

const themeLabelMap: Record<string, string> = {
    work: '업무/성장',
    healing: '힐링/위로',
    growth: '자기계발',
    goals: '목표달성',
    novel: '소설',
    essay: '에세이',
    'self-improvement': '자기계발',
    economics: '경제경영',
    humanities: '인문',
    science: '과학',
    children: '아동',
    comic: '만화',
    art: '예술/디자인',
    history: '역사',
    philosophy: '철학',
    technology: '기술',
};

const state = {
    category: 'all',
    sort: 'recent',
    page: 1,
    keyword: ''
};

function getInitialCategory(): string {
    const params = new URLSearchParams(window.location.search);
    const rawCategory = params.get('id') || params.get('category') || 'all';
    return categoryInfoMap[rawCategory] ? rawCategory : 'all';
}

function getInitialKeyword(): string {
    const params = new URLSearchParams(window.location.search);
    return (params.get('q') || '').trim();
}

function syncFiltersToUrl(): void {
    const url = new URL(window.location.href);
    url.searchParams.set('id', state.category);
    if (state.keyword) {
        url.searchParams.set('q', state.keyword);
    } else {
        url.searchParams.delete('q');
    }
    url.searchParams.delete('category');
    window.history.replaceState({}, '', url.toString());
}

function updateCategoryHeader(category: string): void {
    const categoryInfo = categoryInfoMap[category] || categoryInfoMap.all;
    const titleEl = document.getElementById('categoryTitle');
    const descEl = document.getElementById('categoryDescription');

    if (titleEl) {
        titleEl.textContent = categoryInfo.name;
    }
    if (descEl) {
        descEl.textContent = categoryInfo.description;
    }

    document.title = `${categoryInfo.name} - ChaekMate`;
}

function getThemeLabel(theme: string): string {
    const normalized = String(theme || '').trim().toLowerCase();
    return themeLabelMap[normalized] || '도서';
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

function getStarRating(rating: number): string {
    const safeRating = toSafeRating(rating);
    const fullStars = Math.floor(safeRating);
    const emptyStars = Math.max(0, 5 - fullStars);
    return '★'.repeat(fullStars) + '☆'.repeat(emptyStars);
}

function renderBooks(books: Book[]): void {
    const booksGrid = document.getElementById('booksGrid');
    if (!booksGrid) {
        return;
    }
    const localRatingMap = buildLocalRatingMap();

    booksGrid.innerHTML = books.map((book) => {
        const displayRating = resolveDisplayRating(book.id, localRatingMap);

        return `
            <div class="book-card" data-book-id="${book.id}">
                <div class="book-cover">
                    <img src="${book.cover_image}" alt="${book.title}"
                        onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'200\\' height=\\'280\\'%3E%3Crect fill=\\'%23ddd\\' width=\\'200\\' height=\\'280\\'/%3E%3Ctext x=\\'50%25\\' y=\\'50%25\\' text-anchor=\\'middle\\' dy=\\'.3em\\' fill=\\'%23999\\' font-size=\\'16\\'%3E이미지 없음%3C/text%3E%3C/svg%3E'">
                </div>
                <div class="book-info">
                    <h3 class="book-title">${book.title}</h3>
                    <p class="book-author">${book.author || '-'}</p>
                    <p class="book-publisher">${book.publisher || '-'}</p>
                    <div class="book-rating">
                        <span class="stars">${getStarRating(displayRating)}</span>
                        <span class="rating-score">${displayRating.toFixed(1)}</span>
                    </div>
                    <p class="book-price"><span class="price">${(book.price || 0).toLocaleString()}원</span></p>
                </div>
            </div>
        `;
    }).join('');

    bindBookClick();
}

function showEmptyState(): void {
    const booksGrid = document.getElementById('booksGrid');
    if (!booksGrid) {
        return;
    }
    booksGrid.innerHTML = '<p style="text-align:center; padding:100px 0; color:#666;">해당 조건의 도서가 없습니다.</p>';
}

function showLoading(): void {
    const booksGrid = document.getElementById('booksGrid');
    if (!booksGrid) {
        return;
    }
    booksGrid.innerHTML = '<p style="text-align:center; padding:100px 0; color:#666;">로딩 중...</p>';
}

function renderPagination(totalPages: number): void {
    const pagination = document.getElementById('pagination');
    if (!pagination) {
        return;
    }

    if (totalPages <= 0) {
        pagination.innerHTML = '';
        return;
    }

    const startPage = Math.floor((state.page - 1) / PAGE_GROUP_SIZE) * PAGE_GROUP_SIZE + 1;
    const endPage = Math.min(totalPages, startPage + PAGE_GROUP_SIZE - 1);

    let html = `<button class="page-btn prev" ${startPage === 1 ? 'disabled' : ''}>이전</button>`;
    for (let page = startPage; page <= endPage; page += 1) {
        html += `<button class="page-btn ${page === state.page ? 'active' : ''}" data-page="${page}">${page}</button>`;
    }
    html += `<button class="page-btn next" ${endPage >= totalPages ? 'disabled' : ''}>다음</button>`;

    pagination.innerHTML = html;
    bindPagination(totalPages);
}

async function loadBooks(): Promise<void> {
    showLoading();

    try {
        const params = new URLSearchParams({
            sort: state.sort,
            page: String(state.page),
            limit: String(ITEMS_PER_PAGE)
        });

        if (state.category !== 'all') {
            params.append('category', state.category);
        }
        if (state.keyword) {
            params.append('q', state.keyword);
        }

        const response = await fetch(`${API_BASE_URL}/books/new-books?${params.toString()}`);
        const data: BooksResponse = await response.json();

        if (data.success && data.data.length > 0) {
            renderBooks(data.data);
            renderPagination(data.pagination?.total_pages || 0);
        } else {
            showEmptyState();
            renderPagination(0);
        }
    } catch (error) {
        console.error('도서 목록 로드 실패:', error);
        showEmptyState();
        renderPagination(0);
    }
}

function bindBookClick(): void {
    const cards = document.querySelectorAll('.book-card');
    cards.forEach((card) => {
        card.addEventListener('click', () => {
            const bookId = card.getAttribute('data-book-id');
            if (bookId) {
                window.location.href = `/book-detail.html?id=${bookId}`;
            }
        });
    });
}

function bindPagination(totalPages: number): void {
    const buttons = document.querySelectorAll('#pagination .page-btn');
    buttons.forEach((button) => {
        button.addEventListener('click', () => {
            if ((button as HTMLButtonElement).disabled) {
                return;
            }

            const currentGroupStart = Math.floor((state.page - 1) / PAGE_GROUP_SIZE) * PAGE_GROUP_SIZE + 1;

            if (button.classList.contains('prev')) {
                state.page = Math.max(1, currentGroupStart - PAGE_GROUP_SIZE);
            } else if (button.classList.contains('next')) {
                const nextGroupStart = currentGroupStart + PAGE_GROUP_SIZE;
                if (nextGroupStart <= totalPages) {
                    state.page = nextGroupStart;
                }
            } else {
                const page = Number(button.getAttribute('data-page') || '1');
                state.page = Number.isFinite(page) ? page : 1;
            }

            loadBooks();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    });
}

function initSearch(): void {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput') as HTMLInputElement | null;

    const goSearch = (): void => {
        const keyword = searchInput?.value.trim();
        if (keyword) {
            window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
        }
    };

    searchBtn?.addEventListener('click', goSearch);
    searchInput?.addEventListener('keypress', (event: KeyboardEvent) => {
        if (event.key === 'Enter') {
            goSearch();
        }
    });
}

function initFilters(): void {
    const categorySelect = document.getElementById('categorySelect') as HTMLSelectElement | null;
    const sortSelect = document.getElementById('sortSelect') as HTMLSelectElement | null;
    const keywordInput = document.getElementById('categoryKeywordInput') as HTMLInputElement | null;
    const keywordSearchBtn = document.getElementById('categoryKeywordSearchBtn') as HTMLButtonElement | null;

    if (categorySelect) {
        categorySelect.value = state.category;
        categorySelect.addEventListener('change', () => {
            state.category = categorySelect.value;
            state.page = 1;
            syncFiltersToUrl();
            updateCategoryHeader(state.category);
            loadBooks();
        });
    }

    if (sortSelect) {
        sortSelect.value = state.sort;
        sortSelect.addEventListener('change', () => {
            state.sort = sortSelect.value;
            state.page = 1;
            loadBooks();
        });
    }

    if (keywordInput) {
        keywordInput.value = state.keyword;
    }

    const submitCategorySearch = (): void => {
        const keyword = keywordInput?.value.trim() || '';
        state.keyword = keyword;
        state.page = 1;
        syncFiltersToUrl();
        loadBooks();
    };

    keywordSearchBtn?.addEventListener('click', submitCategorySearch);
    keywordInput?.addEventListener('keypress', (event: KeyboardEvent) => {
        if (event.key === 'Enter') {
            submitCategorySearch();
        }
    });
}

function initBookList(): void {
    state.category = getInitialCategory();
    state.keyword = getInitialKeyword();
    syncFiltersToUrl();
    updateCategoryHeader(state.category);

    initSearch();
    initFilters();
    loadBooks();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBookList);
} else {
    initBookList();
}
