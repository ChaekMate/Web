console.log('🔍 ChaekMate Search 로드 완료!');
const SEARCH_API_BASE_URL = 'http://localhost:8000/api/v1';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
const PAGE_SIZE = 10;
const PAGE_GROUP_SIZE = 5;
const MAX_CATEGORY_SELECTION = 4;
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function highlightText(value, keyword) {
    const normalizedKeyword = keyword.trim();
    if (!normalizedKeyword)
        return escapeHtml(value);
    const matcher = new RegExp(`(${escapeRegExp(normalizedKeyword)})`, 'ig');
    const parts = value.split(matcher);
    if (parts.length === 1)
        return escapeHtml(value);
    return parts.map((part, index) => (index % 2 === 1
        ? `<mark class="search-highlight">${escapeHtml(part)}</mark>`
        : escapeHtml(part))).join('');
}
function createStars(rating) {
    const safeRating = toSafeRating(rating);
    const filled = Math.floor(safeRating);
    const empty = 5 - filled;
    return new Array(filled + 1).join('★') + new Array(empty + 1).join('☆');
}
function toSafeRating(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric))
        return 0;
    return Math.max(0, Math.min(5, numeric));
}
function parseLocalStoredReview(value) {
    var _a, _b;
    if (!value || typeof value !== 'object')
        return null;
    const item = value;
    const bookId = Number.parseInt(String((_a = item.bookId) !== null && _a !== void 0 ? _a : ''), 10);
    const rating = Number.parseInt(String((_b = item.rating) !== null && _b !== void 0 ? _b : ''), 10);
    if (!Number.isFinite(bookId) || bookId <= 0)
        return null;
    if (!Number.isFinite(rating) || rating < 1 || rating > 5)
        return null;
    return { bookId, rating };
}
function buildLocalRatingMap() {
    const map = new Map();
    const raw = localStorage.getItem(LOCAL_REVIEW_STORAGE_KEY);
    if (!raw)
        return new Map();
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed))
            return new Map();
        parsed
            .map(parseLocalStoredReview)
            .filter((item) => item !== null)
            .forEach((review) => {
            const current = map.get(review.bookId) || { sum: 0, count: 0 };
            current.sum += review.rating;
            current.count += 1;
            map.set(review.bookId, current);
        });
    }
    catch (error) {
        console.warn('로컬 리뷰 파싱 실패:', error);
        return new Map();
    }
    const averaged = new Map();
    map.forEach((value, key) => {
        averaged.set(key, {
            average: value.count > 0 ? value.sum / value.count : 0,
            count: value.count
        });
    });
    return averaged;
}
function resolveDisplayRating(bookId, localRatingMap) {
    const local = localRatingMap.get(bookId);
    if (!local || local.count <= 0)
        return 0;
    return toSafeRating(local.average);
}
let currentKeyword = '';
let selectedCategoryIds = [];
let currentSearchType = 'all';
let currentSort = 'relevance';
let currentPage = 1;
let totalResults = 0;
let categoriesData = [];
let searchRequestSequence = 0;
let categoryRequestSequence = 0;
let categoryListenersBound = false;
let resultClickBound = false;
let cachedLocalRatingMap = null;
const categoryCache = new Map();
function getLocalRatingMap() {
    if (!cachedLocalRatingMap) {
        cachedLocalRatingMap = buildLocalRatingMap();
    }
    return cachedLocalRatingMap;
}
function getCategoryCacheKey() {
    return `${currentSearchType}::${currentKeyword.trim().toLowerCase()}`;
}
function shouldHighlightField(field) {
    if (currentSearchType === 'all')
        return true;
    if (field === 'title')
        return currentSearchType === 'book';
    return currentSearchType === field;
}
function renderHighlightedField(value, field) {
    return shouldHighlightField(field) ? highlightText(value, currentKeyword) : escapeHtml(value);
}
function renderPublishedDate(value) {
    const text = String(value || '').trim();
    if (!text) {
        return '<span class="book-submeta-fallback">출간일은 제휴 링크에서 확인</span>';
    }
    return `<span class="book-submeta-label">출간일</span><span class="book-submeta-value">${escapeHtml(text)}</span>`;
}
function renderPrice(value) {
    if (Number.isFinite(value) && value > 0) {
        return `<span class="price-current">${value.toLocaleString()}원</span>`;
    }
    return '<span class="price-fallback">가격은 제휴 링크에서 확인</span>';
}
// ==================== URL 파라미터 파싱 ====================
function getSearchParams() {
    const urlParams = new URLSearchParams(window.location.search);
    currentKeyword = urlParams.get('q') || urlParams.get('keyword') || '';
    if (currentKeyword) {
        const searchInput = document.getElementById('searchInput');
        const keywordElement = document.getElementById('searchKeyword');
        if (searchInput)
            searchInput.value = currentKeyword;
        if (keywordElement)
            keywordElement.textContent = currentKeyword;
        performSearch();
    }
    else {
        showNoResults();
    }
}
// ==================== 카테고리 조회 ====================
async function fetchCategories() {
    try {
        const cacheKey = getCategoryCacheKey();
        const cached = categoryCache.get(cacheKey);
        if (cached) {
            categoriesData = cached.categories;
            updateFilterCounts(cached.counts, cached.total);
            renderCategories(cached.categories);
            return;
        }
        const requestId = ++categoryRequestSequence;
        const params = new URLSearchParams();
        params.set('search_type', currentSearchType);
        if (currentKeyword)
            params.set('q', currentKeyword);
        const response = await fetch(`${SEARCH_API_BASE_URL}/books/categories?${params.toString()}`);
        const data = await response.json();
        if (!data.success)
            return;
        categoryCache.set(cacheKey, {
            categories: data.data,
            counts: data.search_type_counts,
            total: data.total,
        });
        if (requestId !== categoryRequestSequence || cacheKey !== getCategoryCacheKey())
            return;
        categoriesData = data.data;
        updateFilterCounts(data.search_type_counts, data.total);
        renderCategories(data.data);
    }
    catch (error) {
        console.error('카테고리 조회 에러:', error);
    }
}
// ==================== 필터 개수 업데이트 ====================
function updateFilterCounts(counts, fallbackTotal = 0) {
    var _a, _b, _c, _d;
    const countAll = document.getElementById('countAll');
    const countBook = document.getElementById('countBook');
    const countAuthor = document.getElementById('countAuthor');
    const countPublisher = document.getElementById('countPublisher');
    if (countAll)
        countAll.textContent = ((_a = counts === null || counts === void 0 ? void 0 : counts.all) !== null && _a !== void 0 ? _a : fallbackTotal).toString();
    if (countBook)
        countBook.textContent = ((_b = counts === null || counts === void 0 ? void 0 : counts.book) !== null && _b !== void 0 ? _b : fallbackTotal).toString();
    if (countAuthor)
        countAuthor.textContent = ((_c = counts === null || counts === void 0 ? void 0 : counts.author) !== null && _c !== void 0 ? _c : fallbackTotal).toString();
    if (countPublisher)
        countPublisher.textContent = ((_d = counts === null || counts === void 0 ? void 0 : counts.publisher) !== null && _d !== void 0 ? _d : fallbackTotal).toString();
}
// ==================== 카테고리 렌더링 (버튼 그룹) ====================
function renderCategories(categories) {
    const categoryGroups = document.getElementById('categoryButtonGroups');
    if (!categoryGroups)
        return;
    const availableCategoryIds = new Set(categories.map((category) => category.id));
    selectedCategoryIds = selectedCategoryIds.filter((categoryId) => availableCategoryIds.has(categoryId));
    categoryGroups.innerHTML = '';
    categories.forEach((category) => {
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
        categoryGroups.appendChild(categoryBtn);
    });
    initCategoryListeners();
}
// ==================== 카테고리 리스너 ====================
function initCategoryListeners() {
    if (categoryListenersBound)
        return;
    const categoryGroups = document.getElementById('categoryButtonGroups');
    if (!categoryGroups)
        return;
    categoryListenersBound = true;
    categoryGroups.addEventListener('click', (event) => {
        const button = event.target.closest('.category-main-btn');
        if (!button)
            return;
        const categoryId = parseInt(button.getAttribute('data-category-id') || '0', 10);
        if (!categoryId)
            return;
        const existingIndex = selectedCategoryIds.indexOf(categoryId);
        if (existingIndex >= 0) {
            selectedCategoryIds.splice(existingIndex, 1);
            button.classList.remove('active');
        }
        else {
            if (selectedCategoryIds.length >= MAX_CATEGORY_SELECTION) {
                alert(`카테고리는 최대 ${MAX_CATEGORY_SELECTION}개까지 선택할 수 있습니다.`);
                return;
            }
            selectedCategoryIds.push(categoryId);
            button.classList.add('active');
        }
        currentPage = 1;
        performSearch();
        updateActiveFilters();
    });
}
// ==================== 검색 타입 선택 ====================
function initSearchTypeButtons() {
    const typeButtons = document.querySelectorAll('.type-btn');
    const categoryFilter = document.getElementById('categoryFilter');
    typeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const type = (btn.getAttribute('data-type') || 'all');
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
function initSortSelect() {
    const sortSelect = document.getElementById('sortSelect');
    sortSelect === null || sortSelect === void 0 ? void 0 : sortSelect.addEventListener('change', () => {
        currentSort = sortSelect.value;
        currentPage = 1;
        performSearch();
    });
}
// ==================== 필터 초기화 ====================
function initResetFilters() {
    const resetBtn = document.getElementById('resetFilters');
    resetBtn === null || resetBtn === void 0 ? void 0 : resetBtn.addEventListener('click', () => {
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
        const sortSelect = document.getElementById('sortSelect');
        if (sortSelect)
            sortSelect.value = 'relevance';
        const categoryFilter = document.getElementById('categoryFilter');
        if (categoryFilter)
            categoryFilter.style.display = 'none';
        updateActiveFilters();
        performSearch();
    });
}
// ==================== 활성 필터 표시 ====================
function updateActiveFilters() {
    const activeFiltersContainer = document.getElementById('activeFilters');
    if (!activeFiltersContainer)
        return;
    activeFiltersContainer.innerHTML = '';
    selectedCategoryIds.forEach((categoryId) => {
        const categoryName = getCategoryNameById(categoryId);
        if (!categoryName)
            return;
        const tag = createFilterTag(categoryName, () => {
            selectedCategoryIds = selectedCategoryIds.filter((id) => id !== categoryId);
            const targetButton = document.querySelector(`.category-main-btn[data-category-id="${categoryId}"]`);
            targetButton === null || targetButton === void 0 ? void 0 : targetButton.classList.remove('active');
            currentPage = 1;
            performSearch();
            updateActiveFilters();
        });
        activeFiltersContainer.appendChild(tag);
    });
}
function createFilterTag(text, onRemove) {
    const tag = document.createElement('div');
    tag.className = 'filter-tag';
    tag.innerHTML = `
        <span>${text}</span>
        <i class="fa-solid fa-xmark filter-tag-remove"></i>
    `;
    const removeBtn = tag.querySelector('.filter-tag-remove');
    removeBtn === null || removeBtn === void 0 ? void 0 : removeBtn.addEventListener('click', onRemove);
    return tag;
}
function getCategoryNameById(id) {
    for (const category of categoriesData) {
        if (category.id === id)
            return category.name;
    }
    return null;
}
function sortBooks(books) {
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
async function performSearch() {
    if (!currentKeyword) {
        showNoResults();
        renderPagination(0);
        return;
    }
    const requestId = ++searchRequestSequence;
    showLoadingAnimation();
    void fetchCategories();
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
        const data = await response.json();
        if (requestId !== searchRequestSequence)
            return;
        hideLoadingAnimation();
        if (data.success) {
            totalResults = data.total;
            if (data.data.length > 0) {
                renderSearchResults(sortBooks(data.data), data.total);
            }
            else {
                showNoResults();
            }
            renderPagination(data.total);
        }
        else {
            showNoResults();
            renderPagination(0);
        }
    }
    catch (error) {
        if (requestId !== searchRequestSequence)
            return;
        console.error('검색 에러:', error);
        hideLoadingAnimation();
        showNoResults();
        renderPagination(0);
    }
}
// ==================== 검색 결과 렌더링 ====================
function renderSearchResults(books, total) {
    const resultsSection = document.getElementById('searchResults');
    const noResultsSection = document.getElementById('noResults');
    const resultCount = document.getElementById('resultCount');
    if (noResultsSection)
        noResultsSection.style.display = 'none';
    if (resultsSection) {
        resultsSection.style.display = 'grid';
        if (resultCount)
            resultCount.textContent = `${total}건`;
    }
    if (!resultsSection)
        return;
    const localRatingMap = getLocalRatingMap();
    const html = books.map((book) => {
        const displayRating = resolveDisplayRating(book.id, localRatingMap);
        return `
            <div class="book-card book-item" data-book-id="${book.id}">
                <div class="book-cover-wrapper">
                    <img class="book-cover" src="${escapeHtml(book.cover_image)}" alt="${escapeHtml(book.title)}" onerror="this.src='https://via.placeholder.com/300x400?text=Book'">
                </div>
                <h3 class="book-title">${renderHighlightedField(book.title, 'title')}</h3>
                <p class="book-meta">
                    <span class="book-meta-field">${renderHighlightedField(book.author, 'author')}</span>
                    <span class="book-meta-separator">·</span>
                    <span class="book-meta-field">${renderHighlightedField(book.publisher, 'publisher')}</span>
                </p>
                <p class="book-submeta">${renderPublishedDate(book.published_date)}</p>
                <div class="book-rating">
                    <span class="stars">${createStars(displayRating)}</span>
                    <span class="rating-score">${displayRating.toFixed(1)}</span>
                </div>
                <div class="book-price">
                    ${renderPrice(book.price)}
                </div>
            </div>
        `;
    }).join('');
    resultsSection.innerHTML = html;
    initResultItemClick();
}
function renderPagination(total) {
    const pagination = document.getElementById('pagination');
    const pageNumbers = document.getElementById('pageNumbers');
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    if (!pagination || !pageNumbers || !prevBtn || !nextBtn)
        return;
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
        if (startPage === 1)
            return;
        currentPage = Math.max(1, startPage - PAGE_GROUP_SIZE);
        performSearch();
    };
    nextBtn.onclick = () => {
        const nextGroupStart = startPage + PAGE_GROUP_SIZE;
        if (nextGroupStart > totalPages)
            return;
        currentPage = nextGroupStart;
        performSearch();
    };
    pageNumbers.innerHTML = '';
    for (let page = startPage; page <= endPage; page += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'page-num';
        if (page === currentPage)
            btn.classList.add('active');
        btn.textContent = page.toString();
        btn.addEventListener('click', () => {
            currentPage = page;
            performSearch();
        });
        pageNumbers.appendChild(btn);
    }
}
function showLoadingAnimation() {
    const results = document.getElementById('searchResults');
    if (results)
        results.style.opacity = '0.5';
}
function hideLoadingAnimation() {
    const results = document.getElementById('searchResults');
    if (results)
        results.style.opacity = '1';
}
function showNoResults() {
    const resultsSection = document.getElementById('searchResults');
    const noResultsSection = document.getElementById('noResults');
    const resultCount = document.getElementById('resultCount');
    if (resultsSection)
        resultsSection.style.display = 'none';
    if (noResultsSection)
        noResultsSection.style.display = 'block';
    if (resultCount)
        resultCount.textContent = '0건';
}
// ==================== 검색 실행 ====================
function initSearch() {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput === null || searchInput === void 0 ? void 0 : searchInput.value.trim();
        if (!keyword)
            return;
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
        if (categoryFilter)
            categoryFilter.style.display = 'none';
        const sortSelect = document.getElementById('sortSelect');
        if (sortSelect)
            sortSelect.value = 'relevance';
        updateActiveFilters();
        performSearch();
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleSearch);
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter')
            handleSearch();
    });
}
// ==================== 결과 아이템 클릭 ====================
function initResultItemClick() {
    if (resultClickBound)
        return;
    const resultsSection = document.getElementById('searchResults');
    if (!resultsSection)
        return;
    resultClickBound = true;
    resultsSection.addEventListener('click', (e) => {
        const target = e.target;
        if (target.closest('button'))
            return;
        const item = target.closest('.book-item');
        const bookId = item?.getAttribute('data-book-id');
        if (bookId) {
            window.location.href = `/book-detail.html?id=${bookId}`;
        }
    });
}
// ==================== 메인 초기화 ====================
function initSearchPage() {
    getSearchParams();
    initSearch();
    initSearchTypeButtons();
    initSortSelect();
    initResetFilters();
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSearchPage);
}
else {
    initSearchPage();
}
export {};
