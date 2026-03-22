import { API_BASE_URL } from './runtime-config.js';

export {};

const PAGE_SIZE = 20;
const PAGE_GROUP_SIZE = 5;
const SELECTED_BOOKS_STORAGE_KEY = 'allBookSelectedIds';

const urlParams = new URLSearchParams(window.location.search);
const pageSource = (urlParams.get('source') || '').toLowerCase();
const isDiscussSource = pageSource === 'discuss';
const MAX_SELECTABLE = isDiscussSource ? 1 : 3;

type AllBookSort = 'recent' | 'popular' | 'review' | 'rating' | 'price-low' | 'price-high';
type AllBookCategory = 'all' | 'novel' | 'humanities' | 'economics' | 'science' | 'art' | 'essay';

interface BookSummary {
    id: number;
    title: string;
    author: string;
    publisher: string;
    isbn: string;
    cover_image: string;
    price: number;
    rating: number;
    description?: string;
    review_count?: number;
    theme?: string;
    category?: string;
}

interface AllBooksResponse {
    success: boolean;
    data: BookSummary[];
    pagination?: {
        total: number;
        page: number;
        limit: number;
        total_pages: number;
    };
}

interface BookDetailResponse {
    success: boolean;
    data: BookSummary;
}

let selectedBookIds: number[] = [];
let currentPage = 1;
let totalPages = 0;
let totalBooks = 0;
let booksOnPage: BookSummary[] = [];
const bookCache = new Map<number, BookSummary>();

function createStars(rating: number): string {
    const safeRating = Number.isFinite(rating) ? Math.max(0, Math.min(5, rating)) : 0;
    const filled = Math.floor(safeRating);
    const empty = 5 - filled;
    return new Array(filled + 1).join('★') + new Array(empty + 1).join('☆');
}

function renderPrice(value: number): string {
    if (Number.isFinite(value) && value > 0) {
        return `<span class="price-current">${value.toLocaleString()}원</span>`;
    }
    return '<span class="price-fallback">가격은 제휴 링크에서 확인</span>';
}

function normalizeText(value: unknown): string {
    return String(value ?? '').toLowerCase().trim();
}

function getFilterValues(): { keyword: string; category: AllBookCategory; sort: AllBookSort } {
    const keywordInput = document.getElementById('keywordInput') as HTMLInputElement | null;
    const themeFilter = document.getElementById('themeFilter') as HTMLSelectElement | null;
    const sortFilter = document.getElementById('sortFilter') as HTMLSelectElement | null;

    return {
        keyword: normalizeText(keywordInput?.value || ''),
        category: (themeFilter?.value || 'all') as AllBookCategory,
        sort: (sortFilter?.value || 'recent') as AllBookSort,
    };
}

function loadStoredSelectedBookIds(): number[] {
    if (isDiscussSource) return [];

    try {
        const raw = sessionStorage.getItem(SELECTED_BOOKS_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as number[];
        if (!Array.isArray(parsed)) return [];
        return parsed.filter((id) => typeof id === 'number' && id > 0);
    } catch (error) {
        console.error(error);
        return [];
    }
}

function persistSelectedBookIds(): void {
    if (isDiscussSource) return;

    try {
        sessionStorage.setItem(SELECTED_BOOKS_STORAGE_KEY, JSON.stringify(selectedBookIds));
    } catch (error) {
        console.error(error);
    }
}

async function fetchBookDetail(bookId: number): Promise<BookSummary | null> {
    try {
        const response = await fetch(`${API_BASE_URL}/books/${bookId}`);
        if (!response.ok) return null;
        const result = await response.json() as BookDetailResponse;
        if (!result.success || !result.data) return null;
        return result.data;
    } catch (error) {
        console.error(error);
        return null;
    }
}

async function hydrateSelectedBookCache(): Promise<void> {
    const missingIds = selectedBookIds.filter((id) => !bookCache.has(id));
    if (!missingIds.length) return;

    const resolved = await Promise.all(missingIds.map((id) => fetchBookDetail(id)));
    const validIds = new Set<number>();

    resolved.forEach((book) => {
        if (!book || !book.id) return;
        bookCache.set(book.id, book);
        validIds.add(book.id);
    });

    selectedBookIds = selectedBookIds.filter((id) => bookCache.has(id) || validIds.has(id)).slice(0, MAX_SELECTABLE);
    persistSelectedBookIds();
}

function buildDiscussBookPayload(book: BookSummary): string {
    return encodeURIComponent(JSON.stringify({
        id: book.id,
        title: book.title,
        author: book.author,
        publisher: book.publisher,
        cover_image: book.cover_image || '',
        description: book.description || '',
        price: Number.isFinite(Number(book.price)) ? Number(book.price) : 0,
        rating: Number.isFinite(Number(book.rating)) ? Number(book.rating) : 0,
        review_count: Number.isFinite(Number(book.review_count)) ? Number(book.review_count) : 0,
    }));
}

function moveToDiscussWithBook(bookId: number): void {
    const book = bookCache.get(bookId);
    if (!book) return;
    const payload = buildDiscussBookPayload(book);
    window.location.href = `/discuss.html?book_id=${book.id}&book=${payload}`;
}

function renderSelectedList(): void {
    const list = document.getElementById('selectedList');
    const compareBtn = document.getElementById('compareGoBtn') as HTMLButtonElement | null;
    if (!list || !compareBtn) return;

    if (!selectedBookIds.length) {
        list.innerHTML = `<span class="selected-empty">선택된 도서가 없습니다. (최대 ${MAX_SELECTABLE}권)</span>`;
    } else {
        list.innerHTML = selectedBookIds
            .map((id) => {
                const book = bookCache.get(id);
                const title = book?.title || `도서 #${id}`;
                return `
                    <span class="selected-item">
                        <span class="selected-title">${title}</span>
                        <button type="button" class="selected-remove-btn" data-book-id="${id}" aria-label="선택 해제">x</button>
                    </span>
                `;
            })
            .join('');

        list.querySelectorAll('.selected-remove-btn').forEach((button) => {
            button.addEventListener('click', (event) => {
                event.stopPropagation();
                const id = Number((event.currentTarget as HTMLElement).getAttribute('data-book-id') || '0');
                if (!id) return;
                selectedBookIds = selectedBookIds.filter((bookId) => bookId !== id);
                persistSelectedBookIds();
                renderSelectedList();
                syncSelectionButtons();
            });
        });
    }

    compareBtn.disabled = isDiscussSource ? true : selectedBookIds.length < 2;
}

function syncSelectionButtons(): void {
    document.querySelectorAll('.book-card').forEach((card) => {
        const bookId = Number((card as HTMLElement).getAttribute('data-book-id') || '0');
        const isSelected = selectedBookIds.indexOf(bookId) >= 0;
        card.classList.toggle('selected', isSelected);

        const button = card.querySelector('.book-select-btn') as HTMLButtonElement | null;
        if (button) {
            button.classList.toggle('selected', isSelected);
            button.textContent = isSelected ? '선택 취소' : '선택하기';
        }
    });
}

function toggleBookSelection(bookId: number): void {
    const existingIndex = selectedBookIds.indexOf(bookId);

    if (isDiscussSource) {
        if (existingIndex >= 0) {
            selectedBookIds = [];
            renderSelectedList();
            syncSelectionButtons();
            return;
        }
        selectedBookIds = [bookId];
        renderSelectedList();
        syncSelectionButtons();
        moveToDiscussWithBook(bookId);
        return;
    }

    if (existingIndex >= 0) {
        selectedBookIds.splice(existingIndex, 1);
    } else {
        if (selectedBookIds.length >= MAX_SELECTABLE) {
            alert(`도서는 최대 ${MAX_SELECTABLE}권까지 선택할 수 있습니다.`);
            return;
        }
        selectedBookIds.push(bookId);
    }

    persistSelectedBookIds();
    renderSelectedList();
    syncSelectionButtons();
}

function renderMeta(): void {
    const infoEl = document.getElementById('resultInfo');
    if (!infoEl) return;

    if (!totalBooks) {
        infoEl.textContent = '조건에 맞는 도서가 없습니다.';
        return;
    }
    infoEl.textContent = `${currentPage} / ${totalPages} 페이지 · 총 ${totalBooks.toLocaleString()}권`;
}

function renderBookGrid(): void {
    const grid = document.getElementById('bookGrid');
    if (!grid) return;

    if (!booksOnPage.length) {
        grid.innerHTML = '<p class="selected-empty">검색/필터 결과가 없습니다.</p>';
        return;
    }

    grid.innerHTML = booksOnPage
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
                    <p class="book-theme">${book.category || '-'}</p>
                    <h3 class="book-title">${book.title}</h3>
                    <p class="book-author">
                        <span class="book-author-label">저자</span>
                        <span class="book-author-name">${book.author || '-'}</span>
                    </p>
                    <p class="book-publisher">
                        <span class="book-publisher-label">출판사</span>
                        <span class="book-publisher-name">${book.publisher || '-'}</span>
                    </p>
                    <p class="book-rating">
                        <span class="stars">${createStars(book.rating)}</span>
                        <span class="rating-score">${Number.isFinite(book.rating) ? book.rating.toFixed(1) : '0.0'}</span>
                    </p>
                    <p class="book-price">${renderPrice(book.price)}</p>
                </article>
            `;
        })
        .join('');

    grid.querySelectorAll('.book-select-btn').forEach((button) => {
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            const target = event.currentTarget as HTMLElement;
            const id = Number(target.getAttribute('data-book-id') || '0');
            if (!id) return;
            toggleBookSelection(id);
        });
    });

    grid.querySelectorAll('.book-detail-btn').forEach((button) => {
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            const target = event.currentTarget as HTMLElement;
            const id = Number(target.getAttribute('data-book-id') || '0');
            if (!id) return;
            window.location.href = `/select-book-detail.html?id=${id}`;
        });
    });
}

function renderPagination(): void {
    const pagination = document.getElementById('pagination');
    if (!pagination) return;

    if (totalPages <= 1) {
        pagination.innerHTML = '';
        return;
    }

    const startPage = Math.floor((currentPage - 1) / PAGE_GROUP_SIZE) * PAGE_GROUP_SIZE + 1;
    const endPage = Math.min(totalPages, startPage + PAGE_GROUP_SIZE - 1);
    const prevGroupPage = Math.max(1, startPage - PAGE_GROUP_SIZE);
    const nextGroupPage = startPage + PAGE_GROUP_SIZE;

    let html = `<button class="page-btn" data-page="${prevGroupPage}" ${startPage === 1 ? 'disabled' : ''}>이전</button>`;
    for (let page = startPage; page <= endPage; page += 1) {
        html += `<button class="page-btn ${page === currentPage ? 'active' : ''}" data-page="${page}">${page}</button>`;
    }
    html += `<button class="page-btn" data-page="${nextGroupPage}" ${nextGroupPage > totalPages ? 'disabled' : ''}>다음</button>`;

    pagination.innerHTML = html;
    pagination.querySelectorAll('.page-btn').forEach((button) => {
        button.addEventListener('click', async () => {
            if ((button as HTMLButtonElement).disabled) return;
            const nextPage = Number((button as HTMLElement).getAttribute('data-page') || '1');
            if (Number.isNaN(nextPage) || nextPage < 1 || nextPage > totalPages) return;
            currentPage = nextPage;
            await loadBooksPage();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    });
}

function renderCurrentPage(): void {
    renderMeta();
    renderBookGrid();
    renderPagination();
}

async function loadBooksPage(): Promise<void> {
    const grid = document.getElementById('bookGrid');
    if (grid) {
        grid.innerHTML = '<p class="selected-empty">도서 목록을 불러오는 중입니다...</p>';
    }

    try {
        const { keyword, category, sort } = getFilterValues();
        const params = new URLSearchParams({
            page: String(currentPage),
            limit: String(PAGE_SIZE),
            sort,
            category,
        });
        if (keyword) params.set('q', keyword);

        const response = await fetch(`${API_BASE_URL}/books/all?${params.toString()}`);
        const result = await response.json() as AllBooksResponse;

        if (!response.ok || !result.success) {
            throw new Error('전체 도서 조회 실패');
        }

        booksOnPage = Array.isArray(result.data) ? result.data : [];
        booksOnPage.forEach((book) => {
            bookCache.set(book.id, book);
        });

        totalBooks = Number(result.pagination?.total || 0);
        totalPages = Number(result.pagination?.total_pages || 0);
        if (totalPages > 0 && currentPage > totalPages) {
            currentPage = totalPages;
            await loadBooksPage();
            return;
        }

        await hydrateSelectedBookCache();
        renderSelectedList();
        renderCurrentPage();
    } catch (error) {
        console.error(error);
        if (grid) {
            grid.innerHTML = '<p class="selected-empty">도서 목록을 불러오지 못했습니다.</p>';
        }
    }
}

async function applyFilters(): Promise<void> {
    currentPage = 1;
    await loadBooksPage();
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

function initPageActions(): void {
    const keywordInput = document.getElementById('keywordInput') as HTMLInputElement | null;
    const keywordSearchBtn = document.getElementById('keywordSearchBtn');
    const themeFilter = document.getElementById('themeFilter');
    const sortFilter = document.getElementById('sortFilter');
    const compareGoBtn = document.getElementById('compareGoBtn');
    const clearSelectionBtn = document.getElementById('clearSelectionBtn');
    const compareAction = document.querySelector('.compare-action') as HTMLElement | null;
    const heroCopy = document.querySelector('.hero-copy');

    if (isDiscussSource) {
        if (compareAction) compareAction.style.display = 'none';
        if (heroCopy) {
            heroCopy.textContent = '토론할 도서를 선택하면 선택 완료 없이 바로 책 토론 페이지로 이동합니다.';
        }
    }

    keywordSearchBtn?.addEventListener('click', () => {
        applyFilters();
    });
    keywordInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter') applyFilters();
    });

    themeFilter?.addEventListener('change', () => {
        applyFilters();
    });
    sortFilter?.addEventListener('change', () => {
        applyFilters();
    });

    clearSelectionBtn?.addEventListener('click', () => {
        selectedBookIds = [];
        persistSelectedBookIds();
        renderSelectedList();
        syncSelectionButtons();
    });

    compareGoBtn?.addEventListener('click', () => {
        if (isDiscussSource) {
            if (selectedBookIds.length >= 1) {
                moveToDiscussWithBook(selectedBookIds[0]);
            }
            return;
        }

        if (selectedBookIds.length < 2) {
            alert('최소 2권 이상 선택해주세요.');
            return;
        }
        const query = selectedBookIds.join(',');
        window.location.href = `/compare.html?ids=${encodeURIComponent(query)}`;
    });
}

async function initAllBookPage(): Promise<void> {
    initHeaderSearchBridge();
    initPageActions();

    selectedBookIds = loadStoredSelectedBookIds().slice(0, MAX_SELECTABLE);

    const preselectId = Number(urlParams.get('select') || '0');
    if (preselectId && selectedBookIds.indexOf(preselectId) < 0) {
        if (selectedBookIds.length >= MAX_SELECTABLE) {
            selectedBookIds = selectedBookIds.slice(1);
        }
        selectedBookIds.push(preselectId);
    }
    persistSelectedBookIds();

    await hydrateSelectedBookCache();
    renderSelectedList();
    await loadBooksPage();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initAllBookPage();
    });
} else {
    initAllBookPage();
}
