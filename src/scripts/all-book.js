var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const PAGE_SIZE = 20;
const SELECTED_BOOKS_STORAGE_KEY = 'allBookSelectedIds';
const categoryLabelMap = {
    novel: '소설/시/희곡',
    humanities: '인문/사회/역사',
    economics: '경제/경영/자기계발',
    science: '과학/기술',
    art: '예술/디자인',
    essay: '에세이',
};
let allBooks = [];
let filteredBooks = [];
let selectedBookIds = [];
let currentPage = 1;
function loadStoredSelectedBookIds() {
    try {
        const raw = sessionStorage.getItem(SELECTED_BOOKS_STORAGE_KEY);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed))
            return [];
        return parsed.filter((id) => typeof id === 'number' && id > 0);
    }
    catch (error) {
        console.error(error);
        return [];
    }
}
function persistSelectedBookIds() {
    try {
        sessionStorage.setItem(SELECTED_BOOKS_STORAGE_KEY, JSON.stringify(selectedBookIds));
    }
    catch (error) {
        console.error(error);
    }
}
function normalizeText(value) {
    return value.toLowerCase().trim();
}
function resolveCategoryKey(book) {
    const raw = normalizeText(`${book.category || ''} ${book.theme || ''}`);
    if (!raw)
        return 'essay';
    if (raw.indexOf('novel') >= 0 ||
        raw.indexOf('fiction') >= 0 ||
        raw.indexOf('poetry') >= 0 ||
        raw.indexOf('소설') >= 0 ||
        raw.indexOf('시') >= 0 ||
        raw.indexOf('희곡') >= 0) {
        return 'novel';
    }
    if (raw.indexOf('humanities') >= 0 ||
        raw.indexOf('history') >= 0 ||
        raw.indexOf('social') >= 0 ||
        raw.indexOf('society') >= 0 ||
        raw.indexOf('인문') >= 0 ||
        raw.indexOf('역사') >= 0 ||
        raw.indexOf('사회') >= 0) {
        return 'humanities';
    }
    if (raw.indexOf('economics') >= 0 ||
        raw.indexOf('business') >= 0 ||
        raw.indexOf('management') >= 0 ||
        raw.indexOf('self-help') >= 0 ||
        raw.indexOf('selfhelp') >= 0 ||
        raw.indexOf('경제') >= 0 ||
        raw.indexOf('경영') >= 0 ||
        raw.indexOf('자기계발') >= 0 ||
        raw.indexOf('work') >= 0 ||
        raw.indexOf('growth') >= 0 ||
        raw.indexOf('goals') >= 0) {
        return 'economics';
    }
    if (raw.indexOf('science') >= 0 ||
        raw.indexOf('technology') >= 0 ||
        raw.indexOf('tech') >= 0 ||
        raw.indexOf('과학') >= 0 ||
        raw.indexOf('기술') >= 0) {
        return 'science';
    }
    if (raw.indexOf('art') >= 0 ||
        raw.indexOf('design') >= 0 ||
        raw.indexOf('예술') >= 0 ||
        raw.indexOf('디자인') >= 0) {
        return 'art';
    }
    return 'essay';
}
function getCategoryLabel(book) {
    const key = resolveCategoryKey(book);
    return categoryLabelMap[key] || '에세이';
}
function getSelectedElements() {
    return {
        list: document.getElementById('selectedList'),
        compareBtn: document.getElementById('compareGoBtn'),
        clearBtn: document.getElementById('clearSelectionBtn'),
    };
}
function renderSelectedList() {
    const { list, compareBtn } = getSelectedElements();
    if (!list || !compareBtn)
        return;
    if (selectedBookIds.length === 0) {
        list.innerHTML = '<span class="selected-empty">선택된 도서가 없습니다. (최대 3권)</span>';
    }
    else {
        const html = selectedBookIds
            .map((id) => {
            const book = allBooks.find((item) => item.id === id);
            if (!book)
                return '';
            return `
                    <span class="selected-item">
                        <span class="selected-title">${book.title}</span>
                        <button type="button" class="selected-remove-btn" data-book-id="${id}" aria-label="선택 해제">x</button>
                    </span>
                `;
        })
            .join('');
        list.innerHTML = html;
        list.querySelectorAll('.selected-remove-btn').forEach((button) => {
            button.addEventListener('click', (event) => {
                event.stopPropagation();
                const id = Number(event.currentTarget.getAttribute('data-book-id') || '0');
                if (!id)
                    return;
                selectedBookIds = selectedBookIds.filter((bookId) => bookId !== id);
                persistSelectedBookIds();
                renderSelectedList();
                syncSelectionButtons();
            });
        });
    }
    compareBtn.disabled = selectedBookIds.length < 2;
}
function syncSelectionButtons() {
    document.querySelectorAll('.book-card').forEach((card) => {
        const bookId = Number(card.getAttribute('data-book-id') || '0');
        const isSelected = selectedBookIds.indexOf(bookId) >= 0;
        card.classList.toggle('selected', isSelected);
        const button = card.querySelector('.book-select-btn');
        if (button) {
            button.classList.toggle('selected', isSelected);
            button.textContent = isSelected ? '선택 취소' : '선택하기';
        }
    });
}
function toggleBookSelection(bookId) {
    const existingIndex = selectedBookIds.indexOf(bookId);
    if (existingIndex >= 0) {
        selectedBookIds.splice(existingIndex, 1);
    }
    else {
        if (selectedBookIds.length >= 3) {
            alert('도서는 최대 3권까지 선택할 수 있습니다.');
            return;
        }
        selectedBookIds.push(bookId);
    }
    persistSelectedBookIds();
    renderSelectedList();
    syncSelectionButtons();
}
function getFilterValues() {
    const keywordInput = document.getElementById('keywordInput');
    const themeFilter = document.getElementById('themeFilter');
    const sortFilter = document.getElementById('sortFilter');
    return {
        keyword: normalizeText((keywordInput === null || keywordInput === void 0 ? void 0 : keywordInput.value) || ''),
        theme: (themeFilter === null || themeFilter === void 0 ? void 0 : themeFilter.value) || 'all',
        sort: (sortFilter === null || sortFilter === void 0 ? void 0 : sortFilter.value) || 'recent',
    };
}
function applyFilters() {
    const { keyword, theme, sort } = getFilterValues();
    filteredBooks = allBooks.filter((book) => {
        const matchesKeyword = !keyword ||
            normalizeText(book.title).includes(keyword) ||
            normalizeText(book.author).includes(keyword) ||
            normalizeText(book.publisher).includes(keyword);
        const bookCategory = resolveCategoryKey(book);
        const matchesTheme = theme === 'all' || bookCategory === theme;
        return matchesKeyword && matchesTheme;
    });
    if (sort === 'recent') {
        filteredBooks.sort((a, b) => b.id - a.id);
    }
    else if (sort === 'rating') {
        filteredBooks.sort((a, b) => b.rating - a.rating);
    }
    else if (sort === 'price-low') {
        filteredBooks.sort((a, b) => a.price - b.price);
    }
    else if (sort === 'price-high') {
        filteredBooks.sort((a, b) => b.price - a.price);
    }
    currentPage = 1;
    renderCurrentPage();
}
function renderMeta() {
    const infoEl = document.getElementById('resultInfo');
    if (!infoEl)
        return;
    if (filteredBooks.length === 0) {
        infoEl.textContent = '조건에 맞는 도서가 없습니다.';
        return;
    }
    const totalPages = Math.ceil(filteredBooks.length / PAGE_SIZE);
    infoEl.textContent = `${currentPage} / ${totalPages} 페이지`;
}
function renderBookGrid() {
    const grid = document.getElementById('bookGrid');
    if (!grid)
        return;
    if (filteredBooks.length === 0) {
        grid.innerHTML = '<p class="selected-empty">검색/필터 결과가 없습니다.</p>';
        return;
    }
    const start = (currentPage - 1) * PAGE_SIZE;
    const end = start + PAGE_SIZE;
    const pageBooks = filteredBooks.slice(start, end);
    grid.innerHTML = pageBooks
        .map((book) => {
        const isSelected = selectedBookIds.indexOf(book.id) >= 0;
        return `
                <article class="book-card ${isSelected ? 'selected' : ''}" data-book-id="${book.id}">
                    <div class="book-cover">
                        <img src="${book.cover_image}" alt="${book.title}">
                        <div class="book-action-group">
                            <button type="button" class="book-select-btn ${isSelected ? 'selected' : ''}" data-book-id="${book.id}">
                                ${isSelected ? '선택 취소' : '선택하기'}
                            </button>
                            <button type="button" class="book-detail-btn" data-book-id="${book.id}">
                                상세보기
                            </button>
                        </div>
                    </div>
                    <p class="book-theme">${getCategoryLabel(book)}</p>
                    <h3 class="book-title">${book.title}</h3>
                    <p class="book-author">${book.author}</p>
                    <p class="book-publisher">${book.publisher}</p>
                </article>
            `;
    })
        .join('');
    grid.querySelectorAll('.book-select-btn').forEach((button) => {
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            const target = event.currentTarget;
            const id = Number(target.getAttribute('data-book-id') || '0');
            if (!id)
                return;
            toggleBookSelection(id);
        });
    });
    grid.querySelectorAll('.book-detail-btn').forEach((button) => {
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            const target = event.currentTarget;
            const id = Number(target.getAttribute('data-book-id') || '0');
            if (!id)
                return;
            window.location.href = `/select-book-detail.html?id=${id}`;
        });
    });
}
function renderPagination() {
    const pagination = document.getElementById('pagination');
    if (!pagination)
        return;
    const totalPages = Math.ceil(filteredBooks.length / PAGE_SIZE);
    if (totalPages <= 1) {
        pagination.innerHTML = '';
        return;
    }
    let html = `<button class="page-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>이전</button>`;
    const startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, currentPage + 2);
    for (let page = startPage; page <= endPage; page += 1) {
        html += `<button class="page-btn ${page === currentPage ? 'active' : ''}" data-page="${page}">${page}</button>`;
    }
    html += `<button class="page-btn" data-page="${currentPage + 1}" ${currentPage === totalPages ? 'disabled' : ''}>다음</button>`;
    pagination.innerHTML = html;
    pagination.querySelectorAll('.page-btn').forEach((button) => {
        button.addEventListener('click', () => {
            if (button.disabled)
                return;
            const nextPage = Number(button.getAttribute('data-page') || '1');
            if (Number.isNaN(nextPage))
                return;
            currentPage = nextPage;
            renderCurrentPage();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    });
}
function renderCurrentPage() {
    renderMeta();
    renderBookGrid();
    renderPagination();
}
function loadAllBooks() {
    return __awaiter(this, void 0, void 0, function* () {
        const grid = document.getElementById('bookGrid');
        if (grid) {
            grid.innerHTML = '<p class="selected-empty">도서 목록을 불러오는 중입니다...</p>';
        }
        try {
            const response = yield fetch(`${API_BASE_URL}/books/all`);
            const result = yield response.json();
            if (!response.ok || !result.success) {
                throw new Error('전체 도서 조회 실패');
            }
            allBooks = result.data || [];
            filteredBooks = [...allBooks].sort((a, b) => b.id - a.id);
            selectedBookIds = loadStoredSelectedBookIds()
                .filter((id) => allBooks.some((book) => book.id === id))
                .slice(0, 3);
            const preselectId = Number(new URLSearchParams(window.location.search).get('select') || '0');
            if (preselectId && selectedBookIds.indexOf(preselectId) < 0 && allBooks.some((book) => book.id === preselectId)) {
                if (selectedBookIds.length >= 3) {
                    selectedBookIds = selectedBookIds.slice(1);
                }
                selectedBookIds.push(preselectId);
            }
            persistSelectedBookIds();
            renderSelectedList();
            renderCurrentPage();
        }
        catch (error) {
            console.error(error);
            if (grid) {
                grid.innerHTML = '<p class="selected-empty">도서 목록을 불러오지 못했습니다.</p>';
            }
        }
    });
}
function initHeaderSearchBridge() {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput === null || searchInput === void 0 ? void 0 : searchInput.value.trim();
        if (!keyword)
            return;
        window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleSearch);
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter')
            handleSearch();
    });
}
function initPageActions() {
    const keywordInput = document.getElementById('keywordInput');
    const keywordSearchBtn = document.getElementById('keywordSearchBtn');
    const themeFilter = document.getElementById('themeFilter');
    const sortFilter = document.getElementById('sortFilter');
    const compareGoBtn = document.getElementById('compareGoBtn');
    const clearSelectionBtn = document.getElementById('clearSelectionBtn');
    keywordSearchBtn === null || keywordSearchBtn === void 0 ? void 0 : keywordSearchBtn.addEventListener('click', applyFilters);
    keywordInput === null || keywordInput === void 0 ? void 0 : keywordInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter')
            applyFilters();
    });
    themeFilter === null || themeFilter === void 0 ? void 0 : themeFilter.addEventListener('change', applyFilters);
    sortFilter === null || sortFilter === void 0 ? void 0 : sortFilter.addEventListener('change', applyFilters);
    clearSelectionBtn === null || clearSelectionBtn === void 0 ? void 0 : clearSelectionBtn.addEventListener('click', () => {
        selectedBookIds = [];
        persistSelectedBookIds();
        renderSelectedList();
        syncSelectionButtons();
    });
    compareGoBtn === null || compareGoBtn === void 0 ? void 0 : compareGoBtn.addEventListener('click', () => {
        if (selectedBookIds.length < 2) {
            alert('최소 2권 이상 선택해주세요.');
            return;
        }
        const query = selectedBookIds.join(',');
        window.location.href = `/compare.html?ids=${encodeURIComponent(query)}`;
    });
}
function initAllBookPage() {
    initHeaderSearchBridge();
    initPageActions();
    loadAllBooks();
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllBookPage);
}
else {
    initAllBookPage();
}
export {};
