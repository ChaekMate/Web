import { applyLoginBlurGuard } from './auth-guard.js';
console.log('✍️ ChaekMate Review Write 로드 완료!');
const REVIEW_WRITE_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
let currentRating = 0;
let currentBookId = null;
let reviewId = null;
let isEditMode = false;
let editingReview = null;
function parseBookId(value) {
    if (!value)
        return null;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed <= 0)
        return null;
    return parsed;
}
function parseReviewId(value) {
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
function getAccessToken() {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw)
        return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return token || null;
}
function checkLoginStatus() {
    return Boolean(getAccessToken());
}
function getLoginRedirectUrl() {
    const redirectPath = `${window.location.pathname}${window.location.search}`;
    return `/login.html?redirect=${encodeURIComponent(redirectPath)}`;
}
function redirectToLoginWithMessage(message = '로그인 후 이용 가능한 기능입니다. 로그인해주세요.') {
    alert(message);
    window.location.href = getLoginRedirectUrl();
}
function getAuthHeaders() {
    const token = getAccessToken();
    if (!token)
        return { 'Content-Type': 'application/json' };
    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
    };
}
async function readErrorMessage(response, fallback) {
    try {
        const payload = await response.json();
        if (typeof (payload === null || payload === void 0 ? void 0 : payload.detail) === 'string' && payload.detail.trim()) {
            return payload.detail;
        }
    }
    catch (_a) {
        // ignore
    }
    return fallback;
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
function initSearch() {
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
    const visibilityRaw = visibilitySelect === null || visibilitySelect === void 0 ? void 0 : visibilitySelect.value;
    const visibility = visibilityRaw === 'friends' || visibilityRaw === 'private' ? visibilityRaw : 'public';
    return {
        book_id: currentBookId,
        rating: currentRating,
        title: (titleInput === null || titleInput === void 0 ? void 0 : titleInput.value.trim()) || '',
        content: (contentTextarea === null || contentTextarea === void 0 ? void 0 : contentTextarea.value.trim()) || '',
        pros: (prosTextarea === null || prosTextarea === void 0 ? void 0 : prosTextarea.value.trim()) || null,
        cons: (consTextarea === null || consTextarea === void 0 ? void 0 : consTextarea.value.trim()) || null,
        recommend_to: recommendTo,
        has_spoiler: Boolean(spoilerCheck === null || spoilerCheck === void 0 ? void 0 : spoilerCheck.checked),
        visibility,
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
function setFormData(review) {
    const titleInput = document.getElementById('reviewTitle');
    const contentTextarea = document.getElementById('reviewContent');
    const prosTextarea = document.getElementById('reviewPros');
    const consTextarea = document.getElementById('reviewCons');
    const spoilerCheck = document.getElementById('hasSpoiler');
    const visibilitySelect = document.getElementById('visibilitySelect');
    if (titleInput)
        titleInput.value = review.title;
    if (contentTextarea)
        contentTextarea.value = review.content;
    if (prosTextarea)
        prosTextarea.value = review.pros || '';
    if (consTextarea)
        consTextarea.value = review.cons || '';
    if (spoilerCheck)
        spoilerCheck.checked = Boolean(review.has_spoiler);
    if (visibilitySelect)
        visibilitySelect.value = review.visibility;
    const recommendChecks = document.querySelectorAll('input[name="recommend"]');
    recommendChecks.forEach((checkbox) => {
        checkbox.checked = review.recommend_to.includes(checkbox.value);
    });
    setRatingUI(review.rating);
    updateCharCounters();
}
async function fetchBook(bookId) {
    const response = await fetch(`${REVIEW_WRITE_API_BASE_URL}/books/${bookId}`);
    if (!response.ok) {
        throw new Error(`도서 조회 실패 (${response.status})`);
    }
    const result = await response.json();
    if (!(result === null || result === void 0 ? void 0 : result.success) || !(result === null || result === void 0 ? void 0 : result.data)) {
        throw new Error('도서 응답 형식이 올바르지 않습니다.');
    }
    return result.data;
}
async function fetchBookReviewSummary(bookId) {
    var _a, _b, _c, _d;
    const response = await fetch(`${REVIEW_WRITE_API_BASE_URL}/reviews/books/${bookId}`);
    if (!response.ok)
        return { average: 0, count: 0 };
    const result = await response.json();
    const average = Number(((_b = (_a = result === null || result === void 0 ? void 0 : result.data) === null || _a === void 0 ? void 0 : _a.summary) === null || _b === void 0 ? void 0 : _b.average_rating) || 0);
    const count = Number(((_d = (_c = result === null || result === void 0 ? void 0 : result.data) === null || _c === void 0 ? void 0 : _c.summary) === null || _d === void 0 ? void 0 : _d.review_count) || 0);
    return {
        average: Number.isFinite(average) ? average : 0,
        count: Number.isFinite(count) ? Math.max(0, count) : 0,
    };
}
async function fetchMyReview(bookId) {
    const token = getAccessToken();
    if (!token)
        return null;
    const response = await fetch(`${REVIEW_WRITE_API_BASE_URL}/reviews/books/${bookId}/mine`, {
        headers: getAuthHeaders(),
    });
    if (!response.ok)
        return null;
    const result = await response.json();
    if (!(result === null || result === void 0 ? void 0 : result.success))
        return null;
    return (result.data || null);
}
async function fetchReviewById(targetReviewId) {
    const response = await fetch(`${REVIEW_WRITE_API_BASE_URL}/reviews/${targetReviewId}`, {
        headers: getAuthHeaders(),
    });
    if (!response.ok) {
        throw new Error(await readErrorMessage(response, '리뷰 정보를 불러오지 못했습니다.'));
    }
    const result = await response.json();
    if (!(result === null || result === void 0 ? void 0 : result.success) || !(result === null || result === void 0 ? void 0 : result.data)) {
        throw new Error('리뷰 정보를 불러오지 못했습니다.');
    }
    return result.data;
}
async function createReview(data) {
    const response = await fetch(`${REVIEW_WRITE_API_BASE_URL}/reviews`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        throw new Error(await readErrorMessage(response, '리뷰 등록에 실패했습니다.'));
    }
}
async function updateReview(targetReviewId, data) {
    const response = await fetch(`${REVIEW_WRITE_API_BASE_URL}/reviews/${targetReviewId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        throw new Error(await readErrorMessage(response, '리뷰 수정에 실패했습니다.'));
    }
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
        const [book, summary] = await Promise.all([
            fetchBook(currentBookId),
            fetchBookReviewSummary(currentBookId),
        ]);
        if (bookTitle)
            bookTitle.textContent = book.title;
        if (bookAuthor)
            bookAuthor.textContent = `${book.author} 저`;
        if (bookPublisher) {
            const publisher = book.publisher || '';
            const published = book.published_date ? ` · ${book.published_date}` : '';
            bookPublisher.textContent = `${publisher}${published}`.trim();
        }
        if (bookCover) {
            bookCover.src = book.cover_image || '';
            bookCover.onerror = () => {
                bookCover.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='320'%3E%3Crect fill='%23e5e7eb' width='240' height='320'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%236b7280' font-size='15'%3ENO COVER%3C/text%3E%3C/svg%3E";
            };
        }
        setBookInfoRatingUI(summary.average, summary.count);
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
function checkEditModeFromUrl() {
    const params = new URLSearchParams(window.location.search);
    reviewId = parseReviewId(params.get('reviewId'));
    if (!reviewId)
        return;
    isEditMode = true;
    const pageTitle = document.getElementById('pageTitle');
    const submitBtn = document.getElementById('submitBtn');
    if (pageTitle)
        pageTitle.textContent = '리뷰 수정';
    if (submitBtn)
        submitBtn.textContent = '수정하기';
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
                const existingMyReview = await fetchMyReview(formData.book_id);
                if (existingMyReview) {
                    alert('한 계정당 같은 책에는 리뷰를 1개만 작성할 수 있습니다. 기존 리뷰 수정 화면으로 이동합니다.');
                    window.location.href = `/review-write.html?bookId=${formData.book_id}&reviewId=${existingMyReview.id}`;
                    return;
                }
                await createReview(formData);
                alert('리뷰가 등록되었습니다.');
            }
            window.location.href = `/book-detail.html?id=${formData.book_id}&tab=reviews`;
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
async function initReviewWrite() {
    console.log('🎬 ChaekMate Review Write 초기화 시작...');
    if (!checkLoginStatus()) {
        currentBookId = getBookIdFromUrl();
        if (currentBookId) {
            await loadBookInfo();
        }
        applyLoginBlurGuard({
            targets: ['.review-layout', '#footer-actions'],
            overlayContainer: '.main',
            message: '리뷰 작성은 로그인 후 이용할 수 있습니다.',
            title: '리뷰 작성 잠금',
        });
        return;
    }
    currentBookId = getBookIdFromUrl();
    checkEditModeFromUrl();
    if (isEditMode) {
        if (!reviewId) {
            alert('유효한 리뷰 정보가 없습니다.');
            window.location.href = '/home.html';
            return;
        }
        try {
            editingReview = await fetchReviewById(reviewId);
        }
        catch (error) {
            alert(error instanceof Error ? error.message : '리뷰 정보를 불러올 수 없습니다.');
            window.location.href = currentBookId ? `/book-detail.html?id=${currentBookId}&tab=reviews` : '/home.html';
            return;
        }
        if (!editingReview.is_mine) {
            alert('본인 리뷰만 수정할 수 있습니다.');
            window.location.href = `/book-detail.html?id=${editingReview.book_id}&tab=reviews`;
            return;
        }
        if (!currentBookId)
            currentBookId = editingReview.book_id;
    }
    if (!currentBookId) {
        alert('유효한 도서 정보가 없습니다.');
        window.location.href = '/home.html';
        return;
    }
    if (!isEditMode) {
        const existingMyReview = await fetchMyReview(currentBookId);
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
    await loadBookInfo();
    if (isEditMode && editingReview) {
        setFormData(editingReview);
    }
    console.log('✨ ChaekMate Review Write 초기화 완료!');
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        void initReviewWrite();
    });
}
else {
    void initReviewWrite();
}
export { initReviewWrite };
