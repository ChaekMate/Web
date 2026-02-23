console.log('✍️ ChaekMate Review Write 로드 완료!');
const REVIEW_WRITE_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
let currentRating = 0;
let isEditMode = false;
let reviewId = null;
let currentBookId = null;
let editingReview = null;
function parseBookId(value) {
    if (!value)
        return null;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed <= 0)
        return null;
    return parsed;
}
function getBookIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    return parseBookId(params.get('bookId'));
}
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
function getCurrentReviewerKey() {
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
    const raw = localStorage.getItem(LOCAL_REVIEW_STORAGE_KEY);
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
    localStorage.setItem(LOCAL_REVIEW_STORAGE_KEY, JSON.stringify(reviews));
}
function toSafeRating(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric))
        return 0;
    return Math.max(0, Math.min(5, numeric));
}
function setBookInfoRatingUI(score, count) {
    const safeCount = Number.isFinite(Number(count)) ? Math.max(0, Number(count)) : 0;
    const safeScore = safeCount > 0 ? toSafeRating(score) : 0;
    const roundedStars = Math.round(safeScore);
    const ratingStars = document.getElementById('bookRatingStars');
    const ratingScore = document.getElementById('bookRatingScore');
    const ratingCount = document.getElementById('bookRatingCount');
    if (ratingStars)
        ratingStars.textContent = '★'.repeat(roundedStars) + '☆'.repeat(5 - roundedStars);
    if (ratingScore)
        ratingScore.textContent = safeScore.toFixed(1);
    if (ratingCount)
        ratingCount.textContent = `(${safeCount}명)`;
}
function getLocalBookRatingStats(bookId) {
    const reviews = getStoredReviews().filter((item) => item.bookId === bookId);
    if (reviews.length === 0)
        return null;
    const total = reviews.reduce((acc, item) => acc + item.rating, 0);
    return {
        average: total / reviews.length,
        count: reviews.length
    };
}
function isOwnedByCurrentUser(review, reviewerKey, userDisplayName) {
    if (review.reviewerKey && reviewerKey) {
        return review.reviewerKey === reviewerKey;
    }
    return review.userDisplayName === userDisplayName;
}
function findExistingMyReview(bookId) {
    const reviewerKey = getCurrentReviewerKey();
    const userDisplayName = getCurrentUserDisplayName();
    return getStoredReviews().find((review) => (review.bookId === bookId
        && isOwnedByCurrentUser(review, reviewerKey, userDisplayName))) || null;
}
function setRatingUI(rating) {
    const safeRating = Math.max(0, Math.min(5, rating));
    currentRating = safeRating;
    const ratingInput = document.getElementById('rating');
    const ratingText = document.getElementById('ratingText');
    const starBtns = document.querySelectorAll('.star-btn');
    if (ratingInput)
        ratingInput.value = String(safeRating);
    starBtns.forEach((star, index) => {
        if (index < safeRating) {
            star.textContent = '★';
            star.classList.add('active');
        }
        else {
            star.textContent = '☆';
            star.classList.remove('active');
        }
    });
    if (ratingText) {
        const texts = ['', '별로예요', '그저 그래요', '괜찮아요', '좋아요', '최고예요!'];
        ratingText.textContent = texts[safeRating] || '별점을 선택해주세요';
    }
}
function updateCharCounters() {
    const titleInput = document.getElementById('reviewTitle');
    const contentTextarea = document.getElementById('reviewContent');
    const titleCount = document.getElementById('titleCount');
    const contentCount = document.getElementById('contentCount');
    const minText = document.getElementById('minText');
    const titleLength = (titleInput === null || titleInput === void 0 ? void 0 : titleInput.value.length) || 0;
    const contentLength = (contentTextarea === null || contentTextarea === void 0 ? void 0 : contentTextarea.value.length) || 0;
    if (titleCount)
        titleCount.textContent = String(titleLength);
    if (contentCount) {
        contentCount.textContent = String(contentLength);
        if (contentLength < 20) {
            contentCount.classList.add('error');
            minText === null || minText === void 0 ? void 0 : minText.classList.add('error');
        }
        else {
            contentCount.classList.remove('error');
            minText === null || minText === void 0 ? void 0 : minText.classList.remove('error');
        }
    }
}
function setFormData(review) {
    const titleInput = document.getElementById('reviewTitle');
    const contentTextarea = document.getElementById('reviewContent');
    const prosTextarea = document.getElementById('reviewPros');
    const consTextarea = document.getElementById('reviewCons');
    const spoilerCheck = document.getElementById('hasSpoiler');
    if (titleInput)
        titleInput.value = review.title;
    if (contentTextarea)
        contentTextarea.value = review.content;
    if (prosTextarea)
        prosTextarea.value = review.pros || '';
    if (consTextarea)
        consTextarea.value = review.cons || '';
    if (spoilerCheck)
        spoilerCheck.checked = review.hasSpoiler;
    const recommendChecks = document.querySelectorAll('input[name="recommend"]');
    recommendChecks.forEach((checkbox) => {
        checkbox.checked = review.recommendTo.includes(checkbox.value);
    });
    const visibilitySelect = document.getElementById('visibilitySelect');
    if (visibilitySelect) {
        visibilitySelect.value = review.visibility;
    }
    else {
        const visibilityRadio = document.querySelector(`input[name="visibility"][value="${review.visibility}"]`);
        if (visibilityRadio)
            visibilityRadio.checked = true;
    }
    setRatingUI(review.rating);
    updateCharCounters();
}
function checkEditMode() {
    const urlParams = new URLSearchParams(window.location.search);
    reviewId = urlParams.get('reviewId');
    currentBookId = getBookIdFromUrl();
    if (!reviewId)
        return;
    isEditMode = true;
    const pageTitle = document.getElementById('pageTitle');
    const submitBtn = document.getElementById('submitBtn');
    if (pageTitle)
        pageTitle.textContent = '리뷰 수정';
    if (submitBtn)
        submitBtn.textContent = '수정하기';
    editingReview = getStoredReviews().find((item) => item.id === reviewId) || null;
    if (!currentBookId && editingReview) {
        currentBookId = editingReview.bookId;
    }
    if (!editingReview) {
        alert('수정할 리뷰를 찾을 수 없습니다.');
        if (currentBookId) {
            window.location.href = `/book-detail.html?id=${currentBookId}&tab=reviews`;
        }
        else {
            window.location.href = '/home.html';
        }
    }
}
function initSearch() {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput === null || searchInput === void 0 ? void 0 : searchInput.value.trim();
        if (keyword) {
            window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
        }
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleSearch);
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleSearch();
        }
    });
}
function initStarRating() {
    const starBtns = document.querySelectorAll('.star-btn');
    starBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const rating = Number.parseInt(btn.getAttribute('data-rating') || '0', 10);
            setRatingUI(rating);
        });
    });
    setRatingUI(currentRating);
}
function initCharCounter() {
    const titleInput = document.getElementById('reviewTitle');
    const contentTextarea = document.getElementById('reviewContent');
    titleInput === null || titleInput === void 0 ? void 0 : titleInput.addEventListener('input', updateCharCounters);
    contentTextarea === null || contentTextarea === void 0 ? void 0 : contentTextarea.addEventListener('input', updateCharCounters);
    updateCharCounters();
}
function collectFormData() {
    if (!currentBookId) {
        throw new Error('유효한 도서 ID가 없습니다.');
    }
    const titleInput = document.getElementById('reviewTitle');
    const contentTextarea = document.getElementById('reviewContent');
    const prosTextarea = document.getElementById('reviewPros');
    const consTextarea = document.getElementById('reviewCons');
    const spoilerCheck = document.getElementById('hasSpoiler');
    const recommendCheckboxes = document.querySelectorAll('input[name="recommend"]:checked');
    const recommendTo = Array.from(recommendCheckboxes).map((checkbox) => checkbox.value);
    const visibilitySelect = document.getElementById('visibilitySelect');
    const visibilityRadio = document.querySelector('input[name="visibility"]:checked');
    const visibilityRaw = (visibilitySelect === null || visibilitySelect === void 0 ? void 0 : visibilitySelect.value) || (visibilityRadio === null || visibilityRadio === void 0 ? void 0 : visibilityRadio.value);
    const visibility = visibilityRaw === 'friends' || visibilityRaw === 'private' ? visibilityRaw : 'public';
    return {
        bookId: currentBookId,
        rating: currentRating,
        title: (titleInput === null || titleInput === void 0 ? void 0 : titleInput.value.trim()) || '',
        content: (contentTextarea === null || contentTextarea === void 0 ? void 0 : contentTextarea.value.trim()) || '',
        pros: (prosTextarea === null || prosTextarea === void 0 ? void 0 : prosTextarea.value.trim()) || null,
        cons: (consTextarea === null || consTextarea === void 0 ? void 0 : consTextarea.value.trim()) || null,
        recommendTo,
        hasSpoiler: Boolean(spoilerCheck === null || spoilerCheck === void 0 ? void 0 : spoilerCheck.checked),
        visibility
    };
}
function validateForm() {
    if (currentRating === 0) {
        alert('별점을 선택해주세요.');
        return false;
    }
    const titleInput = document.getElementById('reviewTitle');
    if (!(titleInput === null || titleInput === void 0 ? void 0 : titleInput.value.trim())) {
        alert('제목을 입력해주세요.');
        titleInput === null || titleInput === void 0 ? void 0 : titleInput.focus();
        return false;
    }
    const contentTextarea = document.getElementById('reviewContent');
    const content = (contentTextarea === null || contentTextarea === void 0 ? void 0 : contentTextarea.value.trim()) || '';
    if (!content) {
        alert('리뷰 내용을 입력해주세요.');
        contentTextarea === null || contentTextarea === void 0 ? void 0 : contentTextarea.focus();
        return false;
    }
    if (content.length < 20) {
        alert('리뷰 내용은 최소 20자 이상 작성해주세요.');
        contentTextarea === null || contentTextarea === void 0 ? void 0 : contentTextarea.focus();
        return false;
    }
    return true;
}
function initButtons() {
    const cancelBtn = document.getElementById('cancelBtn');
    cancelBtn === null || cancelBtn === void 0 ? void 0 : cancelBtn.addEventListener('click', () => {
        if (!confirm('작성 중인 내용이 저장되지 않습니다. 정말 취소하시겠습니까?'))
            return;
        if (currentBookId) {
            window.location.href = `/book-detail.html?id=${currentBookId}&tab=reviews`;
            return;
        }
        window.location.href = '/home.html';
    });
}
async function loadBookInfo() {
    if (!currentBookId)
        return;
    const bookTitle = document.getElementById('bookTitle');
    const bookAuthor = document.getElementById('bookAuthor');
    const bookPublisher = document.getElementById('bookPublisher');
    const bookCover = document.getElementById('bookCover');
    setBookInfoRatingUI(0, 0);
    try {
        const response = await fetch(`${REVIEW_WRITE_API_BASE_URL}/books/${currentBookId}`);
        if (!response.ok) {
            throw new Error(`도서 조회 실패 (${response.status})`);
        }
        const result = await response.json();
        if (!(result === null || result === void 0 ? void 0 : result.success) || !(result === null || result === void 0 ? void 0 : result.data)) {
            throw new Error('도서 응답 형식이 올바르지 않습니다.');
        }
        const book = result.data;
        if (bookTitle)
            bookTitle.textContent = book.title;
        if (bookAuthor)
            bookAuthor.textContent = `${book.author} 저`;
        if (bookPublisher) {
            const published = book.published_date ? ` · ${book.published_date}` : '';
            bookPublisher.textContent = `${book.publisher}${published}`;
        }
        if (bookCover) {
            bookCover.src = book.cover_image || '';
            bookCover.onerror = () => {
                bookCover.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='320'%3E%3Crect fill='%23e5e7eb' width='240' height='320'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%236b7280' font-size='15'%3ENO COVER%3C/text%3E%3C/svg%3E";
            };
        }
        const localStats = getLocalBookRatingStats(currentBookId);
        if (localStats) {
            setBookInfoRatingUI(localStats.average, localStats.count);
        }
        else {
            setBookInfoRatingUI(0, 0);
        }
    }
    catch (error) {
        console.error('도서 정보 로드 실패:', error);
        if (bookTitle)
            bookTitle.textContent = `도서 #${currentBookId}`;
        if (bookAuthor)
            bookAuthor.textContent = '도서 정보를 불러오지 못했습니다.';
        if (bookPublisher)
            bookPublisher.textContent = '';
        if (bookCover) {
            bookCover.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='320'%3E%3Crect fill='%23e5e7eb' width='240' height='320'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%236b7280' font-size='15'%3ENO COVER%3C/text%3E%3C/svg%3E";
        }
        setBookInfoRatingUI(0, 0);
    }
}
function loadReviewData(targetReviewId) {
    const stored = editingReview || getStoredReviews().find((item) => item.id === targetReviewId) || null;
    if (!stored) {
        alert('수정할 리뷰를 찾을 수 없습니다.');
        return;
    }
    if (currentBookId !== stored.bookId) {
        currentBookId = stored.bookId;
    }
    setFormData(stored);
}
async function createReview(data) {
    const reviews = getStoredReviews();
    const now = new Date().toISOString();
    const reviewerKey = getCurrentReviewerKey();
    const userDisplayName = getCurrentUserDisplayName();
    if (!reviewerKey) {
        throw new Error('사용자 정보를 확인할 수 없습니다. 다시 로그인해주세요.');
    }
    const existing = reviews.find((item) => (item.bookId === data.bookId
        && isOwnedByCurrentUser(item, reviewerKey, userDisplayName)));
    if (existing) {
        throw new Error('이미 작성한 리뷰가 있습니다. 수정 모드로 이동해주세요.');
    }
    const newReview = Object.assign(Object.assign({}, data), { id: `review_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, reviewerKey,
        userDisplayName, helpfulCount: 0, createdAt: now, updatedAt: now });
    reviews.unshift(newReview);
    saveStoredReviews(reviews);
}
async function updateReview(targetReviewId, data) {
    const reviews = getStoredReviews();
    const index = reviews.findIndex((item) => item.id === targetReviewId);
    if (index < 0) {
        throw new Error('수정할 리뷰를 찾을 수 없습니다.');
    }
    const current = reviews[index];
    const reviewerKey = getCurrentReviewerKey();
    reviews[index] = Object.assign(Object.assign(Object.assign({}, current), data), { reviewerKey: reviewerKey || current.reviewerKey, updatedAt: new Date().toISOString() });
    saveStoredReviews(reviews);
}
function initFormValidation() {
    const reviewForm = document.getElementById('reviewForm');
    reviewForm === null || reviewForm === void 0 ? void 0 : reviewForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!checkLoginStatus()) {
            redirectToLoginWithMessage('리뷰 작성은 로그인 후 이용할 수 있습니다.');
            return;
        }
        if (!validateForm())
            return;
        try {
            const formData = collectFormData();
            if (isEditMode && reviewId) {
                await updateReview(reviewId, formData);
                alert('리뷰가 수정되었습니다.');
            }
            else {
                const existingMyReview = findExistingMyReview(formData.bookId);
                if (existingMyReview) {
                    alert('한 계정당 같은 책에는 리뷰를 1개만 작성할 수 있습니다. 기존 리뷰 수정 화면으로 이동합니다.');
                    window.location.href = `/review-write.html?bookId=${formData.bookId}&reviewId=${existingMyReview.id}`;
                    return;
                }
                await createReview(formData);
                alert('리뷰가 등록되었습니다.');
            }
            window.location.href = `/book-detail.html?id=${formData.bookId}&tab=reviews`;
        }
        catch (error) {
            console.error('리뷰 제출 오류:', error);
            if (error instanceof Error && error.message) {
                alert(error.message);
            }
            else {
                alert('리뷰 제출 중 오류가 발생했습니다. 다시 시도해주세요.');
            }
        }
    });
}
function initReviewWrite() {
    console.log('🎬 ChaekMate Review Write 초기화 시작...');
    if (!checkLoginStatus()) {
        redirectToLoginWithMessage('리뷰 작성은 로그인 후 이용할 수 있습니다.');
        return;
    }
    checkEditMode();
    if (!currentBookId) {
        alert('유효한 도서 정보가 없습니다.');
        window.location.href = '/home.html';
        return;
    }
    const currentReviewerKey = getCurrentReviewerKey();
    const currentUserName = getCurrentUserDisplayName();
    if (!currentReviewerKey) {
        redirectToLoginWithMessage('사용자 정보를 확인할 수 없습니다. 다시 로그인해주세요.');
        return;
    }
    if (isEditMode && editingReview && !isOwnedByCurrentUser(editingReview, currentReviewerKey, currentUserName)) {
        alert('본인 리뷰만 수정할 수 있습니다.');
        window.location.href = `/book-detail.html?id=${currentBookId}&tab=reviews`;
        return;
    }
    if (!isEditMode) {
        const existingMyReview = findExistingMyReview(currentBookId);
        if (existingMyReview) {
            alert('한 계정당 같은 책에는 리뷰를 1개만 작성할 수 있습니다. 기존 리뷰 수정 화면으로 이동합니다.');
            window.location.href = `/review-write.html?bookId=${currentBookId}&reviewId=${existingMyReview.id}`;
            return;
        }
    }
    initSearch();
    initStarRating();
    initCharCounter();
    initButtons();
    initFormValidation();
    void loadBookInfo()
        .catch((error) => {
        console.error('도서 정보 로드 오류:', error);
    })
        .then(() => {
        if (isEditMode && reviewId) {
            loadReviewData(reviewId);
        }
    });
    console.log('✨ ChaekMate Review Write 초기화 완료!');
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initReviewWrite);
}
else {
    initReviewWrite();
}
export { initReviewWrite };
