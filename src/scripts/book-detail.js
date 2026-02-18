console.log('📖 ChaekMate Book Detail 로드 완료!');
const BOOK_DETAIL_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const BOOK_DETAIL_WISHLIST_CACHE_KEY = 'wishlist_book_ids';
// ✨ 전역 변수로 현재 도서 정보 저장
let currentBook = null;
let currentWishlistItemId = null;
let isWishlistActive = false;
function getCachedWishlistBookIds() {
    try {
        const raw = localStorage.getItem(BOOK_DETAIL_WISHLIST_CACHE_KEY);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed))
            return [];
        return parsed.filter(id => Number.isInteger(id));
    }
    catch (error) {
        console.warn('위시리스트 캐시 파싱 실패:', error);
        return [];
    }
}
function setCachedWishlistState(bookId, active) {
    const ids = new Set(getCachedWishlistBookIds());
    if (active) {
        ids.add(bookId);
    }
    else {
        ids.delete(bookId);
    }
    localStorage.setItem(BOOK_DETAIL_WISHLIST_CACHE_KEY, JSON.stringify(Array.from(ids)));
}
// URL에서 책 ID 가져오기
function getBookIdFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id');
}
// 책 데이터 로드 및 렌더링
async function loadBookData() {
    const bookId = getBookIdFromUrl();
    if (!bookId) {
        console.error('책 ID가 없습니다.');
        alert('잘못된 접근입니다.');
        window.location.href = '/home.html';
        return;
    }
    console.log('책 ID:', bookId);
    try {
        const response = await fetch(`${BOOK_DETAIL_API_BASE_URL}/books/${bookId}`);
        const data = await response.json();
        if (data.success && data.data) {
            renderBookData(data.data);
        }
        else {
            throw new Error('도서 정보를 불러올 수 없습니다.');
        }
    }
    catch (error) {
        console.error('책 데이터 로드 에러:', error);
        alert('도서 정보를 불러오는 중 오류가 발생했습니다.');
        window.location.href = '/home.html';
    }
}
// 책 데이터 렌더링
function renderBookData(book) {
    currentBook = book;
    // 로딩 숨기기, 메인 섹션 표시
    const loadingState = document.getElementById('loadingState');
    const bookMainSection = document.getElementById('bookMainSection');
    if (loadingState)
        loadingState.style.display = 'none';
    if (bookMainSection)
        bookMainSection.style.display = 'grid';
    // 이미지 (CORS 에러 방지)
    const bookCover = document.getElementById('bookCover');
    if (bookCover) {
        bookCover.src = book.cover_image;
        bookCover.onerror = () => {
            bookCover.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='350' height='500'%3E%3Crect fill='%23ddd' width='350' height='500'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%23999' font-size='20'%3E이미지 없음%3C/text%3E%3C/svg%3E";
        };
    }
    // 기본 정보
    const bookTitle = document.getElementById('bookTitle');
    if (bookTitle)
        bookTitle.textContent = book.title;
    const bookAuthor = document.getElementById('bookAuthor');
    if (bookAuthor)
        bookAuthor.textContent = `${book.author} 저`;
    // 출판 정보
    const publisher = document.getElementById('publisher');
    if (publisher)
        publisher.textContent = book.publisher;
    const publishDate = document.getElementById('publishDate');
    if (publishDate)
        publishDate.textContent = book.published_date;
    const isbn = document.getElementById('isbn');
    if (isbn)
        isbn.textContent = book.isbn;
    // 평점
    const ratingScore = document.getElementById('ratingScore');
    if (ratingScore)
        ratingScore.textContent = book.rating.toFixed(1);
    const ratingStars = document.getElementById('ratingStars');
    if (ratingStars) {
        const fullStars = Math.floor(book.rating);
        const emptyStars = 5 - fullStars;
        ratingStars.textContent = '★'.repeat(fullStars) + '☆'.repeat(emptyStars);
    }
    // 가격 (정가만 표시)
    const finalPrice = document.getElementById('finalPrice');
    const priceText = `${book.price.toLocaleString()}원`;
    if (finalPrice)
        finalPrice.textContent = priceText;
    const bottomBarPrice = document.getElementById('bottomBarPrice');
    if (bottomBarPrice)
        bottomBarPrice.textContent = priceText;
    const bottomActionBar = document.getElementById('bottomActionBar');
    if (bottomActionBar)
        bottomActionBar.style.display = 'block';
    // 설명
    const bookDescription = document.getElementById('bookDescription');
    if (bookDescription) {
        const description = book.description || '';
        bookDescription.innerHTML = description
            ? `<p>${description}</p>`
            : '<p>도서 설명이 없습니다.</p>';
    }
    // 페이지 타이틀
    document.title = `${book.title} - ChaekMate`;
    // 강제 새로고침 직후에도 상태가 유지되도록 캐시 상태를 먼저 반영
    const cachedIds = getCachedWishlistBookIds();
    setWishlistUIState(cachedIds.includes(book.id));
    syncWishlistState().catch(error => {
        console.error('위시리스트 상태 동기화 실패:', error);
    });
    console.log('✅ 책 데이터 렌더링 완료');
}
// 로그인 체크
function checkLoginStatus() {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    return !!token;
}
function getAccessToken() {
    return localStorage.getItem('access_token') || localStorage.getItem('token');
}
function getLoginRedirectUrl() {
    const redirectPath = `${window.location.pathname}${window.location.search}`;
    return `/login.html?redirect=${encodeURIComponent(redirectPath)}`;
}
function redirectToLoginWithMessage(message = '로그인 후 이용 가능한 기능입니다. 로그인해주세요.') {
    alert(message);
    window.location.href = getLoginRedirectUrl();
}
function setWishlistUIState(active) {
    const wishlistBtn = document.getElementById('wishlistBtn');
    isWishlistActive = active;
    if (wishlistBtn) {
        wishlistBtn.classList.toggle('active', active);
        const heart = wishlistBtn.querySelector('.heart');
        if (heart) {
            heart.textContent = active ? '♥' : '♡';
        }
    }
}
function promptWishlistNavigation(message) {
    const shouldMove = confirm(`${message}\n\n위시리스트를 확인하시겠습니까?`);
    if (shouldMove) {
        window.location.href = '/wishlist.html';
    }
}
async function addCurrentBookToWishlist() {
    if (!checkLoginStatus()) {
        redirectToLoginWithMessage();
        return false;
    }
    if (!currentBook) {
        alert('도서 정보를 불러오는 중입니다. 잠시 후 다시 시도해주세요.');
        return false;
    }
    const token = getAccessToken();
    if (!token) {
        redirectToLoginWithMessage();
        return false;
    }
    try {
        const response = await fetch(`${BOOK_DETAIL_API_BASE_URL}/wishlist`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ book_id: currentBook.id })
        });
        if (response.ok) {
            const result = await response.json();
            currentWishlistItemId = (result === null || result === void 0 ? void 0 : result.data) && typeof result.data.id === 'number' ? result.data.id : null;
            setWishlistUIState(true);
            setCachedWishlistState(currentBook.id, true);
            promptWishlistNavigation(`"${currentBook.title}"이(가) 위시리스트에 추가되었습니다.`);
            return true;
        }
        if (response.status === 400) {
            const wishlistItemId = await fetchWishlistItemIdByBookId(currentBook.id, token);
            currentWishlistItemId = wishlistItemId;
            setWishlistUIState(true);
            setCachedWishlistState(currentBook.id, true);
            promptWishlistNavigation('이미 위시리스트에 담긴 도서입니다.');
            return true;
        }
        if (response.status === 401 || response.status === 403) {
            redirectToLoginWithMessage();
            return false;
        }
        throw new Error(`위시리스트 저장 실패 (${response.status})`);
    }
    catch (error) {
        console.error('위시리스트 저장 실패:', error);
        alert('위시리스트 저장 중 오류가 발생했습니다.');
        return false;
    }
}
async function fetchWishlistItemIdByBookId(bookId, token) {
    try {
        const response = await fetch(`${BOOK_DETAIL_API_BASE_URL}/wishlist`, {
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        if (!response.ok) {
            return null;
        }
        const result = await response.json();
        const items = Array.isArray(result === null || result === void 0 ? void 0 : result.items) ? result.items : [];
        const found = items.find((item) => item.book_id === bookId);
        return (found === null || found === void 0 ? void 0 : found.id) || null;
    }
    catch (error) {
        console.error('위시리스트 ID 조회 실패:', error);
        return null;
    }
}
async function syncWishlistState() {
    if (!currentBook)
        return;
    if (!checkLoginStatus()) {
        currentWishlistItemId = null;
        setWishlistUIState(false);
        return;
    }
    const token = getAccessToken();
    if (!token) {
        currentWishlistItemId = null;
        setWishlistUIState(false);
        return;
    }
    const wishlistItemId = await fetchWishlistItemIdByBookId(currentBook.id, token);
    currentWishlistItemId = wishlistItemId;
    const active = !!wishlistItemId;
    setWishlistUIState(active);
    setCachedWishlistState(currentBook.id, active);
}
async function removeCurrentBookFromWishlist() {
    if (!checkLoginStatus()) {
        redirectToLoginWithMessage();
        return false;
    }
    if (!currentBook) {
        alert('도서 정보를 불러오는 중입니다. 잠시 후 다시 시도해주세요.');
        return false;
    }
    const token = getAccessToken();
    if (!token) {
        redirectToLoginWithMessage();
        return false;
    }
    let wishlistId = currentWishlistItemId;
    if (!wishlistId) {
        wishlistId = await fetchWishlistItemIdByBookId(currentBook.id, token);
        currentWishlistItemId = wishlistId;
    }
    if (!wishlistId) {
        setWishlistUIState(false);
        alert('이미 위시리스트에서 제거된 상태입니다.');
        return true;
    }
    try {
        const response = await fetch(`${BOOK_DETAIL_API_BASE_URL}/wishlist/${wishlistId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        if (response.ok || response.status === 404) {
            currentWishlistItemId = null;
            setWishlistUIState(false);
            setCachedWishlistState(currentBook.id, false);
            alert('위시리스트에서 삭제되었습니다.');
            return true;
        }
        if (response.status === 401 || response.status === 403) {
            redirectToLoginWithMessage();
            return false;
        }
        throw new Error(`위시리스트 삭제 실패 (${response.status})`);
    }
    catch (error) {
        console.error('위시리스트 삭제 실패:', error);
        alert('위시리스트 삭제 중 오류가 발생했습니다.');
        return false;
    }
}
// 탭 전환
function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.getAttribute('data-tab');
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(content => content.classList.remove('active'));
            btn.classList.add('active');
            const targetContent = document.getElementById(`${tabName}Tab`);
            if (targetContent) {
                targetContent.classList.add('active');
            }
        });
    });
    console.log('✅ 탭 초기화 완료');
}
// 위시리스트
function initWishlist() {
    const wishlistBtn = document.getElementById('wishlistBtn');
    let isSubmitting = false;
    wishlistBtn === null || wishlistBtn === void 0 ? void 0 : wishlistBtn.addEventListener('click', async () => {
        if (isSubmitting)
            return;
        isSubmitting = true;
        try {
            if (isWishlistActive) {
                await removeCurrentBookFromWishlist();
            }
            else {
                await addCurrentBookToWishlist();
            }
        }
        finally {
            isSubmitting = false;
        }
    });
    console.log('✅ 위시리스트 초기화 완료');
}
// 문장 등록 버튼 초기화
function initSentenceRegisterButton() {
    const sentenceRegisterBtn = document.getElementById('sentenceRegisterBtn');
    sentenceRegisterBtn === null || sentenceRegisterBtn === void 0 ? void 0 : sentenceRegisterBtn.addEventListener('click', () => {
        if (!checkLoginStatus()) {
            redirectToLoginWithMessage('로그인이 필요한 서비스입니다.');
            return;
        }
        if (!currentBook) {
            alert('도서 정보를 불러오는 중입니다.');
            return;
        }
        window.location.href = `/sentence-write.html?bookId=${currentBook.id}`;
    });
    console.log('✅ 문장 등록 버튼 초기화 완료');
}
function initBottomActionBar() {
    const bottomPurchaseBtn = document.getElementById('bottomPurchaseBtn');
    const bottomReviewBtn = document.getElementById('bottomReviewBtn');
    const bottomSentenceBtn = document.getElementById('bottomSentenceBtn');
    const bottomCompareBtn = document.getElementById('bottomCompareBtn');
    bottomPurchaseBtn === null || bottomPurchaseBtn === void 0 ? void 0 : bottomPurchaseBtn.addEventListener('click', () => {
        var _a;
        (_a = document.getElementById('purchaseBtn')) === null || _a === void 0 ? void 0 : _a.dispatchEvent(new Event('click'));
    });
    bottomReviewBtn === null || bottomReviewBtn === void 0 ? void 0 : bottomReviewBtn.addEventListener('click', () => {
        var _a;
        (_a = document.getElementById('quickReviewBtn')) === null || _a === void 0 ? void 0 : _a.dispatchEvent(new Event('click'));
    });
    bottomSentenceBtn === null || bottomSentenceBtn === void 0 ? void 0 : bottomSentenceBtn.addEventListener('click', () => {
        var _a;
        (_a = document.getElementById('sentenceRegisterBtn')) === null || _a === void 0 ? void 0 : _a.dispatchEvent(new Event('click'));
    });
    bottomCompareBtn === null || bottomCompareBtn === void 0 ? void 0 : bottomCompareBtn.addEventListener('click', () => {
        var _a;
        (_a = document.getElementById('compareBtn')) === null || _a === void 0 ? void 0 : _a.dispatchEvent(new Event('click'));
    });
}
/// ✨ 구매 모달 초기화
function initPurchaseModal() {
    const purchaseBtn = document.getElementById('purchaseBtn');
    const modal = document.getElementById('purchaseModal');
    const modalOverlay = document.getElementById('modalOverlay');
    const modalCloseBtn = document.getElementById('modalCloseBtn');
    const storeItems = document.querySelectorAll('.store-item');
    // 모달 열기
    purchaseBtn === null || purchaseBtn === void 0 ? void 0 : purchaseBtn.addEventListener('click', () => {
        if (!currentBook) {
            alert('도서 정보를 불러오는 중입니다.');
            return;
        }
        modal === null || modal === void 0 ? void 0 : modal.classList.add('active');
        document.body.style.overflow = 'hidden'; // 스크롤 방지
    });
    // 모달 닫기
    const closeModal = () => {
        modal === null || modal === void 0 ? void 0 : modal.classList.remove('active');
        document.body.style.overflow = ''; // 스크롤 복원
    };
    modalOverlay === null || modalOverlay === void 0 ? void 0 : modalOverlay.addEventListener('click', closeModal);
    modalCloseBtn === null || modalCloseBtn === void 0 ? void 0 : modalCloseBtn.addEventListener('click', closeModal);
    // ESC 키로 모달 닫기
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && (modal === null || modal === void 0 ? void 0 : modal.classList.contains('active'))) {
            closeModal();
        }
    });
    // 서점 선택
    storeItems.forEach(item => {
        item.addEventListener('click', async () => {
            var _a;
            const store = item.getAttribute('data-store');
            if (!store || !currentBook)
                return;
            const storeName = ((_a = item.querySelector('.store-name')) === null || _a === void 0 ? void 0 : _a.textContent) || store;
            // ✨ 클릭 추적 API 호출
            try {
                await fetch(`${BOOK_DETAIL_API_BASE_URL}/books/${currentBook.id}/track-click`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ platform: store })
                });
                console.log(`✅ ${storeName} 클릭 추적 완료`);
            }
            catch (error) {
                console.error('클릭 추적 실패:', error);
            }
            // ✨ 제휴 링크로 이동
            const purchaseLinks = currentBook.purchase_links;
            let targetUrl;
            switch (store) {
                case 'coupang':
                    targetUrl = purchaseLinks === null || purchaseLinks === void 0 ? void 0 : purchaseLinks.coupang;
                    break;
                case 'aladin':
                    targetUrl = purchaseLinks === null || purchaseLinks === void 0 ? void 0 : purchaseLinks.aladin;
                    break;
                case 'yes24':
                    targetUrl = purchaseLinks === null || purchaseLinks === void 0 ? void 0 : purchaseLinks.yes24;
                    break;
                case 'kyobo':
                    targetUrl = purchaseLinks === null || purchaseLinks === void 0 ? void 0 : purchaseLinks.kyobo;
                    break;
            }
            if (targetUrl) {
                console.log(`🛒 ${storeName}로 이동:`, targetUrl);
                window.open(targetUrl, '_blank');
                closeModal();
            }
            else {
                alert(`${storeName} 링크를 준비 중입니다.`);
            }
        });
    });
    console.log('✅ 구매 모달 초기화 완료');
}
// ✨ AI 기능 드롭다운 초기화
function initAIDropdown() {
    const aiDropdownBtn = document.getElementById('aiDropdownBtn');
    const aiDropdownMenu = document.getElementById('aiDropdownMenu');
    const compareBtn = document.getElementById('compareBtn');
    const discussBtn = document.getElementById('discussBtn');
    // 드롭다운 토글
    aiDropdownBtn === null || aiDropdownBtn === void 0 ? void 0 : aiDropdownBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        aiDropdownMenu === null || aiDropdownMenu === void 0 ? void 0 : aiDropdownMenu.classList.toggle('active');
        aiDropdownBtn.classList.toggle('active');
    });
    // 외부 클릭 시 드롭다운 닫기
    document.addEventListener('click', (e) => {
        const target = e.target;
        if (!target.closest('.ai-dropdown')) {
            aiDropdownMenu === null || aiDropdownMenu === void 0 ? void 0 : aiDropdownMenu.classList.remove('active');
            aiDropdownBtn === null || aiDropdownBtn === void 0 ? void 0 : aiDropdownBtn.classList.remove('active');
        }
    });
    // 도서 비교 버튼
    compareBtn === null || compareBtn === void 0 ? void 0 : compareBtn.addEventListener('click', () => {
        if (!currentBook) {
            alert('도서 정보를 불러오는 중입니다.');
            return;
        }
        const bookData = encodeURIComponent(JSON.stringify({
            id: currentBook.id,
            title: currentBook.title,
            author: currentBook.author,
            cover_image: currentBook.cover_image,
            price: currentBook.price,
            rating: currentBook.rating
        }));
        window.location.href = `/compare.html?ids=${currentBook.id}&book=${bookData}`;
    });
    // AI 책토론 버튼
    discussBtn === null || discussBtn === void 0 ? void 0 : discussBtn.addEventListener('click', () => {
        if (!currentBook) {
            alert('도서 정보를 불러오는 중입니다.');
            return;
        }
        const bookData = encodeURIComponent(JSON.stringify({
            id: currentBook.id,
            title: currentBook.title,
            author: currentBook.author,
            cover_image: currentBook.cover_image,
            publisher: currentBook.publisher,
            description: currentBook.description,
            price: currentBook.price,
            rating: currentBook.rating,
            isbn: currentBook.isbn
        }));
        window.location.href = `/discuss.html?book_id=${currentBook.id}&book=${bookData}`;
    });
    console.log('✅ AI 드롭다운 초기화 완료');
}
// 리뷰 작성
function initWriteReview() {
    const writeReviewBtns = [
        document.getElementById('quickReviewBtn')
    ];
    writeReviewBtns.forEach((btn) => {
        btn === null || btn === void 0 ? void 0 : btn.addEventListener('click', (e) => {
        e.preventDefault();
        if (!checkLoginStatus()) {
            redirectToLoginWithMessage('로그인이 필요한 서비스입니다.');
            return;
        }
        const bookId = getBookIdFromUrl() || '1';
        window.location.href = `/review-write.html?bookId=${bookId}`;
    });
    });
    console.log('✅ 리뷰 작성 초기화 완료');
}
// 검색 기능
function initDetailSearch() {
    const searchBtn = document.querySelector('.search-btn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput === null || searchInput === void 0 ? void 0 : searchInput.value.trim();
        if (keyword) {
            window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
        }
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleSearch);
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter')
            handleSearch();
    });
    console.log('✅ 검색 기능 초기화 완료');
}
// 리뷰 도움됨
function initReviewHelpful() {
    const helpfulBtns = document.querySelectorAll('.review-helpful');
    helpfulBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const countSpan = btn.querySelector('span');
            if (countSpan) {
                const currentCount = parseInt(countSpan.textContent || '0');
                countSpan.textContent = (currentCount + 1).toString();
            }
            btn.setAttribute('disabled', 'true');
            btn.style.opacity = '0.5';
        });
    });
    console.log('✅ 리뷰 도움됨 초기화 완료');
}
// 추천 도서 로드 및 클릭
async function initRecommendedBooks() {
    const bookId = getBookIdFromUrl();
    if (!bookId)
        return;
    try {
        // API 호출하여 관련 도서 가져오기
        const response = await fetch(`${BOOK_DETAIL_API_BASE_URL}/books/${bookId}/related?limit=5`);
        const data = await response.json();
        if (data.success && data.data && data.data.length > 0) {
            renderRecommendedBooks(data.data);
        }
        else {
            console.log('관련 도서가 없습니다.');
        }
    }
    catch (error) {
        console.error('관련 도서 로드 실패:', error);
    }
    console.log('✅ 추천 도서 초기화 완료');
}
// 추천 도서 렌더링
function renderRecommendedBooks(books) {
    const recommendedGrid = document.querySelector('.recommended-grid');
    if (!recommendedGrid)
        return;
    recommendedGrid.innerHTML = books.map(book => `
        <div class="book-card" data-book-id="${book.id}">
            <div class="book-cover">
                <img src="${book.cover_image}" 
                     alt="${book.title}"
                     onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'150\\' height=\\'220\\'%3E%3Crect fill=\\'%23ddd\\' width=\\'150\\' height=\\'220\\'/%3E%3Ctext x=\\'50%25\\' y=\\'50%25\\' text-anchor=\\'middle\\' dy=\\'.3em\\' fill=\\'%23999\\'%3E이미지 없음%3C/text%3E%3C/svg%3E'">
            </div>
            <div class="book-info">
                <h3>${book.title}</h3>
                <p class="recommended-author">${book.author}</p>
            </div>
        </div>
    `).join('');
    // 클릭 이벤트 추가
    const bookCards = recommendedGrid.querySelectorAll('.book-card');
    bookCards.forEach(card => {
        card.addEventListener('click', () => {
            const bookId = card.getAttribute('data-book-id');
            if (bookId) {
                window.location.href = `/book-detail.html?id=${bookId}`;
            }
        });
    });
}
// 메인 초기화
function initBookDetail() {
    console.log('🎬 ChaekMate Book Detail 초기화 시작...');
    loadBookData();
    initTabs();
    initWishlist();
    initPurchaseModal();
    initSentenceRegisterButton();
    initBottomActionBar();
    initAIDropdown();
    initWriteReview();
    initReviewHelpful();
    initRecommendedBooks();
    initDetailSearch();
    console.log('✨ ChaekMate Book Detail 초기화 완료!');
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBookDetail);
}
else {
    initBookDetail();
}
export {};
