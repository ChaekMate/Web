export {};

const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const PAGE_SIZE = 20;
const PAGE_GROUP_SIZE = 5;
const SELECTED_BOOKS_STORAGE_KEY = 'allBookSelectedIds';
const urlParams = new URLSearchParams(window.location.search);
const pageSource = (urlParams.get('source') || '').toLowerCase();
const isDiscussSource = pageSource === 'discuss';
const MAX_SELECTABLE = isDiscussSource ? 1 : 3;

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
}

const categoryLabelMap: Record<string, string> = {
    novel: '소설/시/희곡',
    humanities: '인문/사회/역사',
    economics: '경제/경영/자기계발',
    science: '과학/기술',
    art: '예술/디자인',
    essay: '에세이',
};

let allBooks: BookSummary[] = [];
let filteredBooks: BookSummary[] = [];
let selectedBookIds: number[] = [];
let currentPage = 1;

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
    const book = allBooks.find((item) => item.id === bookId);
    if (!book) return;

    const payload = buildDiscussBookPayload(book);
    window.location.href = `/discuss.html?book_id=${book.id}&book=${payload}`;
}

function normalizeText(value: unknown): string {
    return String(value ?? '').toLowerCase().trim();
}

function toNumber(value: unknown, fallback = 0): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function hasAnyToken(raw: string, tokens: string[]): boolean {
    return tokens.some((token) => raw.includes(token));
}

function mapByRawCategory(raw: string): string | null {
    if (!raw) return null;

    if (hasAnyToken(raw, ['novel', 'fiction', 'poetry', '소설', '희곡', '시집', 'children', 'kid', '어린이', '아동'])) return 'novel';
    if (hasAnyToken(raw, ['humanities', 'history', 'social', 'society', '인문', '역사', '사회', '철학'])) return 'humanities';
    if (hasAnyToken(raw, ['economics', 'business', 'management', 'self-help', 'selfhelp', 'self-improvement', '경제', '경영', '자기계발'])) return 'economics';
    if (hasAnyToken(raw, ['science', 'technology', 'tech', '과학', '기술', '공학', 'it', 'ai'])) return 'science';
    if (hasAnyToken(raw, ['art', 'design', '예술', '디자인', '미술', '음악', '사진'])) return 'art';
    if (hasAnyToken(raw, ['essay', '에세이', '수필'])) return 'essay';

    return null;
}

function mapByTheme(raw: string): string | null {
    if (!raw) return null;

    if (hasAnyToken(raw, ['growth', 'work', 'goal', 'goals', 'career', 'success'])) return 'economics';
    if (hasAnyToken(raw, ['science', 'technology', 'tech', 'ai'])) return 'science';
    if (hasAnyToken(raw, ['art', 'design'])) return 'art';
    if (hasAnyToken(raw, ['human', 'history', 'society'])) return 'humanities';
    if (hasAnyToken(raw, ['healing', 'life', 'love', 'relation'])) return 'essay';

    return null;
}

function resolveCategoryKey(book: BookSummary): string {
    const categoryRaw = normalizeText(book.category);
    const themeRaw = normalizeText(book.theme);

    return mapByRawCategory(categoryRaw) || mapByTheme(themeRaw) || 'essay';
}

function getCategoryLabel(book: BookSummary): string {
    const key = resolveCategoryKey(book);
    return categoryLabelMap[key] || '에세이';
}

function getSelectedElements() {
    return {
        list: document.getElementById('selectedList'),
        compareBtn: document.getElementById('compareGoBtn') as HTMLButtonElement | null,
        clearBtn: document.getElementById('clearSelectionBtn') as HTMLButtonElement | null,
    };
}

function renderSelectedList(): void {
    const { list, compareBtn } = getSelectedElements();
    if (!list || !compareBtn) return;

    if (selectedBookIds.length === 0) {
        list.innerHTML = `<span class="selected-empty">선택된 도서가 없습니다. (최대 ${MAX_SELECTABLE}권)</span>`;
    } else {
        const html = selectedBookIds
            .map((id) => {
                const book = allBooks.find((item) => item.id === id);
                if (!book) return '';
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
                const id = Number((event.currentTarget as HTMLElement).getAttribute('data-book-id') || '0');
                if (!id) return;
                selectedBookIds = selectedBookIds.filter((bookId) => bookId !== id);
                persistSelectedBookIds();
                renderSelectedList();
                syncSelectionButtons();
            });
        });
    }

    if (isDiscussSource) {
        compareBtn.disabled = true;
    } else {
        compareBtn.disabled = selectedBookIds.length < 2;
    }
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

function getFilterValues() {
    const keywordInput = document.getElementById('keywordInput') as HTMLInputElement | null;
    const themeFilter = document.getElementById('themeFilter') as HTMLSelectElement | null;
    const sortFilter = document.getElementById('sortFilter') as HTMLSelectElement | null;

    return {
        keyword: normalizeText(keywordInput?.value || ''),
        theme: themeFilter?.value || 'all',
        sort: sortFilter?.value || 'recent',
    };
}

function applyFilters(): void {
    const { keyword, theme, sort } = getFilterValues();

    filteredBooks = allBooks.filter((book) => {
        const matchesKeyword =
            !keyword ||
            normalizeText(book.title).includes(keyword) ||
            normalizeText(book.author).includes(keyword) ||
            normalizeText(book.publisher).includes(keyword);

        const bookCategory = resolveCategoryKey(book);
        const matchesTheme = theme === 'all' || bookCategory === theme;

        return matchesKeyword && matchesTheme;
    });

    if (sort === 'recent') {
        filteredBooks.sort((a, b) => b.id - a.id);
    } else if (sort === 'rating') {
        filteredBooks.sort((a, b) => toNumber(b.rating) - toNumber(a.rating));
    } else if (sort === 'price-low') {
        filteredBooks.sort((a, b) => toNumber(a.price) - toNumber(b.price));
    } else if (sort === 'price-high') {
        filteredBooks.sort((a, b) => toNumber(b.price) - toNumber(a.price));
    }

    currentPage = 1;
    renderCurrentPage();
}

function renderMeta(): void {
    const infoEl = document.getElementById('resultInfo');
    if (!infoEl) return;

    if (filteredBooks.length === 0) {
        infoEl.textContent = '조건에 맞는 도서가 없습니다.';
        return;
    }

    const totalPages = Math.ceil(filteredBooks.length / PAGE_SIZE);
    infoEl.textContent = `${currentPage} / ${totalPages} 페이지`;
}

function renderBookGrid(): void {
    const grid = document.getElementById('bookGrid');
    if (!grid) return;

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

    const totalPages = Math.ceil(filteredBooks.length / PAGE_SIZE);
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
        button.addEventListener('click', () => {
            if ((button as HTMLButtonElement).disabled) return;
            const nextPage = Number((button as HTMLElement).getAttribute('data-page') || '1');
            if (Number.isNaN(nextPage)) return;
            currentPage = nextPage;
            renderCurrentPage();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    });
}

function renderCurrentPage(): void {
    renderMeta();
    renderBookGrid();
    renderPagination();
}

async function loadAllBooks(): Promise<void> {
    const grid = document.getElementById('bookGrid');
    if (grid) {
        grid.innerHTML = '<p class="selected-empty">도서 목록을 불러오는 중입니다...</p>';
    }

    try {
        const response = await fetch(`${API_BASE_URL}/books/all`);
        const result: AllBooksResponse = await response.json();

        if (!response.ok || !result.success) {
            throw new Error('전체 도서 조회 실패');
        }

        allBooks = result.data || [];
        filteredBooks = [...allBooks].sort((a, b) => b.id - a.id);

        selectedBookIds = loadStoredSelectedBookIds()
            .filter((id) => allBooks.some((book) => book.id === id))
            .slice(0, MAX_SELECTABLE);

        const preselectId = Number(urlParams.get('select') || '0');
        if (preselectId && selectedBookIds.indexOf(preselectId) < 0 && allBooks.some((book) => book.id === preselectId)) {
            if (selectedBookIds.length >= MAX_SELECTABLE) {
                selectedBookIds = selectedBookIds.slice(1);
            }
            selectedBookIds.push(preselectId);
        }
        persistSelectedBookIds();

        renderSelectedList();
        renderCurrentPage();
    } catch (error) {
        console.error(error);
        if (grid) {
            grid.innerHTML = '<p class="selected-empty">도서 목록을 불러오지 못했습니다.</p>';
        }
    }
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

    keywordSearchBtn?.addEventListener('click', applyFilters);
    keywordInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter') applyFilters();
    });

    themeFilter?.addEventListener('change', applyFilters);
    sortFilter?.addEventListener('change', applyFilters);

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

function initAllBookPage(): void {
    initHeaderSearchBridge();
    initPageActions();
    loadAllBooks();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllBookPage);
} else {
    initAllBookPage();
}
