var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
console.log('🔍 ChaekMate Search 로드 완료!');
const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const PAGE_SIZE = 10;
const MAX_CATEGORY_SELECTION = 4;
function createStars(rating) {
    const filled = Math.floor(rating);
    const empty = 5 - filled;
    return new Array(filled + 1).join('★') + new Array(empty + 1).join('☆');
}
let currentKeyword = '';
let selectedCategoryIds = [];
let currentSearchType = 'all';
let currentSort = 'relevance';
let currentPage = 1;
let totalResults = 0;
let categoriesData = [];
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
function fetchCategories() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const params = new URLSearchParams();
            params.set('search_type', currentSearchType);
            if (currentKeyword)
                params.set('q', currentKeyword);
            const response = yield fetch(`${API_BASE_URL}/books/categories?${params.toString()}`);
            const data = yield response.json();
            if (!data.success)
                return;
            categoriesData = data.data;
            updateFilterCounts(data.search_type_counts, data.total);
            renderCategories(data.data);
        }
        catch (error) {
            console.error('카테고리 조회 에러:', error);
        }
    });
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
function initCategoryListeners() {
    const categoryButtons = document.querySelectorAll('.category-main-btn');
    categoryButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const categoryId = parseInt(btn.getAttribute('data-category-id') || '0', 10);
            if (!categoryId)
                return;
            const existingIndex = selectedCategoryIds.indexOf(categoryId);
            if (existingIndex >= 0) {
                selectedCategoryIds.splice(existingIndex, 1);
                btn.classList.remove('active');
            }
            else {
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
        if (category.subcategories) {
            for (const sub of category.subcategories) {
                if (sub.id === id)
                    return sub.name;
            }
        }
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
function performSearch() {
    return __awaiter(this, void 0, void 0, function* () {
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
            const response = yield fetch(`${API_BASE_URL}/books/search?${params.toString()}`);
            const data = yield response.json();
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
                yield fetchCategories();
            }
            else {
                showNoResults();
                renderPagination(0);
            }
        }
        catch (error) {
            console.error('검색 에러:', error);
            hideLoadingAnimation();
            showNoResults();
            renderPagination(0);
        }
    });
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
    const html = books.map((book) => `
        <div class="book-card book-item" data-book-id="${book.id}">
            <div class="book-cover-wrapper">
                <img class="book-cover" src="${book.cover_image}" alt="${book.title}" onerror="this.src='https://via.placeholder.com/300x400?text=Book'">
            </div>
            <h3 class="book-title">${book.title}</h3>
            <p class="book-meta">${book.author} · ${book.publisher}</p>
            <div class="book-rating">
                <span class="stars">${createStars(book.rating)}</span>
                <span class="rating-score">${book.rating.toFixed(1)}</span>
            </div>
            <div class="book-price">
                <span class="price-current">${book.price.toLocaleString()}원</span>
            </div>
        </div>
    `).join('');
    resultsSection.innerHTML = html;
    initResultItemClick();
    highlightKeyword();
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
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= totalPages;
    prevBtn.onclick = () => {
        if (currentPage <= 1)
            return;
        currentPage -= 1;
        performSearch();
    };
    nextBtn.onclick = () => {
        if (currentPage >= totalPages)
            return;
        currentPage += 1;
        performSearch();
    };
    const maxVisible = 5;
    const startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    const endPage = Math.min(totalPages, startPage + maxVisible - 1);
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
    const bookItems = document.querySelectorAll('.book-item');
    bookItems.forEach((item) => {
        item.addEventListener('click', (e) => {
            if (e.target.tagName === 'BUTTON')
                return;
            const bookId = item.getAttribute('data-book-id');
            if (bookId) {
                window.location.href = `/book-detail.html?id=${bookId}`;
            }
        });
    });
}
// ==================== 검색어 하이라이트 ====================
function highlightKeyword() {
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
function initSearchPage() {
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
}
else {
    initSearchPage();
}
