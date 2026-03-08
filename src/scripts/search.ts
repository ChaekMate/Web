export {};

console.log('🔍 ChaekMate Search 로드 완료!');

const SEARCH_API_BASE_URL = 'http://localhost:8000/api/v1';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
const PAGE_SIZE = 10;
const PAGE_GROUP_SIZE = 5;
const MAX_CATEGORY_SELECTION = 4;

function createStars(rating: number): string {
    const safeRating = toSafeRating(rating);
    const filled = Math.floor(safeRating);
    const empty = 5 - filled;
    return new Array(filled + 1).join('★') + new Array(empty + 1).join('☆');
}

function toSafeRating(value: unknown): number {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 0;
    return Math.max(0, Math.min(5, numeric));
}

interface Book {
    id: number;
    title: string;
    author: string;
    publisher: string;
    cover_image: string;
    price: number;
    rating: number;
}

interface LocalStoredReview {
    bookId: number;
    rating: number;
}

interface Category {
    id: number;
    name: string;
    count: number;
    subcategories?: SubCategory[];
}

interface SubCategory {
    id: number;
    name: string;
    count: number;
}

interface SearchResponse {
    success: boolean;
    data: Book[];
    total: number;
}

interface SearchTypeCounts {
    all: number;
    book: number;
    author: number;
    publisher: number;
}

interface CategoriesResponse {
    success: boolean;
    data: Category[];
    total: number;
    search_type_counts?: SearchTypeCounts;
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

let currentKeyword = '';
let selectedCategoryIds: number[] = [];
let currentSearchType: 'all' | 'book' | 'author' | 'publisher' = 'all';
let currentSort = 'relevance';
let currentPage = 1;
let totalResults = 0;
let categoriesData: Category[] = [];

// ==================== URL 파라미터 파싱 ====================
function getSearchParams(): void {
    const urlParams = new URLSearchParams(window.location.search);
    currentKeyword = urlParams.get('q') || urlParams.get('keyword') || '';

    if (currentKeyword) {
        const searchInput = document.getElementById('searchInput') as HTMLInputElement;
        const keywordElement = document.getElementById('searchKeyword');

        if (searchInput) searchInput.value = currentKeyword;
        if (keywordElement) keywordElement.textContent = currentKeyword;

        performSearch();
    } else {
        showNoResults();
    }
}

// ==================== 카테고리 조회 ====================
async function fetchCategories(): Promise<void> {
    try {
        const params = new URLSearchParams();
        params.set('search_type', currentSearchType);
        if (currentKeyword) params.set('q', currentKeyword);

        const response = await fetch(`${SEARCH_API_BASE_URL}/books/categories?${params.toString()}`);
        const data: CategoriesResponse = await response.json();

        if (!data.success) return;

        categoriesData = data.data;
        updateFilterCounts(data.search_type_counts, data.total);
        renderCategories(data.data);
    } catch (error) {
        console.error('카테고리 조회 에러:', error);
    }
}

// ==================== 필터 개수 업데이트 ====================
function updateFilterCounts(counts?: SearchTypeCounts, fallbackTotal: number = 0): void {
    const countAll = document.getElementById('countAll');
    const countBook = document.getElementById('countBook');
    const countAuthor = document.getElementById('countAuthor');
    const countPublisher = document.getElementById('countPublisher');

    if (countAll) countAll.textContent = (counts?.all ?? fallbackTotal).toString();
    if (countBook) countBook.textContent = (counts?.book ?? fallbackTotal).toString();
    if (countAuthor) countAuthor.textContent = (counts?.author ?? fallbackTotal).toString();
    if (countPublisher) countPublisher.textContent = (counts?.publisher ?? fallbackTotal).toString();
}

// ==================== 카테고리 렌더링 (버튼 그룹) ====================
function renderCategories(categories: Category[]): void {
    const categoryGroups = document.getElementById('categoryButtonGroups');
    if (!categoryGroups) return;

    categoryGroups.innerHTML = '';

    categories.forEach((category) => {
        const group = document.createElement('div');
        group.className = 'category-group';

        const categoryBtn = document.createElement('button');
        categoryBtn.type = 'button';
        categoryBtn.className = 'category-main-btn';
        categoryBtn.setAttribute('data-category-id', category.id.toString());
        if (selectedCategoryIds.indexOf(category.id) >= 0) {
            categoryBtn.classList.add('active');
        }

        categoryBtn.innerHTML = `
            <span class="category-name">${category.name}</span>
            <span class="category-count">${category.count}</span>
        `;

        group.appendChild(categoryBtn);
        categoryGroups.appendChild(group);
    });

    initCategoryListeners();
}

// ==================== 카테고리 리스너 ====================
function initCategoryListeners(): void {
    const categoryButtons = document.querySelectorAll('.category-main-btn');

    categoryButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const categoryId = parseInt(btn.getAttribute('data-category-id') || '0', 10);
            if (!categoryId) return;

            const existingIndex = selectedCategoryIds.indexOf(categoryId);
            if (existingIndex >= 0) {
                selectedCategoryIds.splice(existingIndex, 1);
                btn.classList.remove('active');
            } else {
                if (selectedCategoryIds.length >= MAX_CATEGORY_SELECTION) {
                    alert(`카테고리는 최대 ${MAX_CATEGORY_SELECTION}개까지 선택할 수 있습니다.`);
                    return;
                }
                selectedCategoryIds.push(categoryId);
                btn.classList.add('active');
            }

            currentPage = 1;
            performSearch();
            updateActiveFilters();
        });
    });
}

// ==================== 검색 타입 선택 ====================
function initSearchTypeButtons(): void {
    const typeButtons = document.querySelectorAll('.type-btn');
    const categoryFilter = document.getElementById('categoryFilter');

    typeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const type = (btn.getAttribute('data-type') || 'all') as typeof currentSearchType;

            typeButtons.forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');

            currentSearchType = type;
            selectedCategoryIds = [];
            currentPage = 1;

            if (categoryFilter) {
                categoryFilter.style.display = (type === 'book') ? 'block' : 'none';
            }

            performSearch();
            updateActiveFilters();
        });
    });
}

// ==================== 정렬 변경 ====================
function initSortSelect(): void {
    const sortSelect = document.getElementById('sortSelect') as HTMLSelectElement;

    sortSelect?.addEventListener('change', () => {
        currentSort = sortSelect.value;
        currentPage = 1;
        performSearch();
    });
}

// ==================== 필터 초기화 ====================
function initResetFilters(): void {
    const resetBtn = document.getElementById('resetFilters');

    resetBtn?.addEventListener('click', () => {
        currentSearchType = 'all';
        selectedCategoryIds = [];
        currentSort = 'relevance';
        currentPage = 1;

        document.querySelectorAll('.type-btn').forEach((btn) => {
            btn.classList.remove('active');
            if (btn.getAttribute('data-type') === 'all') {
                btn.classList.add('active');
            }
        });

        const sortSelect = document.getElementById('sortSelect') as HTMLSelectElement;
        if (sortSelect) sortSelect.value = 'relevance';

        const categoryFilter = document.getElementById('categoryFilter');
        if (categoryFilter) categoryFilter.style.display = 'none';

        updateActiveFilters();
        performSearch();
    });
}

// ==================== 활성 필터 표시 ====================
function updateActiveFilters(): void {
    const activeFiltersContainer = document.getElementById('activeFilters');
    if (!activeFiltersContainer) return;

    activeFiltersContainer.innerHTML = '';

    selectedCategoryIds.forEach((categoryId) => {
        const categoryName = getCategoryNameById(categoryId);
        if (!categoryName) return;

        const tag = createFilterTag(categoryName, () => {
            selectedCategoryIds = selectedCategoryIds.filter((id) => id !== categoryId);
            const targetButton = document.querySelector(`.category-main-btn[data-category-id="${categoryId}"]`);
            targetButton?.classList.remove('active');

            currentPage = 1;
            performSearch();
            updateActiveFilters();
        });

        activeFiltersContainer.appendChild(tag);
    });
}

function createFilterTag(text: string, onRemove: () => void): HTMLElement {
    const tag = document.createElement('div');
    tag.className = 'filter-tag';
    tag.innerHTML = `
        <span>${text}</span>
        <i class="fa-solid fa-xmark filter-tag-remove"></i>
    `;

    const removeBtn = tag.querySelector('.filter-tag-remove');
    removeBtn?.addEventListener('click', onRemove);

    return tag;
}

function getCategoryNameById(id: number): string | null {
    for (const category of categoriesData) {
        if (category.id === id) return category.name;
        if (category.subcategories) {
            for (const sub of category.subcategories) {
                if (sub.id === id) return sub.name;
            }
        }
    }
    return null;
}

function sortBooks(books: Book[]): Book[] {
    const sorted = [...books];

    if (currentSort === 'recent') {
        return sorted.sort((a, b) => b.id - a.id);
    }
    if (currentSort === 'popular') {
        return sorted.sort((a, b) => b.rating - a.rating);
    }
    if (currentSort === 'price-low') {
        return sorted.sort((a, b) => a.price - b.price);
    }
    if (currentSort === 'price-high') {
        return sorted.sort((a, b) => b.price - a.price);
    }

    return sorted;
}

// ==================== 검색 API 호출 ====================
async function performSearch(): Promise<void> {
    if (!currentKeyword) {
        showNoResults();
        renderPagination(0);
        return;
    }

    showLoadingAnimation();

    try {
        const offset = (currentPage - 1) * PAGE_SIZE;
        const params = new URLSearchParams();
        params.set('q', currentKeyword);
        params.set('limit', PAGE_SIZE.toString());
        params.set('offset', offset.toString());
        params.set('search_type', currentSearchType);

        selectedCategoryIds.forEach((categoryId) => {
            params.append('category_id', categoryId.toString());
        });

        const response = await fetch(`${SEARCH_API_BASE_URL}/books/search?${params.toString()}`);
        const data: SearchResponse = await response.json();

        hideLoadingAnimation();

        if (data.success) {
            totalResults = data.total;
            if (data.data.length > 0) {
                renderSearchResults(sortBooks(data.data), data.total);
            } else {
                showNoResults();
            }
            renderPagination(data.total);
            await fetchCategories();
        } else {
            showNoResults();
            renderPagination(0);
        }
    } catch (error) {
        console.error('검색 에러:', error);
        hideLoadingAnimation();
        showNoResults();
        renderPagination(0);
    }
}

// ==================== 검색 결과 렌더링 ====================
function renderSearchResults(books: Book[], total: number): void {
    const resultsSection = document.getElementById('searchResults');
    const noResultsSection = document.getElementById('noResults');
    const resultCount = document.getElementById('resultCount');

    if (noResultsSection) noResultsSection.style.display = 'none';
    if (resultsSection) {
        resultsSection.style.display = 'grid';
        if (resultCount) resultCount.textContent = `${total}건`;
    }

    if (!resultsSection) return;

    const localRatingMap = buildLocalRatingMap();
    const html = books.map((book) => {
        const displayRating = resolveDisplayRating(book.id, localRatingMap);

        return `
            <div class="book-card book-item" data-book-id="${book.id}">
                <div class="book-cover-wrapper">
                    <img class="book-cover" src="${book.cover_image}" alt="${book.title}" onerror="this.src='https://via.placeholder.com/300x400?text=Book'">
                </div>
                <h3 class="book-title">${book.title}</h3>
                <p class="book-meta">${book.author} · ${book.publisher}</p>
                <div class="book-rating">
                    <span class="stars">${createStars(displayRating)}</span>
                    <span class="rating-score">${displayRating.toFixed(1)}</span>
                </div>
                <div class="book-price">
                    <span class="price-current">${book.price.toLocaleString()}원</span>
                </div>
            </div>
        `;
    }).join('');

    resultsSection.innerHTML = html;

    initResultItemClick();
    highlightKeyword();
}

function renderPagination(total: number): void {
    const pagination = document.getElementById('pagination') as HTMLDivElement;
    const pageNumbers = document.getElementById('pageNumbers') as HTMLDivElement;
    const prevBtn = document.getElementById('prevBtn') as HTMLButtonElement;
    const nextBtn = document.getElementById('nextBtn') as HTMLButtonElement;

    if (!pagination || !pageNumbers || !prevBtn || !nextBtn) return;

    const totalPages = Math.ceil(total / PAGE_SIZE);
    if (totalPages <= 1) {
        pagination.style.display = 'none';
        return;
    }

    pagination.style.display = 'flex';

    const startPage = Math.floor((currentPage - 1) / PAGE_GROUP_SIZE) * PAGE_GROUP_SIZE + 1;
    const endPage = Math.min(totalPages, startPage + PAGE_GROUP_SIZE - 1);

    prevBtn.disabled = startPage === 1;
    nextBtn.disabled = endPage >= totalPages;

    prevBtn.onclick = () => {
        if (startPage === 1) return;
        currentPage = Math.max(1, startPage - PAGE_GROUP_SIZE);
        performSearch();
    };

    nextBtn.onclick = () => {
        const nextGroupStart = startPage + PAGE_GROUP_SIZE;
        if (nextGroupStart > totalPages) return;
        currentPage = nextGroupStart;
        performSearch();
    };

    pageNumbers.innerHTML = '';
    for (let page = startPage; page <= endPage; page += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'page-num';
        if (page === currentPage) btn.classList.add('active');
        btn.textContent = page.toString();

        btn.addEventListener('click', () => {
            currentPage = page;
            performSearch();
        });

        pageNumbers.appendChild(btn);
    }
}

function showLoadingAnimation(): void {
    const results = document.getElementById('searchResults');
    if (results) results.style.opacity = '0.5';
}

function hideLoadingAnimation(): void {
    const results = document.getElementById('searchResults');
    if (results) results.style.opacity = '1';
}

function showNoResults(): void {
    const resultsSection = document.getElementById('searchResults');
    const noResultsSection = document.getElementById('noResults');
    const resultCount = document.getElementById('resultCount');

    if (resultsSection) resultsSection.style.display = 'none';
    if (noResultsSection) noResultsSection.style.display = 'block';
    if (resultCount) resultCount.textContent = '0건';
}

// ==================== 검색 실행 ====================
function initSearch(): void {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput') as HTMLInputElement;

    const handleSearch = (): void => {
        const keyword = searchInput?.value.trim();
        if (!keyword) return;

        const newUrl = `${window.location.pathname}?q=${encodeURIComponent(keyword)}`;
        window.history.pushState({}, '', newUrl);

        currentKeyword = keyword;
        currentSearchType = 'all';
        selectedCategoryIds = [];
        currentSort = 'relevance';
        currentPage = 1;

        document.querySelectorAll('.type-btn').forEach((btn) => {
            btn.classList.remove('active');
            if (btn.getAttribute('data-type') === 'all') {
                btn.classList.add('active');
            }
        });

        const categoryFilter = document.getElementById('categoryFilter');
        if (categoryFilter) categoryFilter.style.display = 'none';

        const sortSelect = document.getElementById('sortSelect') as HTMLSelectElement;
        if (sortSelect) sortSelect.value = 'relevance';

        updateActiveFilters();
        performSearch();
    };

    searchBtn?.addEventListener('click', handleSearch);
    searchInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter') handleSearch();
    });
}

// ==================== 결과 아이템 클릭 ====================
function initResultItemClick(): void {
    const bookItems = document.querySelectorAll('.book-item');

    bookItems.forEach((item) => {
        item.addEventListener('click', (e) => {
            if ((e.target as HTMLElement).tagName === 'BUTTON') return;

            const bookId = item.getAttribute('data-book-id');
            if (bookId) {
                window.location.href = `/book-detail.html?id=${bookId}`;
            }
        });
    });
}

// ==================== 검색어 하이라이트 ====================
function highlightKeyword(): void {
    const keyword = currentKeyword.toLowerCase();
    const titles = document.querySelectorAll('.book-title');

    titles.forEach((title) => {
        const text = title.textContent || '';
        const lowerText = text.toLowerCase();

        if (keyword && lowerText.indexOf(keyword) >= 0) {
            const index = lowerText.indexOf(keyword);
            const before = text.substring(0, index);
            const match = text.substring(index, index + keyword.length);
            const after = text.substring(index + keyword.length);

            title.innerHTML = `${before}<mark style="background-color: #ffeb3b; font-weight: 900;">${match}</mark>${after}`;
        }
    });
}

// ==================== 메인 초기화 ====================
function initSearchPage(): void {
    getSearchParams();
    initSearch();
    initSearchTypeButtons();
    initSortSelect();
    initResetFilters();

    if (currentKeyword) {
        setTimeout(highlightKeyword, 100);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSearchPage);
} else {
    initSearchPage();
}
