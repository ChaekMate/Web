console.log('ChaekMate MyPage loaded');

const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const REVIEWS_PAGE_SIZE = 6;
const WISHLIST_PAGE_SIZE = 8;
const DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';

interface MyPageBook {
    id: number;
    title: string;
    author: string;
    publisher: string;
    cover_image: string;
    price: number;
    rating: number;
}

interface MyPageOverviewResponse {
    success: boolean;
    data: {
        profile: {
            id: number;
            name: string;
            email: string;
            profile_image?: string;
            joined_at: string | null;
        };
        stats: {
            reviews: number;
            wishlist: number;
            following: number;
        };
        recent_reviews: Array<{
            id: number;
            created_at: string | null;
            message: string;
            summary: string;
            theme: string;
            book: MyPageBook | null;
        }>;
        recent_wishlist: MyPageBook[];
        reading_records: Array<{
            id: number;
            created_at: string | null;
            theme: string;
            message: string;
        }>;
        analysis: {
            theme_distribution: Array<{ label: string; value: number }>;
            note: string;
        };
        settings: {
            email_notice: boolean;
            sms_notice: boolean;
            marketing_notice: boolean;
        };
    };
}

interface SettingsPatchResponse {
    success: boolean;
    data: {
        email_notice: boolean;
        sms_notice: boolean;
        marketing_notice: boolean;
    };
}

interface AvatarPatchResponse {
    success: boolean;
    data: {
        profile_image: string;
    };
}

interface PaginationMeta {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
    has_prev: boolean;
    has_next: boolean;
}

interface ReviewsPageResponse {
    success: boolean;
    data: {
        items: Array<{
            id: number;
            created_at: string | null;
            message: string;
            summary: string;
            theme: string;
            book: MyPageBook | null;
        }>;
        pagination: PaginationMeta;
    };
}

interface WishlistPageResponse {
    success: boolean;
    data: {
        items: MyPageBook[];
        pagination: PaginationMeta;
    };
}

let reviewPagination: PaginationMeta = {
    page: 1,
    limit: REVIEWS_PAGE_SIZE,
    total: 0,
    total_pages: 0,
    has_prev: false,
    has_next: false,
};

let wishlistPagination: PaginationMeta = {
    page: 1,
    limit: WISHLIST_PAGE_SIZE,
    total: 0,
    total_pages: 0,
    has_prev: false,
    has_next: false,
};

function getAuthHeaders(): HeadersInit {
    const token = localStorage.getItem('access_token');
    if (!token) return { 'Content-Type': 'application/json' };

    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
    };
}

function ensureLogin(): boolean {
    const token = localStorage.getItem('access_token');
    if (token) return true;

    alert('로그인이 필요합니다.');
    window.location.href = '/login.html';
    return false;
}

function twoDigit(value: number): string {
    return value < 10 ? `0${value}` : `${value}`;
}

function formatDate(isoDate: string | null): string {
    if (!isoDate) return '-';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '-';
    return `${date.getFullYear()}.${twoDigit(date.getMonth() + 1)}`;
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function renderProfile(data: MyPageOverviewResponse['data']): void {
    const profileName = document.getElementById('profileName');
    const profileEmail = document.getElementById('profileEmail');
    const profileJoined = document.getElementById('profileJoined');
    const statReviews = document.getElementById('statReviews');
    const statWishlist = document.getElementById('statWishlist');
    const statFollowing = document.getElementById('statFollowing');
    const profileAvatar = document.getElementById('profileAvatar') as HTMLImageElement | null;

    if (profileName) profileName.textContent = data.profile.name;
    if (profileEmail) profileEmail.textContent = data.profile.email;
    if (profileJoined) profileJoined.textContent = `가입일 ${data.profile.joined_at ? formatDate(data.profile.joined_at) : '-'}`;
    if (statReviews) statReviews.textContent = String(data.stats.reviews);
    if (statWishlist) statWishlist.textContent = String(data.stats.wishlist);
    if (statFollowing) statFollowing.textContent = String(data.stats.following);
    if (profileAvatar) profileAvatar.src = data.profile.profile_image || DEFAULT_PROFILE_IMAGE;
}

function renderReviews(items: ReviewsPageResponse['data']['items']): void {
    const reviewsGrid = document.getElementById('reviewsGrid');
    if (!reviewsGrid) return;

    if (items.length === 0) {
        reviewsGrid.innerHTML = '<div class="empty-state">추천 히스토리가 아직 없습니다.</div>';
        return;
    }

    reviewsGrid.innerHTML = items
        .map((review) => {
            const bookTitle = escapeHtml(review.book?.title || '추천 기록');
            const bookAuthor = escapeHtml(review.book?.author || '-');
            const bookCover = escapeHtml(review.book?.cover_image || 'https://via.placeholder.com/120x160?text=Book');
            const summary = escapeHtml(review.summary || review.message || '-');
            const theme = escapeHtml((review.theme || 'growth').toUpperCase());

            return `
                <article class="review-card" data-history-id="${review.id}">
                    <div class="review-head">
                        <span class="review-date">${formatDate(review.created_at)}</span>
                        <span class="review-stars">${theme}</span>
                    </div>
                    <div class="review-book">
                        <img src="${bookCover}" alt="${bookTitle}">
                        <div>
                            <h3 title="${bookTitle}">${bookTitle}</h3>
                            <p title="${bookAuthor}">${bookAuthor}</p>
                        </div>
                    </div>
                    <p class="review-body">${summary}</p>
                    <div class="review-foot">
                        <div class="icon-row">
                            <i class="fa-regular fa-heart"></i>
                            <i class="fa-regular fa-comment"></i>
                        </div>
                        <button class="link-btn" type="button" data-history-id="${review.id}">READ MORE</button>
                    </div>
                </article>
            `;
        })
        .join('');

    reviewsGrid.querySelectorAll('.link-btn[data-history-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const historyId = (btn as HTMLElement).getAttribute('data-history-id');
            if (!historyId) return;
            window.location.href = `/ai-recommend.html#history-${historyId}`;
        });
    });
}

function renderWishlist(items: MyPageBook[], totalCount?: number): void {
    const wishlistGrid = document.getElementById('wishlistGrid');
    const viewAllBtn = document.getElementById('wishlistViewAllBtn');
    if (!wishlistGrid) return;

    if (items.length === 0) {
        wishlistGrid.innerHTML = '<div class="empty-state">위시리스트에 담긴 도서가 없습니다.</div>';
    } else {
        wishlistGrid.innerHTML = items
            .map(
                (book) => `
                <article class="wish-item" data-book-id="${book.id}">
                    <img src="${escapeHtml(book.cover_image)}" alt="${escapeHtml(book.title)}">
                    <h4 title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</h4>
                    <p title="${escapeHtml(book.author)}">${escapeHtml(book.author)}</p>
                </article>
            `,
            )
            .join('');

        wishlistGrid.querySelectorAll('.wish-item').forEach((item) => {
            item.addEventListener('click', () => {
                const bookId = item.getAttribute('data-book-id');
                if (bookId) window.location.href = `/book-detail.html?id=${bookId}`;
            });
        });
    }

    if (viewAllBtn) {
        const count = typeof totalCount === 'number' ? totalCount : 0;
        viewAllBtn.textContent = `VIEW ALL (${count})`;
        viewAllBtn.onclick = () => {
            window.location.href = '/wishlist.html';
        };
    }
}

function renderRecords(data: MyPageOverviewResponse['data']): void {
    const analysisMeters = document.getElementById('analysisMeters');
    const analysisNote = document.getElementById('analysisNote');
    const recordsList = document.getElementById('recordsList');

    if (analysisMeters) {
        analysisMeters.innerHTML = data.analysis.theme_distribution
            .map(
                (item) => `
                <div class="meter-item">
                    <div class="meter-top"><span>${escapeHtml(item.label)}</span><span>${item.value}%</span></div>
                    <div class="meter-track"><div class="meter-fill" style="width:${item.value}%"></div></div>
                </div>
            `,
            )
            .join('');
    }

    if (analysisNote) analysisNote.textContent = data.analysis.note;

    if (recordsList) {
        if (data.reading_records.length === 0) {
            recordsList.innerHTML = '<div class="empty-state">기록된 추천 활동이 없습니다.</div>';
        } else {
            recordsList.innerHTML = data.reading_records
                .map(
                    (record) => `
                    <article class="record-item">
                        <div class="record-top">
                            <span class="record-theme">${escapeHtml((record.theme || 'growth').toUpperCase())}</span>
                            <span class="record-date">${formatDate(record.created_at)}</span>
                        </div>
                        <p class="record-message" title="${escapeHtml(record.message || '')}">${escapeHtml(record.message || '')}</p>
                    </article>
                `,
                )
                .join('');
        }
    }
}

function applySettings(data: MyPageOverviewResponse['data']): void {
    const emailNotice = document.getElementById('emailNoticeToggle') as HTMLInputElement | null;
    const smsNotice = document.getElementById('smsNoticeToggle') as HTMLInputElement | null;
    const marketingNotice = document.getElementById('marketingNoticeToggle') as HTMLInputElement | null;

    if (emailNotice) emailNotice.checked = data.settings.email_notice;
    if (smsNotice) smsNotice.checked = data.settings.sms_notice;
    if (marketingNotice) marketingNotice.checked = data.settings.marketing_notice;
}

function updatePaginationUI(prefix: 'reviews' | 'wishlist', meta: PaginationMeta): void {
    const info = document.getElementById(`${prefix}PageInfo`);
    const prev = document.getElementById(`${prefix}PrevBtn`) as HTMLButtonElement | null;
    const next = document.getElementById(`${prefix}NextBtn`) as HTMLButtonElement | null;

    if (info) {
        const totalPages = meta.total_pages > 0 ? meta.total_pages : 1;
        info.textContent = `${meta.page} / ${totalPages}`;
    }
    if (prev) prev.disabled = !meta.has_prev;
    if (next) next.disabled = !meta.has_next;
}

async function saveSettings(): Promise<void> {
    const emailNotice = document.getElementById('emailNoticeToggle') as HTMLInputElement | null;
    const smsNotice = document.getElementById('smsNoticeToggle') as HTMLInputElement | null;
    const marketingNotice = document.getElementById('marketingNoticeToggle') as HTMLInputElement | null;

    if (!emailNotice || !smsNotice || !marketingNotice) return;

    const response = await fetch(`${API_BASE_URL}/mypage/settings`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({
            email_notice: emailNotice.checked,
            sms_notice: smsNotice.checked,
            marketing_notice: marketingNotice.checked,
        }),
    });

    if (response.status === 401) {
        alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
        window.location.href = '/login.html';
        return;
    }

    const result: SettingsPatchResponse = await response.json();
    if (!response.ok || !result.success) {
        throw new Error('설정 저장에 실패했습니다.');
    }
}

function initSettingsActions(): void {
    const toggleIds = ['emailNoticeToggle', 'smsNoticeToggle', 'marketingNoticeToggle'];

    toggleIds.forEach((id) => {
        const toggle = document.getElementById(id) as HTMLInputElement | null;
        if (!toggle) return;

        toggle.addEventListener('change', async () => {
            try {
                await saveSettings();
            } catch (error) {
                console.error(error);
                alert('설정 저장 중 오류가 발생했습니다.');
            }
        });
    });
}

async function loadReviewPage(page: number): Promise<void> {
    const response = await fetch(
        `${API_BASE_URL}/mypage/reviews?page=${page}&limit=${REVIEWS_PAGE_SIZE}`,
        { headers: getAuthHeaders() },
    );

    if (response.status === 401) {
        alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
        window.location.href = '/login.html';
        return;
    }

    const result: ReviewsPageResponse = await response.json();
    if (!response.ok || !result.success) {
        throw new Error('리뷰 목록을 불러오지 못했습니다.');
    }

    reviewPagination = result.data.pagination;
    renderReviews(result.data.items);
    updatePaginationUI('reviews', reviewPagination);
}

async function loadWishlistPage(page: number): Promise<void> {
    const response = await fetch(
        `${API_BASE_URL}/mypage/wishlist?page=${page}&limit=${WISHLIST_PAGE_SIZE}`,
        { headers: getAuthHeaders() },
    );

    if (response.status === 401) {
        alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
        window.location.href = '/login.html';
        return;
    }

    const result: WishlistPageResponse = await response.json();
    if (!response.ok || !result.success) {
        throw new Error('위시리스트를 불러오지 못했습니다.');
    }

    wishlistPagination = result.data.pagination;
    renderWishlist(result.data.items, wishlistPagination.total);
    updatePaginationUI('wishlist', wishlistPagination);
}

function initPaginationActions(): void {
    const reviewsPrevBtn = document.getElementById('reviewsPrevBtn');
    const reviewsNextBtn = document.getElementById('reviewsNextBtn');
    const wishlistPrevBtn = document.getElementById('wishlistPrevBtn');
    const wishlistNextBtn = document.getElementById('wishlistNextBtn');

    reviewsPrevBtn?.addEventListener('click', async () => {
        if (!reviewPagination.has_prev) return;
        await loadReviewPage(reviewPagination.page - 1);
    });

    reviewsNextBtn?.addEventListener('click', async () => {
        if (!reviewPagination.has_next) return;
        await loadReviewPage(reviewPagination.page + 1);
    });

    wishlistPrevBtn?.addEventListener('click', async () => {
        if (!wishlistPagination.has_prev) return;
        await loadWishlistPage(wishlistPagination.page - 1);
    });

    wishlistNextBtn?.addEventListener('click', async () => {
        if (!wishlistPagination.has_next) return;
        await loadWishlistPage(wishlistPagination.page + 1);
    });
}

async function loadMyPageOverview(): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/mypage/overview`, {
        headers: getAuthHeaders(),
    });

    if (response.status === 401) {
        alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
        window.location.href = '/login.html';
        return;
    }

    const result: MyPageOverviewResponse = await response.json();
    if (!result.success) {
        throw new Error('마이페이지 데이터를 불러오지 못했습니다.');
    }

    renderProfile(result.data);
    renderRecords(result.data);
    applySettings(result.data);
}

function initTabs(): void {
    const tabs = document.querySelectorAll('.profile-tab');
    const panels = document.querySelectorAll('.mypage-panel');

    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            const tabName = tab.getAttribute('data-tab');
            if (!tabName) return;

            tabs.forEach((item) => item.classList.remove('active'));
            panels.forEach((panel) => panel.classList.remove('active'));

            tab.classList.add('active');

            const target = document.getElementById(`${tabName}Tab`);
            target?.classList.add('active');

            window.history.replaceState({}, '', `#${tabName}`);
        });
    });
}

function initSearch(): void {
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

function initActions(): void {
    const editProfileBtn = document.getElementById('editProfileBtn');
    const avatarEditBtn = document.querySelector('.avatar-edit');
    const avatarFileInput = document.getElementById('avatarFileInput') as HTMLInputElement | null;
    const profileAvatar = document.getElementById('profileAvatar') as HTMLImageElement | null;
    const changePasswordBtn = document.getElementById('changePasswordBtn');
    const deleteAccountBtn = document.getElementById('deleteAccountBtn');

    avatarEditBtn?.addEventListener('click', () => {
        avatarFileInput?.click();
    });

    avatarFileInput?.addEventListener('change', async () => {
        const file = avatarFileInput.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            alert('이미지 파일만 선택할 수 있습니다.');
            avatarFileInput.value = '';
            return;
        }
        const maxBytes = 5 * 1024 * 1024;
        if (file.size > maxBytes) {
            alert('이미지 파일 크기는 5MB 이하만 가능합니다.');
            avatarFileInput.value = '';
            return;
        }

        try {
            const token = localStorage.getItem('access_token');
            const formData = new FormData();
            formData.append('file', file);

            const response = await fetch(`${API_BASE_URL}/mypage/avatar/upload`, {
                method: 'POST',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: formData,
            });
            const result: AvatarPatchResponse = await response.json();

            if (!response.ok || !result.success) {
                throw new Error('프로필 사진 변경에 실패했습니다.');
            }

            if (profileAvatar) profileAvatar.src = result.data.profile_image || DEFAULT_PROFILE_IMAGE;

            const userInfoStr = localStorage.getItem('userInfo');
            if (userInfoStr) {
                const userInfo = JSON.parse(userInfoStr);
                userInfo.profileImage = result.data.profile_image || DEFAULT_PROFILE_IMAGE;
                localStorage.setItem('userInfo', JSON.stringify(userInfo));
            }

            alert('프로필 사진이 수정되었습니다.');
        } catch (error) {
            console.error(error);
            alert('프로필 사진 수정 중 오류가 발생했습니다.');
        } finally {
            avatarFileInput.value = '';
        }
    });

    editProfileBtn?.addEventListener('click', async () => {
        const currentName = (document.getElementById('profileName')?.textContent || '').trim();
        const nextName = prompt('변경할 이름을 입력하세요.', currentName);
        if (!nextName) return;

        try {
            const response = await fetch(`${API_BASE_URL}/mypage/profile`, {
                method: 'PATCH',
                headers: getAuthHeaders(),
                body: JSON.stringify({ name: nextName }),
            });
            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.detail || '이름 변경에 실패했습니다.');
            }

            const profileName = document.getElementById('profileName');
            if (profileName) profileName.textContent = result.data.name;

            const userInfoStr = localStorage.getItem('userInfo');
            if (userInfoStr) {
                const userInfo = JSON.parse(userInfoStr);
                userInfo.username = result.data.name;
                localStorage.setItem('userInfo', JSON.stringify(userInfo));
            }

            alert('이름이 수정되었습니다.');
        } catch (error) {
            console.error(error);
            alert('이름 수정 중 오류가 발생했습니다.');
        }
    });

    changePasswordBtn?.addEventListener('click', () => {
        window.location.href = '/find-password.html';
    });

    deleteAccountBtn?.addEventListener('click', () => {
        if (confirm('정말로 회원 탈퇴하시겠습니까?')) {
            alert('회원 탈퇴 기능은 준비 중입니다.');
        }
    });
}

function handleUrlHash(): void {
    const hash = window.location.hash.replace('#', '').trim();
    if (!hash) return;

    const targetTab = document.querySelector(`.profile-tab[data-tab="${hash}"]`) as HTMLElement | null;
    targetTab?.click();
}

async function initMyPage(): Promise<void> {
    if (!ensureLogin()) return;

    initTabs();
    initSearch();
    initActions();
    initSettingsActions();
    initPaginationActions();
    handleUrlHash();

    try {
        await loadMyPageOverview();
        await Promise.all([loadReviewPage(1), loadWishlistPage(1)]);
    } catch (error) {
        console.error('MyPage load failed:', error);
        alert('마이페이지 데이터를 불러오지 못했습니다.');
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initMyPage();
    });
} else {
    initMyPage();
}

export { initMyPage };
