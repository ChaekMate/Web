console.log('📖 ChaekMate Book Detail 로드 완료!');
const BOOK_DETAIL_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const BOOK_DETAIL_WISHLIST_CACHE_KEY = 'wishlist_book_ids';
const BOOK_DETAIL_LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
const BOOK_DETAIL_REVIEW_HELPFUL_VOTES_KEY = 'chaekmate_review_helpful_votes';
// ✨ 전역 변수로 현재 도서 정보 저장
let currentBook = null;
let currentWishlistItemId = null;
let isWishlistActive = false;
let revealedSpoilerReviewIds = new Set();
function revealSpoilerReview(reviewId) {
    if (!reviewId)
        return;
    revealedSpoilerReviewIds.add(reviewId);
}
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
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function toMultilineHtml(value) {
    return escapeHtml(value).replace(/\n/g, '<br>');
}
function getCurrentUserDisplayName() {
    const raw = localStorage.getItem('userInfo');
    if (!raw)
        return '사용자';
    try {
        const parsed = JSON.parse(raw);
        if (typeof parsed.username === 'string' && parsed.username.trim()) {
            return parsed.username.trim();
        }
    }
    catch (error) {
        console.warn('userInfo 파싱 실패:', error);
    }
    return '사용자';
}
function ensureStringArray(value) {
    if (!Array.isArray(value))
        return [];
    return value.filter((item) => typeof item === 'string' && item.trim().length > 0);
}
function normalizeReviewerKey(value) {
    if (typeof value === 'string' && value.trim())
        return value.trim();
    return undefined;
}
function normalizeStoredReview(value) {
    var _a, _b;
    if (!value || typeof value !== 'object')
        return null;
    const item = value;
    const parsedBookId = Number.parseInt(String((_a = item.bookId) !== null && _a !== void 0 ? _a : ''), 10);
    const parsedRating = Number.parseInt(String((_b = item.rating) !== null && _b !== void 0 ? _b : ''), 10);
    if (!item.id || !Number.isFinite(parsedBookId) || parsedBookId <= 0)
        return null;
    if (!Number.isFinite(parsedRating) || parsedRating < 1 || parsedRating > 5)
        return null;
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const content = typeof item.content === 'string' ? item.content.trim() : '';
    if (!title || !content)
        return null;
    const visibility = item.visibility === 'friends' || item.visibility === 'private' ? item.visibility : 'public';
    return {
        id: item.id,
        bookId: parsedBookId,
        rating: parsedRating,
        title,
        content,
        reviewerKey: normalizeReviewerKey(item.reviewerKey),
        pros: typeof item.pros === 'string' && item.pros.trim() ? item.pros.trim() : null,
        cons: typeof item.cons === 'string' && item.cons.trim() ? item.cons.trim() : null,
        recommendTo: ensureStringArray(item.recommendTo),
        hasSpoiler: Boolean(item.hasSpoiler),
        visibility,
        userDisplayName: typeof item.userDisplayName === 'string' && item.userDisplayName.trim() ? item.userDisplayName.trim() : '사용자',
        helpfulCount: Number.isFinite(Number(item.helpfulCount)) ? Math.max(0, Number(item.helpfulCount)) : 0,
        createdAt: typeof item.createdAt === 'string' && item.createdAt ? item.createdAt : new Date().toISOString(),
        updatedAt: typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : new Date().toISOString()
    };
}
function getStoredReviews() {
    const raw = localStorage.getItem(BOOK_DETAIL_LOCAL_REVIEW_STORAGE_KEY);
    if (!raw)
        return [];
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed))
            return [];
        return parsed
            .map(normalizeStoredReview)
            .filter((item) => item !== null);
    }
    catch (error) {
        console.warn('로컬 리뷰 파싱 실패:', error);
        return [];
    }
}
function saveStoredReviews(reviews) {
    localStorage.setItem(BOOK_DETAIL_LOCAL_REVIEW_STORAGE_KEY, JSON.stringify(reviews));
}
function normalizeHelpfulVotesMap(value) {
    if (!value || typeof value !== 'object')
        return {};
    const normalized = {};
    Object.entries(value).forEach(([reviewId, voterKeys]) => {
        if (!reviewId.trim() || !Array.isArray(voterKeys))
            return;
        const dedupedVoters = Array.from(new Set(voterKeys
            .filter((item) => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim())));
        if (dedupedVoters.length > 0) {
            normalized[reviewId] = dedupedVoters;
        }
    });
    return normalized;
}
function loadHelpfulVotesMap() {
    const raw = localStorage.getItem(BOOK_DETAIL_REVIEW_HELPFUL_VOTES_KEY);
    if (!raw)
        return {};
    try {
        const parsed = JSON.parse(raw);
        return normalizeHelpfulVotesMap(parsed);
    }
    catch (error) {
        console.warn('도움돼요 투표 데이터 파싱 실패:', error);
        return {};
    }
}
function saveHelpfulVotesMap(votesMap) {
    localStorage.setItem(BOOK_DETAIL_REVIEW_HELPFUL_VOTES_KEY, JSON.stringify(votesMap));
}
function decodeJwtPayload(token) {
    try {
        const parts = token.split('.');
        if (parts.length < 2)
            return null;
        const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const payloadJson = decodeURIComponent(atob(payloadBase64)
            .split('')
            .map((char) => `%${(`00${char.charCodeAt(0).toString(16)}`).slice(-2)}`)
            .join(''));
        const payload = JSON.parse(payloadJson);
        if (!payload || typeof payload !== 'object')
            return null;
        return payload;
    }
    catch (_a) {
        return null;
    }
}
function getCurrentHelpfulVoterKey() {
    const token = getAccessToken();
    if (token) {
        const payload = decodeJwtPayload(token);
        const tokenCandidates = [
            payload === null || payload === void 0 ? void 0 : payload.sub,
            payload === null || payload === void 0 ? void 0 : payload.user_id,
            payload === null || payload === void 0 ? void 0 : payload.id,
            payload === null || payload === void 0 ? void 0 : payload.email,
            payload === null || payload === void 0 ? void 0 : payload.preferred_username,
            payload === null || payload === void 0 ? void 0 : payload.username
        ];
        for (const candidate of tokenCandidates) {
            if (typeof candidate === 'string' && candidate.trim()) {
                return `token:${candidate.trim().toLowerCase()}`;
            }
            if (typeof candidate === 'number' && Number.isFinite(candidate)) {
                return `token:${candidate}`;
            }
        }
    }
    const rawUserInfo = localStorage.getItem('userInfo');
    if (!rawUserInfo)
        return null;
    try {
        const parsed = JSON.parse(rawUserInfo);
        if (typeof parsed.id === 'string' && parsed.id.trim())
            return `user:${parsed.id.trim()}`;
        if (typeof parsed.id === 'number' && Number.isFinite(parsed.id))
            return `user:${parsed.id}`;
        if (typeof parsed.userId === 'string' && parsed.userId.trim())
            return `user:${parsed.userId.trim()}`;
        if (typeof parsed.userId === 'number' && Number.isFinite(parsed.userId))
            return `user:${parsed.userId}`;
        if (typeof parsed.email === 'string' && parsed.email.trim())
            return `user:${parsed.email.trim().toLowerCase()}`;
        if (typeof parsed.username === 'string' && parsed.username.trim())
            return `user:${parsed.username.trim()}`;
    }
    catch (error) {
        console.warn('userInfo 파싱 실패:', error);
    }
    return null;
}
function getLocalReviewsByBookId(bookId) {
    return getStoredReviews()
        .filter((item) => item.bookId === bookId)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}
function isOwnedByCurrentUser(review, reviewerKey, userDisplayName) {
    if (review.reviewerKey && reviewerKey) {
        return review.reviewerKey === reviewerKey;
    }
    return review.userDisplayName === userDisplayName;
}
function mapRecommendTag(tag) {
    const tagMap = {
        beginner: '입문자',
        student: '학생',
        worker: '직장인',
        professional: '전문가',
        general: '일반 독자'
    };
    return tagMap[tag] || tag;
}
function mapVisibility(visibility) {
    if (visibility === 'friends')
        return '친구 공개';
    if (visibility === 'private')
        return '나만 보기';
    return '전체 공개';
}
function formatReviewDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
        return '-';
    return date.toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
}
function resolveDistRowRating(row) {
    var _a;
    const ratingFromData = Number.parseInt(row.dataset.rating || '', 10);
    if (Number.isFinite(ratingFromData) && ratingFromData >= 1 && ratingFromData <= 5) {
        return ratingFromData;
    }
    const label = ((_a = row.querySelector('.dist-label')) === null || _a === void 0 ? void 0 : _a.textContent) || '';
    const parsed = Number.parseInt(label.replace('점', '').trim(), 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 5) {
        return parsed;
    }
    return 0;
}
function setBookRatingUI(score, count) {
    const safeCount = Math.max(0, count);
    const safeScore = safeCount > 0 ? Math.max(0, Math.min(5, score)) : 0;
    const roundedStars = Math.round(safeScore);
    const ratingScore = document.getElementById('ratingScore');
    if (ratingScore)
        ratingScore.textContent = safeScore.toFixed(1);
    const ratingStars = document.getElementById('ratingStars');
    if (ratingStars) {
        ratingStars.textContent = '★'.repeat(roundedStars) + '☆'.repeat(5 - roundedStars);
    }
    const ratingCount = document.getElementById('ratingCount');
    if (ratingCount)
        ratingCount.textContent = `(${safeCount}명)`;
}
function renderLocalReviewSummary(reviews) {
    const summaryScore = document.getElementById('reviewSummaryScore');
    const summaryStars = document.getElementById('reviewSummaryStars');
    const summaryCount = document.getElementById('reviewSummaryCount');
    const total = reviews.length;
    const ratingSum = reviews.reduce((acc, item) => acc + item.rating, 0);
    const average = total > 0 ? ratingSum / total : 0;
    const starCount = Math.round(average);
    if (summaryScore)
        summaryScore.textContent = average.toFixed(1);
    if (summaryStars)
        summaryStars.textContent = '★'.repeat(starCount) + '☆'.repeat(5 - starCount);
    if (summaryCount)
        summaryCount.textContent = `${total}명의 평가`;
    const reviewCount = document.getElementById('reviewCount');
    if (reviewCount)
        reviewCount.textContent = String(total);
    const distribution = new Map([
        [1, 0],
        [2, 0],
        [3, 0],
        [4, 0],
        [5, 0]
    ]);
    reviews.forEach((item) => {
        distribution.set(item.rating, (distribution.get(item.rating) || 0) + 1);
    });
    const rows = document.querySelectorAll('.dist-row');
    rows.forEach((row) => {
        const rating = resolveDistRowRating(row);
        if (!rating)
            return;
        const count = distribution.get(rating) || 0;
        const ratio = total > 0 ? (count / total) * 100 : 0;
        const fill = row.querySelector('.dist-fill');
        const countEl = row.querySelector('.dist-count');
        if (fill)
            fill.style.width = `${ratio.toFixed(1)}%`;
        if (countEl)
            countEl.textContent = String(count);
    });
}
function renderLocalReviewList(reviews) {
    const reviewsList = document.getElementById('reviewsList');
    if (!reviewsList)
        return;
    if (!reviews.length) {
        const currentBookId = getBookIdFromUrl() || '';
        reviewsList.innerHTML = `
            <div class="review-empty-state">
                <p>아직 리뷰가 없습니다.</p>
                <button type="button" class="btn-write-review" data-write-review-book-id="${currentBookId}">
                    첫 리뷰 작성하기
                </button>
            </div>
        `;
        return;
    }
    const currentUserName = getCurrentUserDisplayName();
    const helpfulVotesMap = loadHelpfulVotesMap();
    const currentVoterKey = getCurrentHelpfulVoterKey();
    reviewsList.innerHTML = reviews.map((review) => {
        const stars = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
        const avatarText = escapeHtml((review.userDisplayName || '독').trim().slice(0, 1) || '독');
        const recommendTags = review.recommendTo
            .map((tag) => `<span class="review-tag">${escapeHtml(mapRecommendTag(tag))}</span>`)
            .join('');
        const isMine = isOwnedByCurrentUser(review, currentVoterKey, currentUserName);
        const isSpoilerLocked = review.hasSpoiler && !revealedSpoilerReviewIds.has(review.id);
        const helpfulVoters = helpfulVotesMap[review.id] || [];
        const didHelpful = Boolean(currentVoterKey && helpfulVoters.includes(currentVoterKey));
        const helpfulClassName = ['review-helpful', didHelpful ? 'active' : '', isMine ? 'disabled' : '']
            .filter(Boolean)
            .join(' ');
        return `
            <article class="review-item ${isSpoilerLocked ? 'spoiler-locked' : ''}" data-review-id="${review.id}">
                <div class="review-item-inner">
                    <div class="review-top">
                        <div class="reviewer-profile">
                            <div class="reviewer-avatar" aria-hidden="true">${avatarText}</div>
                            <div class="reviewer-meta">
                                <div class="reviewer-meta-top">
                                    <span class="reviewer-name">${escapeHtml(review.userDisplayName)}</span>
                                    <span class="review-date">${formatReviewDate(review.updatedAt)}</span>
                                </div>
                                <div class="reviewer-meta-bottom">
                                    <span class="review-visibility">${mapVisibility(review.visibility)}</span>
                                    ${review.hasSpoiler ? '<span class="review-spoiler-chip">스포일러 포함</span>' : ''}
                                </div>
                            </div>
                        </div>
                        <div class="review-rating-box">
                            <span class="review-rating-stars">${stars}</span>
                            <span class="review-rating-score">${review.rating.toFixed(1)}</span>
                        </div>
                    </div>
                    <h3 class="review-title">${escapeHtml(review.title)}</h3>
                    <div class="review-content">${toMultilineHtml(review.content)}</div>
                    ${(review.pros || review.cons) ? `
                        <div class="review-detail-grid">
                            ${review.pros ? `
                                <div class="review-detail-card">
                                    <strong>좋았던 점</strong>
                                    <p>${toMultilineHtml(review.pros)}</p>
                                </div>
                            ` : ''}
                            ${review.cons ? `
                                <div class="review-detail-card">
                                    <strong>아쉬운 점</strong>
                                    <p>${toMultilineHtml(review.cons)}</p>
                                </div>
                            ` : ''}
                        </div>
                    ` : ''}
                    ${recommendTags ? `
                        <div class="review-tag-wrap">
                            <span class="review-tag-label">추천 대상</span>
                            <div class="review-tag-list">${recommendTags}</div>
                        </div>
                    ` : ''}
                    <div class="review-actions">
                        <button
                            type="button"
                            class="${helpfulClassName}"
                            data-review-id="${review.id}"
                            aria-pressed="${didHelpful ? 'true' : 'false'}"
                            ${isMine ? 'disabled aria-disabled="true" title="본인 리뷰에는 도움돼요를 누를 수 없습니다."' : ''}
                        >
                            도움돼요 <span>${review.helpfulCount}</span>
                        </button>
                        ${isMine ? `
                            <button type="button" class="btn-edit-review" data-edit-review-id="${review.id}">수정</button>
                            <button type="button" class="btn-delete-review" data-delete-review-id="${review.id}">삭제</button>
                        ` : ''}
                    </div>
                </div>
                ${isSpoilerLocked ? `
                    <div class="review-spoiler-overlay" role="alert">
                        <p class="review-spoiler-warning">이 리뷰에는 스포일러가 포함되어 있습니다.</p>
                        <p class="review-spoiler-subtext">내용을 확인하시겠어요?</p>
                        <button type="button" class="review-spoiler-confirm" data-spoiler-review-id="${review.id}">
                            확인하고 보기
                        </button>
                    </div>
                ` : ''}
            </article>
        `;
    }).join('');
}
function renderLocalReviews(book) {
    const reviews = getLocalReviewsByBookId(book.id);
    renderLocalReviewSummary(reviews);
    renderLocalReviewList(reviews);
    if (reviews.length > 0) {
        const localAverage = reviews.reduce((acc, item) => acc + item.rating, 0) / reviews.length;
        setBookRatingUI(localAverage, reviews.length);
        return;
    }
    setBookRatingUI(0, 0);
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
    // 평점(로컬 리뷰가 없는 초기 상태는 0.0)
    setBookRatingUI(0, 0);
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
    renderLocalReviews(book);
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
    var _a, _b;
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
            currentWishlistItemId = (_b = (_a = result === null || result === void 0 ? void 0 : result.data) === null || _a === void 0 ? void 0 : _a.id) !== null && _b !== void 0 ? _b : null;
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
    var _a;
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
        return (_a = found === null || found === void 0 ? void 0 : found.id) !== null && _a !== void 0 ? _a : null;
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
    const activateTab = (tabName) => {
        if (!tabName)
            return;
        const targetBtn = Array.from(tabBtns).find((btn) => btn.getAttribute('data-tab') === tabName);
        const targetContent = document.getElementById(`${tabName}Tab`);
        if (!targetBtn || !targetContent)
            return;
        tabBtns.forEach((btn) => btn.classList.remove('active'));
        tabContents.forEach((content) => content.classList.remove('active'));
        targetBtn.classList.add('active');
        targetContent.classList.add('active');
    };
    tabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            activateTab(btn.getAttribute('data-tab'));
        });
    });
    const initialTab = new URLSearchParams(window.location.search).get('tab');
    if (initialTab)
        activateTab(initialTab);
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
            rating: currentBook.rating,
            review_count: Number(currentBook.review_count || 0)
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
            review_count: Number(currentBook.review_count || 0),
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
// 리뷰 상호작용
function initReviewInteractions() {
    const reviewsList = document.getElementById('reviewsList');
    if (!reviewsList)
        return;
    reviewsList.addEventListener('click', (event) => {
        const target = event.target;
        const spoilerConfirmBtn = target.closest('.review-spoiler-confirm');
        if (spoilerConfirmBtn) {
            const targetId = spoilerConfirmBtn.dataset.spoilerReviewId;
            if (!targetId)
                return;
            revealSpoilerReview(targetId);
            if (currentBook) {
                renderLocalReviews(currentBook);
            }
            return;
        }
        const helpfulBtn = target.closest('.review-helpful');
        if (helpfulBtn) {
            if (!checkLoginStatus()) {
                redirectToLoginWithMessage('도움돼요는 로그인 후 사용할 수 있습니다.');
                return;
            }
            const targetId = helpfulBtn.dataset.reviewId;
            if (!targetId)
                return;
            const voterKey = getCurrentHelpfulVoterKey();
            if (!voterKey) {
                alert('사용자 정보를 확인할 수 없습니다. 다시 로그인해주세요.');
                return;
            }
            const reviews = getStoredReviews();
            const index = reviews.findIndex((item) => item.id === targetId);
            if (index < 0)
                return;
            const currentUserName = getCurrentUserDisplayName();
            const isMine = isOwnedByCurrentUser(reviews[index], voterKey, currentUserName);
            if (isMine) {
                alert('본인 리뷰에는 도움돼요를 누를 수 없습니다.');
                return;
            }
            const votesMap = loadHelpfulVotesMap();
            const voters = new Set(votesMap[targetId] || []);
            const alreadyVoted = voters.has(voterKey);
            if (alreadyVoted) {
                voters.delete(voterKey);
                reviews[index].helpfulCount = Math.max(0, (reviews[index].helpfulCount || 0) - 1);
            }
            else {
                voters.add(voterKey);
                reviews[index].helpfulCount = (reviews[index].helpfulCount || 0) + 1;
            }
            if (voters.size > 0) {
                votesMap[targetId] = Array.from(voters);
            }
            else {
                delete votesMap[targetId];
            }
            saveStoredReviews(reviews);
            saveHelpfulVotesMap(votesMap);
            if (currentBook) {
                renderLocalReviews(currentBook);
            }
            return;
        }
        const editBtn = target.closest('.btn-edit-review');
        if (editBtn) {
            const targetId = editBtn.dataset.editReviewId;
            if (!targetId || !currentBook)
                return;
            window.location.href = `/review-write.html?bookId=${currentBook.id}&reviewId=${targetId}`;
            return;
        }
        const deleteBtn = target.closest('.btn-delete-review');
        if (deleteBtn) {
            if (!checkLoginStatus()) {
                redirectToLoginWithMessage('로그인이 필요한 서비스입니다.');
                return;
            }
            const targetId = deleteBtn.dataset.deleteReviewId;
            if (!targetId)
                return;
            const reviews = getStoredReviews();
            const index = reviews.findIndex((item) => item.id === targetId);
            if (index < 0)
                return;
            const currentVoterKey = getCurrentHelpfulVoterKey();
            const currentUserName = getCurrentUserDisplayName();
            if (!isOwnedByCurrentUser(reviews[index], currentVoterKey, currentUserName)) {
                alert('본인 리뷰만 삭제할 수 있습니다.');
                return;
            }
            const shouldDelete = confirm('리뷰를 삭제하시겠습니까?');
            if (!shouldDelete)
                return;
            const nextReviews = reviews.filter((item) => item.id !== targetId);
            saveStoredReviews(nextReviews);
            const votesMap = loadHelpfulVotesMap();
            if (targetId in votesMap) {
                delete votesMap[targetId];
                saveHelpfulVotesMap(votesMap);
            }
            revealedSpoilerReviewIds.delete(targetId);
            if (currentBook) {
                renderLocalReviews(currentBook);
            }
            return;
        }
        const writeBtn = target.closest('[data-write-review-book-id]');
        if (writeBtn) {
            const bookId = writeBtn.dataset.writeReviewBookId || getBookIdFromUrl() || '';
            if (!bookId)
                return;
            if (!checkLoginStatus()) {
                redirectToLoginWithMessage('로그인이 필요한 서비스입니다.');
                return;
            }
            window.location.href = `/review-write.html?bookId=${bookId}`;
        }
    });
    console.log('✅ 리뷰 상호작용 초기화 완료');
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
    initReviewInteractions();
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
