console.log('📚 ChaekMate Bestseller 로드 완료!');
const BESTSELLER_API_BASE_URL = 'http://localhost:8000/api/v1';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
// 현재 필터 상태
let currentFilters = {
    period: 'all',
    theme: 'all'
};
// API 호출: 베스트셀러 조회
async function loadBestsellers() {
    console.log(`베스트셀러 로드: 기간=${currentFilters.period}, 테마=${currentFilters.theme}`);
    showLoading();
    try {
        // 쿼리 파라미터 구성
        const params = new URLSearchParams({
            limit: '20'
        });
        // period가 'all'이 아닐 때만 추가
        if (currentFilters.period !== 'all') {
            params.append('period', currentFilters.period);
        }
        // 테마 필터
        if (currentFilters.theme && currentFilters.theme !== 'all') {
            params.append('theme', currentFilters.theme);
        }
        const response = await fetch(`${BESTSELLER_API_BASE_URL}/books/popular?${params.toString()}`);
        const data = await response.json();
        hideLoading();
        if (data.success && data.data.length > 0) {
            renderBooks(data.data);
        }
        else {
            showEmptyState();
        }
    }
    catch (error) {
        console.error('베스트셀러 로드 에러:', error);
        hideLoading();
        showEmptyState();
    }
}
// 도서 렌더링
function renderBooks(books) {
    const booksGrid = document.getElementById('booksGrid');
    if (!booksGrid)
        return;
    const localRatingMap = buildLocalRatingMap();
    const html = books.map((book) => {
        const displayRating = resolveDisplayRating(book.id, localRatingMap);
        return `
            <div class="book-card" data-book-id="${book.id}">
                <div class="book-badge rank-badge">${book.ranking}</div>
                <div class="book-cover">
                    <img src="${book.cover_image}" alt="${book.title}">
                </div>
                <div class="book-info">
                    <p class="book-category">${getThemeLabel(book.theme)}</p>
                    <h3 class="book-title">${book.title}</h3>
                    <p class="book-author">${book.author}</p>
                    <p class="book-publisher">${book.publisher}</p>
                    <div class="book-rating">
                        <span class="stars">${getStarRating(displayRating)}</span>
                        <span class="rating-score">${displayRating.toFixed(1)}</span>
                    </div>
                    <p class="book-price">
                        <span class="price">${book.price.toLocaleString()}원</span>
                    </p>
                </div>
            </div>
        `;
    }).join('');
    booksGrid.innerHTML = html;
    // 책 클릭 이벤트 다시 등록
    initBookClick();
    console.log('✅ 베스트셀러 렌더링 완료:', books.length);
}
// 테마 코드를 한글 레이블로 변환
function getThemeLabel(theme) {
    const themeLabels = {
        'work': '일과 성장',
        'healing': '힐링과 위로',
        'growth': '자기계발',
        'goals': '목표 달성'
    };
    return themeLabels[theme] || theme;
}
function toSafeRating(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric))
        return 0;
    return Math.max(0, Math.min(5, numeric));
}
function parseLocalStoredReview(value) {
    var _a, _b;
    if (!value || typeof value !== 'object')
        return null;
    const item = value;
    const bookId = Number.parseInt(String((_a = item.bookId) !== null && _a !== void 0 ? _a : ''), 10);
    const rating = Number.parseInt(String((_b = item.rating) !== null && _b !== void 0 ? _b : ''), 10);
    if (!Number.isFinite(bookId) || bookId <= 0)
        return null;
    if (!Number.isFinite(rating) || rating < 1 || rating > 5)
        return null;
    return { bookId, rating };
}
function buildLocalRatingMap() {
    const map = new Map();
    const raw = localStorage.getItem(LOCAL_REVIEW_STORAGE_KEY);
    if (!raw)
        return new Map();
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed))
            return new Map();
        parsed
            .map(parseLocalStoredReview)
            .filter((item) => item !== null)
            .forEach((review) => {
            const current = map.get(review.bookId) || { sum: 0, count: 0 };
            current.sum += review.rating;
            current.count += 1;
            map.set(review.bookId, current);
        });
    }
    catch (error) {
        console.warn('로컬 리뷰 파싱 실패:', error);
        return new Map();
    }
    const averaged = new Map();
    map.forEach((value, key) => {
        averaged.set(key, {
            average: value.count > 0 ? value.sum / value.count : 0,
            count: value.count
        });
    });
    return averaged;
}
function resolveDisplayRating(bookId, localRatingMap) {
    const local = localRatingMap.get(bookId);
    if (!local || local.count <= 0)
        return 0;
    return toSafeRating(local.average);
}
// 별점 생성
function getStarRating(rating) {
    const safeRating = toSafeRating(rating);
    const fullStars = Math.floor(safeRating);
    const emptyStars = 5 - fullStars;
    return '★'.repeat(fullStars) + '☆'.repeat(emptyStars);
}
// 로딩 표시
function showLoading() {
    const booksGrid = document.getElementById('booksGrid');
    if (booksGrid) {
        booksGrid.innerHTML = '<p style="text-align: center; padding: 100px 0; font-size: 18px; color: #666;">로딩 중...</p>';
    }
}
// 로딩 숨기기
function hideLoading() {
    // renderBooks에서 처리됨
}
// 빈 상태 표시
function showEmptyState() {
    const booksGrid = document.getElementById('booksGrid');
    if (booksGrid) {
        booksGrid.innerHTML = '<p style="text-align: center; padding: 100px 0; font-size: 18px; color: #666;">선택한 조건의 베스트셀러가 없습니다.</p>';
    }
}
// 검색 기능
function initSearch() {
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
// 필터 기능
function initFilters() {
    // 기간 필터
    const periodBtns = document.querySelectorAll('.period-btn');
    periodBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // 모든 버튼에서 active 제거
            periodBtns.forEach(b => b.classList.remove('active'));
            // 클릭한 버튼에 active 추가
            btn.classList.add('active');
            // 기간 필터 업데이트
            const period = btn.getAttribute('data-period');
            if (period) {
                currentFilters.period = period;
                console.log('📅 기간 필터 변경:', period);
                loadBestsellers();
            }
        });
    });
    // 테마 필터
    const themeSelect = document.getElementById('themeFilter');
    if (themeSelect) {
        themeSelect.addEventListener('change', () => {
            currentFilters.theme = themeSelect.value;
            console.log('🔍 테마 필터 변경:', themeSelect.value);
            loadBestsellers();
        });
    }
    console.log('✅ 필터 기능 초기화 완료');
}
// 책 클릭 이벤트
function initBookClick() {
    const bookCards = document.querySelectorAll('.book-card');
    bookCards.forEach(card => {
        card.addEventListener('click', () => {
            const bookId = card.getAttribute('data-book-id');
            if (bookId) {
                window.location.href = `/book-detail.html?id=${bookId}`;
            }
        });
    });
    console.log('✅ 책 클릭 이벤트 초기화 완료');
}
// 메인 초기화
function initBestseller() {
    console.log('🎬 ChaekMate Bestseller 초기화 시작...');
    initSearch();
    initFilters();
    loadBestsellers();
    console.log('✨ ChaekMate Bestseller 초기화 완료!');
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBestseller);
}
else {
    initBestseller();
}
export {};
