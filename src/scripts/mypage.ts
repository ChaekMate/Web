console.log('ChaekMate MyPage loaded');

const API_BASE_URL = 'http://localhost:8000/api/v1';
const REVIEWS_PAGE_SIZE = 6;
const DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const TASTE_PROFILE_SETUP_PATH = '/taste-profile-setup.html';
const THEME_LABEL_MAP: Record<string, string> = {
    work: '업무',
    healing: '힐링',
    growth: '성장',
    goals: '목표',
};
const TASTE_TEXT_LABEL_MAP: Record<string, string> = {
    work: '업무',
    healing: '힐링',
    growth: '성장',
    goals: '목표',
    'self-improvement': '자기계발',
    humanities: '인문',
    essay: '에세이',
    economics: '경제/경영',
    business: '경제/경영',
    psychology: '심리',
    science: '과학',
    fiction: '소설',
    novel: '소설',
    history: '역사',
};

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
            nickname?: string | null;
            email: string;
            phone_number?: string | null;
            birth_date?: string | null;
            gender?: string | null;
            profile_completed?: boolean;
            profile_image?: string;
            joined_at: string | null;
        };
        stats: {
            followers: number;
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
            rating?: number;
            book: MyPageBook | null;
        }>;
        recent_wishlist: MyPageBook[];
        reading_records: Array<{
            id: string;
            created_at: string | null;
            activity_type: string;
            activity_label: string;
            message: string;
            sentence_id?: number | null;
        }>;
        analysis: {
            theme_distribution: Array<{ label: string; value: number }>;
            note: string;
        };
        personalization_consent?: {
            status?: 'pending' | 'agreed' | 'declined';
            can_use_personalization?: boolean;
            consented_at?: string | null;
            declined_at?: string | null;
            updated_at?: string | null;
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
            rating?: number;
            book: MyPageBook | null;
        }>;
        pagination: PaginationMeta;
    };
}

interface WeightedPreference {
    name: string;
    weight: number;
}

interface TasteProfileSummary {
    source_book_ids?: number[];
    source_explicit_count?: number;
    preferred_themes?: WeightedPreference[];
    preferred_categories?: WeightedPreference[];
    confidence_score?: number;
    summary?: string | null;
    updated_at?: string | null;
}

type TasteProfileFetchStatus = 'ok' | 'not_found' | 'unauthorized' | 'error';

interface TasteProfileFetchResult {
    status: TasteProfileFetchStatus;
    data?: TasteProfileSummary;
}

type PersonalizationConsentStatus = 'pending' | 'agreed' | 'declined';

interface PersonalizationConsentResponse {
    success: boolean;
    status: PersonalizationConsentStatus;
    can_use_personalization: boolean;
}

type MyPageTabName = 'reviews' | 'records' | 'analysis' | 'settings';

let reviewPagination: PaginationMeta = {
    page: 1,
    limit: REVIEWS_PAGE_SIZE,
    total: 0,
    total_pages: 0,
    has_prev: false,
    has_next: false,
};

let tasteProfileResultCache: TasteProfileFetchResult | null = null;
let personalizationConsentCache: PersonalizationConsentStatus | null = null;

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

function formatFullDate(isoDate: string | null | undefined): string {
    if (!isoDate) return '-';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '-';
    return `${date.getFullYear()}.${twoDigit(date.getMonth() + 1)}.${twoDigit(date.getDate())}`;
}

function toKoreanThemeLabel(label: string | null | undefined): string {
    const raw = (label || '').trim();
    if (!raw) return '-';

    const normalized = raw.toLowerCase().replace(/^#/, '');
    return THEME_LABEL_MAP[normalized] || raw;
}

function localizeTasteText(rawText: string | null | undefined): string {
    const raw = (rawText || '').trim();
    if (!raw) return '';

    let localized = raw;
    Object.entries(TASTE_TEXT_LABEL_MAP).forEach(([key, value]) => {
        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        localized = localized.replace(new RegExp(`\\b${escapedKey}\\b`, 'gi'), value);
    });
    return localized;
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function normalizeConsentStatus(status: string | null | undefined): PersonalizationConsentStatus {
    const normalized = (status || '').trim().toLowerCase();
    if (normalized === 'agreed' || normalized === 'declined' || normalized === 'pending') {
        return normalized;
    }
    return 'pending';
}

function renderProfile(data: MyPageOverviewResponse['data']): void {
    const profileName = document.getElementById('profileName');
    const profileEmail = document.getElementById('profileEmail');
    const profileJoined = document.getElementById('profileJoined');
    const statFollowers = document.getElementById('statFollowers');
    const statFollowing = document.getElementById('statFollowing');
    const profileAvatar = document.getElementById('profileAvatar') as HTMLImageElement | null;

    if (profileName) profileName.textContent = data.profile.name;
    if (profileEmail) profileEmail.textContent = data.profile.email;
    if (profileJoined) profileJoined.textContent = `가입일 ${data.profile.joined_at ? formatDate(data.profile.joined_at) : '-'}`;
    if (statFollowers) statFollowers.textContent = String(data.stats.followers ?? 0);
    if (statFollowing) statFollowing.textContent = String(data.stats.following);
    if (profileAvatar) profileAvatar.src = data.profile.profile_image || DEFAULT_PROFILE_IMAGE;
}

function renderReviews(items: ReviewsPageResponse['data']['items']): void {
    const reviewsGrid = document.getElementById('reviewsGrid');
    if (!reviewsGrid) return;

    if (items.length === 0) {
        reviewsGrid.innerHTML = '<div class="empty-state">등록한 도서 리뷰가 아직 없습니다.</div>';
        return;
    }

    reviewsGrid.innerHTML = items
        .map((review) => {
            const bookTitle = escapeHtml(review.book?.title || '도서 정보 없음');
            const bookAuthor = escapeHtml(review.book?.author || '-');
            const bookCover = escapeHtml(review.book?.cover_image || 'https://via.placeholder.com/120x160?text=Book');
            const summary = escapeHtml(review.summary || review.message || '-');
            const rating = Number(review.rating || 0);
            const badgeText = rating > 0 ? `별점 ${rating}점` : escapeHtml(review.theme || '리뷰');
            const bookId = Number(review.book?.id || 0);
            const reviewId = Number(review.id || 0);
            const clickableClass = bookId > 0 ? ' is-clickable' : '';
            const interactionAttrs = bookId > 0
                ? `data-book-id="${bookId}" data-review-id="${reviewId}" tabindex="0" role="button" aria-label="${bookTitle} 리뷰 보기"`
                : '';

            return `
                <article class="review-card${clickableClass}" data-review-id="${review.id}" ${interactionAttrs}>
                    <div class="review-head">
                        <span class="review-date">${formatDate(review.created_at)}</span>
                        <span class="review-stars">${badgeText}</span>
                    </div>
                    <div class="review-book">
                        <img src="${bookCover}" alt="${bookTitle}">
                        <div>
                            <h3 title="${bookTitle}">${bookTitle}</h3>
                            <p title="${bookAuthor}">${bookAuthor}</p>
                        </div>
                    </div>
                    <p class="review-body">${summary}</p>
                </article>
            `;
        })
        .join('');

    const navigateToReview = (target: HTMLElement): void => {
        const bookId = Number(target.getAttribute('data-book-id') || 0);
        const reviewId = Number(target.getAttribute('data-review-id') || 0);
        if (!bookId) return;
        const reviewQuery = reviewId > 0 ? `&targetReviewId=${reviewId}` : '';
        window.location.href = `/book-detail.html?id=${bookId}&tab=reviews${reviewQuery}`;
    };

    reviewsGrid.querySelectorAll('.review-card[data-book-id]').forEach((card) => {
        card.addEventListener('click', () => {
            navigateToReview(card as HTMLElement);
        });

        card.addEventListener('keydown', (event: Event) => {
            const keyEvent = event as KeyboardEvent;
            if (keyEvent.key !== 'Enter' && keyEvent.key !== ' ') return;
            keyEvent.preventDefault();
            navigateToReview(card as HTMLElement);
        });
    });
}

function clampPercent(value: number): number {
    if (Number.isNaN(value)) return 0;
    return Math.max(0, Math.min(100, Math.round(value)));
}

function toPreferenceMeters(items: WeightedPreference[], useThemeLabel = false): Array<{ label: string; value: number }> {
    return items
        .filter((item) => Number.isFinite(item.weight))
        .map((item) => {
            const normalizedName = (item.name || '').trim();
            const lowerName = normalizedName.toLowerCase();
            const mappedLabel = useThemeLabel ? toKoreanThemeLabel(lowerName) : localizeTasteText(normalizedName);
            return {
                label: mappedLabel || '-',
                value: clampPercent(item.weight * 100),
            };
        })
        .sort((a, b) => b.value - a.value)
        .slice(0, 4);
}

function renderAnalysisMeters(items: Array<{ label: string; value: number }>): void {
    const analysisMeters = document.getElementById('analysisMeters');
    if (!analysisMeters) return;

    if (items.length === 0) {
        analysisMeters.innerHTML = '<div class="empty-state">독서 성향 데이터가 아직 충분하지 않습니다.</div>';
        return;
    }

    analysisMeters.innerHTML = items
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

function renderFallbackAnalysis(analysis: MyPageOverviewResponse['data']['analysis']): void {
    const analysisNote = document.getElementById('analysisNote');

    renderAnalysisMeters(
        analysis.theme_distribution.map((item) => ({
            label: toKoreanThemeLabel(item.label),
            value: item.value,
        })),
    );
    if (analysisNote) analysisNote.textContent = localizeTasteText(analysis.note);
}

function renderTasteProfileAnalysis(profile: TasteProfileSummary): void {
    const preferredThemes = Array.isArray(profile.preferred_themes) ? profile.preferred_themes : [];
    const preferredCategories = Array.isArray(profile.preferred_categories) ? profile.preferred_categories : [];
    const meters = preferredThemes.length > 0
        ? toPreferenceMeters(preferredThemes, true)
        : toPreferenceMeters(preferredCategories);
    renderAnalysisMeters(meters);

    const analysisNote = document.getElementById('analysisNote');
    if (!analysisNote) return;

    const profileSummary = localizeTasteText((profile.summary || '').trim()) || '등록된 독서 성향을 바탕으로 분석 결과를 표시합니다.';
    const confidenceScore = typeof profile.confidence_score === 'number'
        ? `신뢰도 ${clampPercent(profile.confidence_score * 100)}%`
        : '';
    const sourceCountValue = typeof profile.source_explicit_count === 'number'
        ? profile.source_explicit_count
        : Array.isArray(profile.source_book_ids)
            ? profile.source_book_ids.length
            : 0;
    const sourceCountText = sourceCountValue > 0 ? `기반 도서 ${sourceCountValue}권` : '';
    const updatedAtText = profile.updated_at ? `업데이트 ${formatFullDate(profile.updated_at)}` : '';
    const detailText = [confidenceScore, sourceCountText, updatedAtText].filter(Boolean).join(' · ');

    analysisNote.textContent = detailText ? `${profileSummary} (${detailText})` : profileSummary;
}

function getRecordActivityMeta(activityType: string | null | undefined): { label: string; iconClass: string; badgeClass: string } {
    const normalized = (activityType || '').trim().toLowerCase();
    if (normalized === 'post') {
        return { label: '글 작성', iconClass: 'fa-solid fa-pen-nib', badgeClass: 'post' };
    }
    if (normalized === 'comment') {
        return { label: '댓글 등록', iconClass: 'fa-regular fa-comment-dots', badgeClass: 'comment' };
    }
    if (normalized === 'like') {
        return { label: '좋아요', iconClass: 'fa-regular fa-heart', badgeClass: 'like' };
    }
    if (normalized === 'bookmark') {
        return { label: '저장', iconClass: 'fa-regular fa-bookmark', badgeClass: 'bookmark' };
    }
    return { label: '활동', iconClass: 'fa-regular fa-circle', badgeClass: 'default' };
}

function renderRecords(data: MyPageOverviewResponse['data']): void {
    const recordsList = document.getElementById('recordsList');
    if (recordsList) {
        if (data.reading_records.length === 0) {
            recordsList.innerHTML = '<div class="empty-state">기록된 SNS 활동이 없습니다.</div>';
        } else {
            recordsList.innerHTML = data.reading_records
                .map((record) => {
                    const meta = getRecordActivityMeta(record.activity_type);
                    const activityLabel = escapeHtml(record.activity_label || meta.label);
                    const message = escapeHtml(record.message || '문장 SNS 활동이 기록되었습니다.');
                    const sentenceId = Number(record.sentence_id);
                    const isNavigable = Number.isInteger(sentenceId) && sentenceId > 0;
                    return `
                        <article
                            class="record-card ${isNavigable ? 'is-clickable' : ''}"
                            ${isNavigable ? `data-sentence-id="${sentenceId}" role="button" tabindex="0"` : ''}
                        >
                            <div class="record-card-meta">
                                <span class="record-card-date">${formatDate(record.created_at)}</span>
                                <span class="record-card-badge ${meta.badgeClass}">
                                    <i class="${meta.iconClass}"></i>
                                    ${activityLabel}
                                </span>
                            </div>
                            <p class="record-card-quote" title="${message}">${message}</p>
                            <div class="record-card-footer">
                                <div class="record-card-author">
                                    <span class="record-card-author-name">MY ACTIVITY</span>
                                </div>
                                <div class="record-card-actions">
                                    <span class="record-card-action">
                                        <i class="${meta.iconClass}"></i>
                                    </span>
                                </div>
                            </div>
                        </article>
                    `;
                })
                .join('');

            recordsList.querySelectorAll<HTMLElement>('.record-card.is-clickable[data-sentence-id]').forEach((card) => {
                const sentenceId = card.getAttribute('data-sentence-id');
                if (!sentenceId) return;
                const targetUrl = `/sentence-detail.html?id=${sentenceId}`;

                card.addEventListener('click', () => {
                    window.location.href = targetUrl;
                });
                card.addEventListener('keydown', (event: KeyboardEvent) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    window.location.href = targetUrl;
                });
            });
        }
    }
}

async function fetchTasteProfile(forceRefresh = false): Promise<TasteProfileFetchResult> {
    if (!forceRefresh && tasteProfileResultCache) return tasteProfileResultCache;

    try {
        const response = await fetch(`${API_BASE_URL}/recommendations/taste-profile/me`, {
            headers: getAuthHeaders(),
            cache: 'no-store',
        });

        if (response.status === 401) {
            tasteProfileResultCache = { status: 'unauthorized' };
            alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
            window.location.href = '/login.html';
            return tasteProfileResultCache;
        }

        if (response.status === 404) {
            tasteProfileResultCache = { status: 'not_found' };
            return tasteProfileResultCache;
        }

        if (response.status === 403) {
            tasteProfileResultCache = { status: 'not_found' };
            return tasteProfileResultCache;
        }

        if (!response.ok) {
            tasteProfileResultCache = { status: 'error' };
            return tasteProfileResultCache;
        }

        const data = (await response.json()) as TasteProfileSummary;
        tasteProfileResultCache = { status: 'ok', data };
        return tasteProfileResultCache;
    } catch (error) {
        console.warn('독서 성향 조회 실패:', error);
        tasteProfileResultCache = { status: 'error' };
        return tasteProfileResultCache;
    }
}

async function fetchPersonalizationConsent(forceRefresh = false): Promise<PersonalizationConsentStatus> {
    if (!forceRefresh && personalizationConsentCache) return personalizationConsentCache;

    try {
        const response = await fetch(`${API_BASE_URL}/recommendations/personalization-consent/me`, {
            headers: getAuthHeaders(),
            cache: 'no-store',
        });

        if (response.status === 401) {
            alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
            window.location.href = '/login.html';
            personalizationConsentCache = 'pending';
            return personalizationConsentCache;
        }

        if (!response.ok) {
            personalizationConsentCache = 'pending';
            return personalizationConsentCache;
        }

        const data = (await response.json()) as PersonalizationConsentResponse;
        personalizationConsentCache = normalizeConsentStatus(data?.status);
        return personalizationConsentCache;
    } catch (error) {
        console.warn('개인화 동의 상태 조회 실패:', error);
        personalizationConsentCache = 'pending';
        return personalizationConsentCache;
    }
}

async function updatePersonalizationConsent(status: Extract<PersonalizationConsentStatus, 'agreed' | 'declined'>): Promise<boolean> {
    try {
        const response = await fetch(`${API_BASE_URL}/recommendations/personalization-consent`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({ status }),
        });

        if (response.status === 401) {
            alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
            window.location.href = '/login.html';
            return false;
        }

        if (!response.ok) return false;

        const data = (await response.json()) as PersonalizationConsentResponse;
        personalizationConsentCache = normalizeConsentStatus(data?.status);
        return true;
    } catch (error) {
        console.warn('개인화 동의 상태 업데이트 실패:', error);
        return false;
    }
}

async function applyDynamicTasteAnalysis(
    analysisFallback: MyPageOverviewResponse['data']['analysis'],
    consentStatus: PersonalizationConsentStatus,
    forceRefresh = false,
): Promise<void> {
    if (consentStatus !== 'agreed') {
        renderAnalysisMeters([]);
        const analysisNote = document.getElementById('analysisNote');
        if (analysisNote) {
            analysisNote.textContent = consentStatus === 'declined'
                ? '현재 미동의 상태입니다. 상단 버튼에서 동의 후 독서 성향 기능을 사용할 수 있습니다.'
                : '독서 성향 및 프로파일 활용 동의 후 맞춤 분석을 사용할 수 있습니다.';
        }
        return;
    }

    const profileResult = await fetchTasteProfile(forceRefresh);
    if (profileResult.status === 'ok' && profileResult.data) {
        renderTasteProfileAnalysis(profileResult.data);
        return;
    }

    renderFallbackAnalysis(analysisFallback);

    if (profileResult.status === 'not_found') {
        const analysisNote = document.getElementById('analysisNote');
        if (analysisNote) {
            analysisNote.textContent = '독서 성향을 등록하면 마이페이지에서 사용자 맞춤 성향 분석을 확인할 수 있습니다.';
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

function updatePaginationUI(meta: PaginationMeta): void {
    const info = document.getElementById('reviewsPageInfo');
    const prev = document.getElementById('reviewsPrevBtn') as HTMLButtonElement | null;
    const next = document.getElementById('reviewsNextBtn') as HTMLButtonElement | null;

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
        throw new Error('AUTH_REDIRECT');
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
    updatePaginationUI(reviewPagination);
}

function initPaginationActions(): void {
    const reviewsPrevBtn = document.getElementById('reviewsPrevBtn');
    const reviewsNextBtn = document.getElementById('reviewsNextBtn');

    reviewsPrevBtn?.addEventListener('click', async () => {
        if (!reviewPagination.has_prev) return;
        await loadReviewPage(reviewPagination.page - 1);
    });

    reviewsNextBtn?.addEventListener('click', async () => {
        if (!reviewPagination.has_next) return;
        await loadReviewPage(reviewPagination.page + 1);
    });
}

async function fetchMyPageOverview(): Promise<MyPageOverviewResponse['data']> {
    const response = await fetch(`${API_BASE_URL}/mypage/overview`, {
        headers: getAuthHeaders(),
    });

    if (response.status === 401) {
        alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
        window.location.href = '/login.html';
        throw new Error('AUTH_REDIRECT');
    }

    const result: MyPageOverviewResponse = await response.json();
    if (!result.success) {
        throw new Error('마이페이지 데이터를 불러오지 못했습니다.');
    }

    return result.data;
}

function isMyPageTabName(value: string): value is MyPageTabName {
    return value === 'reviews' || value === 'records' || value === 'analysis' || value === 'settings';
}

function isAuthRedirectError(error: unknown): boolean {
    return error instanceof Error && error.message === 'AUTH_REDIRECT';
}

async function loadTabData(tabName: MyPageTabName): Promise<void> {
    switch (tabName) {
        case 'reviews': {
            const page = reviewPagination.page > 0 ? reviewPagination.page : 1;
            await loadReviewPage(page);
            return;
        }
        case 'records': {
            const data = await fetchMyPageOverview();
            renderProfile(data);
            renderRecords(data);
            return;
        }
        case 'analysis': {
            const data = await fetchMyPageOverview();
            renderProfile(data);
            personalizationConsentCache = normalizeConsentStatus(data.personalization_consent?.status);
            await applyDynamicTasteAnalysis(data.analysis, personalizationConsentCache, true);
            await initTasteProfileAction();
            return;
        }
        case 'settings': {
            const data = await fetchMyPageOverview();
            renderProfile(data);
            applySettings(data);
            return;
        }
        default:
            return;
    }
}

async function activateTab(tabName: MyPageTabName): Promise<void> {
    const tabs = document.querySelectorAll('.profile-tab');
    const panels = document.querySelectorAll('.mypage-panel');

    tabs.forEach((item) => item.classList.remove('active'));
    panels.forEach((panel) => panel.classList.remove('active'));

    const targetTab = document.querySelector(`.profile-tab[data-tab="${tabName}"]`) as HTMLElement | null;
    const targetPanel = document.getElementById(`${tabName}Tab`);
    targetTab?.classList.add('active');
    targetPanel?.classList.add('active');

    window.history.replaceState({}, '', `#${tabName}`);

    try {
        await loadTabData(tabName);
    } catch (error) {
        if (isAuthRedirectError(error)) return;
        console.error(`${tabName} tab load failed:`, error);
        alert('탭 데이터를 불러오지 못했습니다.');
    }
}

function initTabs(): void {
    const tabs = document.querySelectorAll('.profile-tab');

    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            const tabName = tab.getAttribute('data-tab') || '';
            if (!isMyPageTabName(tabName)) return;
            void activateTab(tabName);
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

async function initTasteProfileAction(): Promise<void> {
    const editTasteProfileBtn = document.getElementById('editTasteProfileBtn') as HTMLButtonElement | null;
    if (!editTasteProfileBtn) return;

    const consentStatus = await fetchPersonalizationConsent();

    if (consentStatus !== 'agreed') {
        editTasteProfileBtn.textContent = '동의하고 사용';
        editTasteProfileBtn.onclick = async () => {
            const ok = await updatePersonalizationConsent('agreed');
            if (!ok) {
                alert('동의 처리에 실패했습니다. 다시 시도해주세요.');
                return;
            }
            window.location.href = TASTE_PROFILE_SETUP_PATH;
        };
        return;
    }

    editTasteProfileBtn.onclick = () => {
        window.location.href = TASTE_PROFILE_SETUP_PATH;
    };

    const profileResult = await fetchTasteProfile();
    if (profileResult.status === 'not_found') {
        editTasteProfileBtn.textContent = '독서 성향 등록';
        return;
    }

    if (profileResult.status === 'ok' && profileResult.data) {
        const selectedCount = Array.isArray(profileResult.data.source_book_ids)
            ? profileResult.data.source_book_ids.length
            : 0;
        editTasteProfileBtn.textContent = selectedCount >= 2 ? '관리' : '독서 성향 등록';
        return;
    }

    if (profileResult.status !== 'unauthorized') {
        editTasteProfileBtn.textContent = '관리';
    }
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
        window.location.href = `/profile-required.html?mode=edit&redirect=${encodeURIComponent('/mypage.html')}`;
    });

    changePasswordBtn?.addEventListener('click', () => {
        alert('ChaekMate는 소셜 로그인 전용 서비스입니다. 비밀번호 변경 대신 가입한 소셜 계정에서 계정 보안을 관리해주세요.');
    });

    deleteAccountBtn?.addEventListener('click', () => {
        if (confirm('정말로 회원 탈퇴하시겠습니까?')) {
            alert('회원 탈퇴 기능은 준비 중입니다.');
        }
    });
}

function getInitialTabFromHash(): MyPageTabName {
    const hash = window.location.hash.replace('#', '').trim();
    if (isMyPageTabName(hash)) return hash;
    return 'reviews';
}

function initFollowStatLinks(): void {
    document.querySelectorAll<HTMLElement>('.stat-link[data-follow-tab]').forEach((item) => {
        const move = (): void => {
            const tab = item.dataset.followTab;
            if (tab !== 'followers' && tab !== 'following') return;
            window.location.href = `/follow-list.html?tab=${tab}`;
        };

        item.addEventListener('click', move);
        item.addEventListener('keydown', (event: KeyboardEvent) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            move();
        });
    });
}

async function initMyPage(): Promise<void> {
    if (!ensureLogin()) return;

    initTabs();
    initSearch();
    initFollowStatLinks();
    initActions();
    initSettingsActions();
    initPaginationActions();

    try {
        const overviewData = await fetchMyPageOverview();
        renderProfile(overviewData);
        const initialTab = getInitialTabFromHash();
        await activateTab(initialTab);
    } catch (error) {
        if (isAuthRedirectError(error)) return;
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
