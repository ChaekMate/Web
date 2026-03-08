const TASTE_API_BASE_URL = 'http://localhost:8000/api/v1';
const TASTE_PAGE_SIZE = 20;
const TASTE_MAX_SELECT_COUNT = 30;
const favoriteBookIds = new Set();
const dislikedBookIds = new Set();
const bookCache = new Map();
let currentPage = 1;
let totalPages = 1;
let totalCount = 0;
let currentKeyword = '';
let latestBooks = [];
let isSubmitting = false;
const getCurrentPathWithQuery = () => `${window.location.pathname}${window.location.search}`;
const getLoginRedirectUrl = () => `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
const getAccessToken = () => {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw)
        return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    if (!token)
        return null;
    if (localStorage.getItem('access_token') !== token) {
        localStorage.setItem('access_token', token);
    }
    if (localStorage.getItem('token') !== token) {
        localStorage.setItem('token', token);
    }
    return token;
};
const escapeHtml = (value) => {
    const div = document.createElement('div');
    div.textContent = value;
    return div.innerHTML;
};
const renderSelectedLists = () => {
    const favoriteList = document.getElementById('favoriteSelectedList');
    const dislikedList = document.getElementById('dislikedSelectedList');
    const favoriteCount = document.getElementById('favoriteCount');
    const dislikedCount = document.getElementById('dislikedCount');
    const saveBtn = document.getElementById('saveTasteProfileBtn');
    if (!favoriteList || !dislikedList || !favoriteCount || !dislikedCount || !saveBtn)
        return;
    const favoriteItems = Array.from(favoriteBookIds);
    const dislikedItems = Array.from(dislikedBookIds);
    favoriteCount.textContent = `${favoriteItems.length}권`;
    dislikedCount.textContent = `${dislikedItems.length}권`;
    favoriteList.innerHTML = favoriteItems.length
        ? favoriteItems.map((bookId) => {
            const book = bookCache.get(bookId);
            return `
        <span class="selected-chip favorite">
          ${escapeHtml((book === null || book === void 0 ? void 0 : book.title) || `도서 #${bookId}`)}
          <button type="button" data-remove-favorite="${bookId}" aria-label="삭제">✕</button>
        </span>
      `;
        }).join('')
        : '<span class="empty-chip">아직 선택한 책이 없습니다.</span>';
    dislikedList.innerHTML = dislikedItems.length
        ? dislikedItems.map((bookId) => {
            const book = bookCache.get(bookId);
            return `
        <span class="selected-chip disliked">
          ${escapeHtml((book === null || book === void 0 ? void 0 : book.title) || `도서 #${bookId}`)}
          <button type="button" data-remove-disliked="${bookId}" aria-label="삭제">✕</button>
        </span>
      `;
        }).join('')
        : '<span class="empty-chip">선택 사항입니다.</span>';
    favoriteList.querySelectorAll('[data-remove-favorite]').forEach((button) => {
        button.addEventListener('click', () => {
            const id = Number(button.getAttribute('data-remove-favorite') || 0);
            if (id > 0) {
                favoriteBookIds.delete(id);
                renderSelectedLists();
                renderBooksGrid(latestBooks);
            }
        });
    });
    dislikedList.querySelectorAll('[data-remove-disliked]').forEach((button) => {
        button.addEventListener('click', () => {
            const id = Number(button.getAttribute('data-remove-disliked') || 0);
            if (id > 0) {
                dislikedBookIds.delete(id);
                renderSelectedLists();
                renderBooksGrid(latestBooks);
            }
        });
    });
    saveBtn.disabled = isSubmitting || favoriteBookIds.size < 2;
};
const toggleFavorite = (bookId) => {
    if (favoriteBookIds.has(bookId)) {
        favoriteBookIds.delete(bookId);
    }
    else {
        if (favoriteBookIds.size >= TASTE_MAX_SELECT_COUNT) {
            alert(`감명 깊게 읽은 책은 최대 ${TASTE_MAX_SELECT_COUNT}권까지 선택할 수 있습니다.`);
            return;
        }
        favoriteBookIds.add(bookId);
        dislikedBookIds.delete(bookId);
    }
    renderSelectedLists();
    renderBooksGrid(latestBooks);
};
const toggleDisliked = (bookId) => {
    if (dislikedBookIds.has(bookId)) {
        dislikedBookIds.delete(bookId);
    }
    else {
        if (dislikedBookIds.size >= TASTE_MAX_SELECT_COUNT) {
            alert(`별로였던 책은 최대 ${TASTE_MAX_SELECT_COUNT}권까지 선택할 수 있습니다.`);
            return;
        }
        dislikedBookIds.add(bookId);
        favoriteBookIds.delete(bookId);
    }
    renderSelectedLists();
    renderBooksGrid(latestBooks);
};
const renderBooksGrid = (books) => {
    const grid = document.getElementById('tasteBookGrid');
    if (!grid)
        return;
    if (!books.length) {
        grid.innerHTML = '<p class="empty-chip">검색 결과가 없습니다.</p>';
        return;
    }
    grid.innerHTML = books.map((book) => {
        const safeTitle = escapeHtml(book.title || '');
        const safeAuthor = escapeHtml((book.author || '').replace(/\^/g, ', '));
        const imageUrl = escapeHtml(book.cover_image || 'https://via.placeholder.com/160x220/e9e9e9/777777?text=No+Image');
        return `
      <article class="book-card" data-book-id="${book.id}">
        <div class="book-cover-wrap">
          <img src="${imageUrl}" alt="${safeTitle}">
        </div>
        <h4 class="book-title">${safeTitle}</h4>
        <p class="book-author">${safeAuthor || '저자 미상'}</p>
        <div class="book-actions">
          <button
            type="button"
            class="book-icon-btn favorite-btn ${favoriteBookIds.has(book.id) ? 'active-favorite' : ''}"
            data-action="favorite"
            data-book-id="${book.id}"
            aria-label="감명 깊게 읽은 책으로 선택"
            title="감명 깊게 읽은 책"
          ><i class="fa-solid fa-thumbs-up"></i></button>
          <button
            type="button"
            class="book-icon-btn disliked-btn ${dislikedBookIds.has(book.id) ? 'active-disliked' : ''}"
            data-action="disliked"
            data-book-id="${book.id}"
            aria-label="별로였던 책으로 선택"
            title="별로였던 책"
          ><i class="fa-solid fa-thumbs-down"></i></button>
        </div>
      </article>
    `;
    }).join('');
    grid.querySelectorAll('button[data-action="favorite"]').forEach((button) => {
        button.addEventListener('click', () => {
            const id = Number(button.getAttribute('data-book-id') || 0);
            if (id > 0)
                toggleFavorite(id);
        });
    });
    grid.querySelectorAll('button[data-action="disliked"]').forEach((button) => {
        button.addEventListener('click', () => {
            const id = Number(button.getAttribute('data-book-id') || 0);
            if (id > 0)
                toggleDisliked(id);
        });
    });
};
const renderPaging = () => {
    const pageInfo = document.getElementById('pageInfo');
    const prevBtn = document.getElementById('prevPageBtn');
    const nextBtn = document.getElementById('nextPageBtn');
    const resultMeta = document.getElementById('resultMeta');
    if (pageInfo)
        pageInfo.textContent = `${currentPage} / ${totalPages}`;
    if (prevBtn)
        prevBtn.disabled = currentPage <= 1;
    if (nextBtn)
        nextBtn.disabled = currentPage >= totalPages;
    if (resultMeta) {
        resultMeta.textContent = totalCount > 0 ? `총 ${totalCount.toLocaleString()}권` : '검색 결과 없음';
    }
};
const fetchBooks = async (keyword, page) => {
    var _a, _b;
    const encodedKeyword = keyword.trim();
    const offset = (page - 1) * TASTE_PAGE_SIZE;
    let url = '';
    if (encodedKeyword) {
        url = `${TASTE_API_BASE_URL}/books/search?q=${encodeURIComponent(encodedKeyword)}&limit=${TASTE_PAGE_SIZE}&offset=${offset}`;
    }
    else {
        url = `${TASTE_API_BASE_URL}/books/new-books?sort=recent&page=${page}&limit=${TASTE_PAGE_SIZE}`;
    }
    const response = await fetch(url);
    const payload = await response.json().catch(() => ({ success: false }));
    if (!response.ok || !payload.success) {
        throw new Error('도서 목록을 불러오지 못했습니다.');
    }
    const books = payload.data || [];
    latestBooks = books;
    books.forEach((book) => {
        bookCache.set(book.id, book);
    });
    if (encodedKeyword) {
        totalCount = Number(payload.total || 0);
        totalPages = Math.max(1, Math.ceil(totalCount / TASTE_PAGE_SIZE));
    }
    else {
        totalCount = Number(((_a = payload.pagination) === null || _a === void 0 ? void 0 : _a.total) || books.length);
        totalPages = Math.max(1, Number(((_b = payload.pagination) === null || _b === void 0 ? void 0 : _b.total_pages) || 1));
    }
    renderBooksGrid(books);
    renderPaging();
};
const saveTasteProfile = async () => {
    var _a, _b;
    const token = getAccessToken();
    if (!token) {
        window.location.href = getLoginRedirectUrl();
        return;
    }
    if (favoriteBookIds.size < 2) {
        alert('감명 깊게 읽은 책은 최소 2권 이상 선택해주세요.');
        return;
    }
    const saveBtn = document.getElementById('saveTasteProfileBtn');
    const includeBehaviorSignals = (_b = (_a = document.getElementById('includeBehaviorSignals')) === null || _a === void 0 ? void 0 : _a.checked) !== null && _b !== void 0 ? _b : true;
    try {
        isSubmitting = true;
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = '저장 중...';
        }
        const response = await fetch(`${TASTE_API_BASE_URL}/recommendations/taste-profile/analyze`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                favorite_book_ids: Array.from(favoriteBookIds),
                avoided_book_ids: Array.from(dislikedBookIds),
                include_behavior_signals: includeBehaviorSignals,
            }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            const detail = payload === null || payload === void 0 ? void 0 : payload.detail;
            const errorMessage = typeof detail === 'string' ? detail : '독서 성향 저장에 실패했습니다.';
            throw new Error(errorMessage);
        }
        sessionStorage.removeItem('chaekmate_taste_prompt_after_login');
        alert('독서 성향이 저장되었습니다.');
        window.location.href = '/mypage.html#analysis';
    }
    catch (error) {
        console.error(error);
        alert(error instanceof Error ? error.message : '독서 성향 저장에 실패했습니다.');
    }
    finally {
        isSubmitting = false;
        if (saveBtn) {
            saveBtn.textContent = '독서 성향 저장하기';
        }
        renderSelectedLists();
    }
};
const preloadExistingTasteProfile = async () => {
    const token = getAccessToken();
    if (!token)
        return;
    try {
        const response = await fetch(`${TASTE_API_BASE_URL}/recommendations/taste-profile/me`, {
            cache: 'no-store',
            headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok)
            return;
        const payload = await response.json();
        if (!payload || !Array.isArray(payload.source_book_ids))
            return;
        payload.source_book_ids.slice(0, TASTE_MAX_SELECT_COUNT).forEach((bookId) => {
            if (typeof bookId === 'number' && bookId > 0) {
                favoriteBookIds.add(bookId);
            }
        });
        const detailFetches = Array.from(favoriteBookIds).map(async (bookId) => {
            const detailResponse = await fetch(`${TASTE_API_BASE_URL}/books/${bookId}`);
            if (!detailResponse.ok)
                return;
            const detailPayload = await detailResponse.json().catch(() => null);
            const bookData = detailPayload === null || detailPayload === void 0 ? void 0 : detailPayload.data;
            if (bookData === null || bookData === void 0 ? void 0 : bookData.id) {
                bookCache.set(bookData.id, bookData);
            }
        });
        await Promise.all(detailFetches);
    }
    catch (error) {
        console.warn('기존 취향 정보를 불러오지 못했습니다:', error);
    }
};
const initTasteProfileSetup = async () => {
    if (!getAccessToken()) {
        window.location.href = getLoginRedirectUrl();
        return;
    }
    const searchInput = document.getElementById('tasteSearchInput');
    const searchBtn = document.getElementById('tasteSearchBtn');
    const prevPageBtn = document.getElementById('prevPageBtn');
    const nextPageBtn = document.getElementById('nextPageBtn');
    const saveBtn = document.getElementById('saveTasteProfileBtn');
    const resetFavoriteBtn = document.getElementById('resetFavoriteBtn');
    const resetDislikedBtn = document.getElementById('resetDislikedBtn');
    await preloadExistingTasteProfile();
    renderSelectedLists();
    const runSearch = async () => {
        currentPage = 1;
        currentKeyword = ((searchInput === null || searchInput === void 0 ? void 0 : searchInput.value) || '').trim();
        await fetchBooks(currentKeyword, currentPage);
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', () => {
        void runSearch();
    });
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            void runSearch();
        }
    });
    prevPageBtn === null || prevPageBtn === void 0 ? void 0 : prevPageBtn.addEventListener('click', () => {
        if (currentPage <= 1)
            return;
        currentPage -= 1;
        void fetchBooks(currentKeyword, currentPage);
    });
    nextPageBtn === null || nextPageBtn === void 0 ? void 0 : nextPageBtn.addEventListener('click', () => {
        if (currentPage >= totalPages)
            return;
        currentPage += 1;
        void fetchBooks(currentKeyword, currentPage);
    });
    resetFavoriteBtn === null || resetFavoriteBtn === void 0 ? void 0 : resetFavoriteBtn.addEventListener('click', () => {
        if (!favoriteBookIds.size)
            return;
        favoriteBookIds.clear();
        renderSelectedLists();
        renderBooksGrid(latestBooks);
    });
    resetDislikedBtn === null || resetDislikedBtn === void 0 ? void 0 : resetDislikedBtn.addEventListener('click', () => {
        if (!dislikedBookIds.size)
            return;
        dislikedBookIds.clear();
        renderSelectedLists();
        renderBooksGrid(latestBooks);
    });
    saveBtn === null || saveBtn === void 0 ? void 0 : saveBtn.addEventListener('click', () => {
        void saveTasteProfile();
    });
    try {
        await fetchBooks('', 1);
    }
    catch (error) {
        console.error(error);
        const grid = document.getElementById('tasteBookGrid');
        if (grid) {
            grid.innerHTML = '<p class="empty-chip">도서 목록을 불러오는 중 문제가 발생했습니다.</p>';
        }
    }
};
document.addEventListener('DOMContentLoaded', () => {
    void initTasteProfileSetup();
});
export {};
