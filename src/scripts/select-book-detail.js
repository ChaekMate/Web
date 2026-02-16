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
const DEFAULT_IMAGE = 'https://via.placeholder.com/420x600/e0e0e0/999999?text=No+Image';
function formatDate(input) {
    if (!input)
        return '-';
    return input.replace(/-/g, '.');
}
function resolveCategoryLabel(theme) {
    if (!theme)
        return '에세이';
    if (theme === 'work' || theme === 'growth' || theme === 'goals')
        return '경제/경영/자기계발';
    if (theme === 'healing')
        return '인문/사회/역사';
    return theme;
}
function getBookIdFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const id = Number(params.get('id') || '0');
    if (!id || Number.isNaN(id))
        return null;
    return id;
}
function renderBookDetail(book) {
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
    const imageEl = document.getElementById('bookImage');
    if (titleEl)
        titleEl.textContent = book.title || '제목 없음';
    if (breadcrumbTitleEl)
        breadcrumbTitleEl.textContent = book.title || '도서 상세';
    if (authorEl)
        authorEl.textContent = book.author || '저자 정보 없음';
    if (publisherEl)
        publisherEl.textContent = book.publisher || '출판사 정보 없음';
    if (categoryEl)
        categoryEl.textContent = resolveCategoryLabel(book.theme);
    if (descEl)
        descEl.textContent = book.description || '도서 설명이 없습니다.';
    if (priceEl)
        priceEl.textContent = `${(book.price || 0).toLocaleString()}원`;
    if (ratingEl)
        ratingEl.textContent = `★ ${(book.rating || 0).toFixed(1)}`;
    if (isbnEl)
        isbnEl.textContent = book.isbn || '-';
    if (dateEl)
        dateEl.textContent = formatDate(book.published_date);
    if (pageCountEl)
        pageCountEl.textContent = book.page_count ? `${book.page_count} pages` : '-';
    if (imageEl) {
        imageEl.src = book.cover_image || DEFAULT_IMAGE;
        imageEl.alt = book.title || '도서 표지';
        imageEl.onerror = () => {
            imageEl.src = DEFAULT_IMAGE;
        };
    }
}
function renderError(message) {
    const container = document.querySelector('.detail-main');
    if (!container)
        return;
    const errorEl = document.createElement('div');
    errorEl.className = 'error-message';
    errorEl.textContent = message;
    container.appendChild(errorEl);
}
function renderRelatedBooks(books) {
    const grid = document.getElementById('relatedGrid');
    if (!grid)
        return;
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
            const id = Number(card.getAttribute('data-book-id') || '0');
            if (!id)
                return;
            window.location.href = `/select-book-detail.html?id=${id}`;
        });
    });
}
function loadBookDetail(bookId) {
    return __awaiter(this, void 0, void 0, function* () {
        const response = yield fetch(`${API_BASE_URL}/books/${bookId}`);
        const result = yield response.json();
        if (!response.ok || !result.success || !result.data) {
            throw new Error('도서 상세 데이터를 불러오지 못했습니다.');
        }
        renderBookDetail(result.data);
    });
}
function loadRelatedBooks(bookId) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const response = yield fetch(`${API_BASE_URL}/books/${bookId}/related?limit=4`);
            const result = yield response.json();
            if (!response.ok || !result.success || !result.data) {
                return;
            }
            renderRelatedBooks(result.data);
        }
        catch (error) {
            console.error(error);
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
function initPageActions(bookId) {
    const backToListBtn = document.getElementById('backToListBtn');
    const selectThisBookBtn = document.getElementById('selectThisBookBtn');
    const goCompareBtn = document.getElementById('goCompareBtn');
    backToListBtn === null || backToListBtn === void 0 ? void 0 : backToListBtn.addEventListener('click', () => {
        window.location.href = '/all-book.html';
    });
    selectThisBookBtn === null || selectThisBookBtn === void 0 ? void 0 : selectThisBookBtn.addEventListener('click', () => {
        window.location.href = `/all-book.html?select=${bookId}`;
    });
    goCompareBtn === null || goCompareBtn === void 0 ? void 0 : goCompareBtn.addEventListener('click', () => {
        window.location.href = '/all-book.html';
    });
}
function initSelectBookDetailPage() {
    return __awaiter(this, void 0, void 0, function* () {
        initHeaderSearchBridge();
        const bookId = getBookIdFromQuery();
        if (!bookId) {
            renderError('잘못된 도서 접근입니다. 다시 선택해주세요.');
            return;
        }
        initPageActions(bookId);
        try {
            yield loadBookDetail(bookId);
            yield loadRelatedBooks(bookId);
        }
        catch (error) {
            console.error(error);
            renderError('도서 상세 정보를 불러오지 못했습니다.');
        }
    });
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initSelectBookDetailPage();
    });
}
else {
    initSelectBookDetailPage();
}
export {};
