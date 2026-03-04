console.log('ChaekMate MyPage loaded');
const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const REVIEWS_PAGE_SIZE = 6;
const DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const TASTE_PROFILE_SETUP_PATH = '/taste-profile-setup.html';
const THEME_LABEL_MAP = {
    work: '업무',
    healing: '힐링',
    growth: '성장',
    goals: '목표',
};
const TASTE_TEXT_LABEL_MAP = {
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
let reviewPagination = {
    page: 1,
    limit: REVIEWS_PAGE_SIZE,
    total: 0,
    total_pages: 0,
    has_prev: false,
    has_next: false,
};
let tasteProfileResultCache = null;
let personalizationConsentCache = null;
function getAuthHeaders() {
    const token = localStorage.getItem('access_token');
    if (!token)
        return { 'Content-Type': 'application/json' };
    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
    };
}
function ensureLogin() {
    const token = localStorage.getItem('access_token');
    if (token)
        return true;
    alert('로그인이 필요합니다.');
    window.location.href = '/login.html';
    return false;
}
function twoDigit(value) {
    return value < 10 ? `0${value}` : `${value}`;
}
function formatDate(isoDate) {
    if (!isoDate)
        return '-';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime()))
        return '-';
    return `${date.getFullYear()}.${twoDigit(date.getMonth() + 1)}`;
}
function formatFullDate(isoDate) {
    if (!isoDate)
        return '-';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime()))
        return '-';
    return `${date.getFullYear()}.${twoDigit(date.getMonth() + 1)}.${twoDigit(date.getDate())}`;
}
function toKoreanThemeLabel(label) {
    const raw = (label || '').trim();
    if (!raw)
        return '-';
    const normalized = raw.toLowerCase().replace(/^#/, '');
    return THEME_LABEL_MAP[normalized] || raw;
}
function localizeTasteText(rawText) {
    const raw = (rawText || '').trim();
    if (!raw)
        return '';
    let localized = raw;
    Object.entries(TASTE_TEXT_LABEL_MAP).forEach(([key, value]) => {
        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        localized = localized.replace(new RegExp(`\\b${escapedKey}\\b`, 'gi'), value);
    });
    return localized;
}
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
function normalizeConsentStatus(status) {
    const normalized = (status || '').trim().toLowerCase();
    if (normalized === 'agreed' || normalized === 'declined' || normalized === 'pending') {
        return normalized;
    }
    return 'pending';
}
function renderProfile(data) {
    var _a;
    const profileName = document.getElementById('profileName');
    const profileEmail = document.getElementById('profileEmail');
    const profileJoined = document.getElementById('profileJoined');
    const statFollowers = document.getElementById('statFollowers');
    const statFollowing = document.getElementById('statFollowing');
    const profileAvatar = document.getElementById('profileAvatar');
    if (profileName)
        profileName.textContent = data.profile.name;
    if (profileEmail)
        profileEmail.textContent = data.profile.email;
    if (profileJoined)
        profileJoined.textContent = `가입일 ${data.profile.joined_at ? formatDate(data.profile.joined_at) : '-'}`;
    if (statFollowers)
        statFollowers.textContent = String((_a = data.stats.followers) !== null && _a !== void 0 ? _a : 0);
    if (statFollowing)
        statFollowing.textContent = String(data.stats.following);
    if (profileAvatar)
        profileAvatar.src = data.profile.profile_image || DEFAULT_PROFILE_IMAGE;
}
function renderReviews(items) {
    const reviewsGrid = document.getElementById('reviewsGrid');
    if (!reviewsGrid)
        return;
    if (items.length === 0) {
        reviewsGrid.innerHTML = '<div class="empty-state">등록한 도서 리뷰가 아직 없습니다.</div>';
        return;
    }
    reviewsGrid.innerHTML = items
        .map((review) => {
        var _a, _b, _c, _d;
        const bookTitle = escapeHtml(((_a = review.book) === null || _a === void 0 ? void 0 : _a.title) || '도서 정보 없음');
        const bookAuthor = escapeHtml(((_b = review.book) === null || _b === void 0 ? void 0 : _b.author) || '-');
        const bookCover = escapeHtml(((_c = review.book) === null || _c === void 0 ? void 0 : _c.cover_image) || 'https://via.placeholder.com/120x160?text=Book');
        const summary = escapeHtml(review.summary || review.message || '-');
        const rating = Number(review.rating || 0);
        const badgeText = rating > 0 ? `별점 ${rating}점` : escapeHtml(review.theme || '리뷰');
        const bookId = Number(((_d = review.book) === null || _d === void 0 ? void 0 : _d.id) || 0);
        const ctaText = bookId > 0 ? '상세보기' : '-';
        const ctaDisabled = bookId > 0 ? '' : 'disabled';
        return `
                <article class="review-card" data-review-id="${review.id}">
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
                    <div class="review-foot">
                        <div class="icon-row">
                            <i class="fa-regular fa-heart"></i>
                            <i class="fa-regular fa-comment"></i>
                        </div>
                        <button class="link-btn" type="button" data-book-id="${bookId}" ${ctaDisabled}>${ctaText}</button>
                    </div>
                </article>
            `;
    })
        .join('');
    reviewsGrid.querySelectorAll('.link-btn[data-book-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const bookId = Number(btn.getAttribute('data-book-id') || 0);
            if (!bookId)
                return;
            window.location.href = `/book-detail.html?id=${bookId}`;
        });
    });
}
function clampPercent(value) {
    if (Number.isNaN(value))
        return 0;
    return Math.max(0, Math.min(100, Math.round(value)));
}
function toPreferenceMeters(items, useThemeLabel = false) {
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
function renderAnalysisMeters(items) {
    const analysisMeters = document.getElementById('analysisMeters');
    if (!analysisMeters)
        return;
    if (items.length === 0) {
        analysisMeters.innerHTML = '<div class="empty-state">독서 성향 데이터가 아직 충분하지 않습니다.</div>';
        return;
    }
    analysisMeters.innerHTML = items
        .map((item) => `
                <div class="meter-item">
                    <div class="meter-top"><span>${escapeHtml(item.label)}</span><span>${item.value}%</span></div>
                    <div class="meter-track"><div class="meter-fill" style="width:${item.value}%"></div></div>
                </div>
            `)
        .join('');
}
function renderFallbackAnalysis(analysis) {
    const analysisNote = document.getElementById('analysisNote');
    renderAnalysisMeters(analysis.theme_distribution.map((item) => ({
        label: toKoreanThemeLabel(item.label),
        value: item.value,
    })));
    if (analysisNote)
        analysisNote.textContent = localizeTasteText(analysis.note);
}
function renderTasteProfileAnalysis(profile) {
    const preferredThemes = Array.isArray(profile.preferred_themes) ? profile.preferred_themes : [];
    const preferredCategories = Array.isArray(profile.preferred_categories) ? profile.preferred_categories : [];
    const meters = preferredThemes.length > 0
        ? toPreferenceMeters(preferredThemes, true)
        : toPreferenceMeters(preferredCategories);
    renderAnalysisMeters(meters);
    const analysisNote = document.getElementById('analysisNote');
    if (!analysisNote)
        return;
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
function getRecordActivityMeta(activityType) {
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
function renderRecords(data) {
    const recordsList = document.getElementById('recordsList');
    if (recordsList) {
        if (data.reading_records.length === 0) {
            recordsList.innerHTML = '<div class="empty-state">기록된 SNS 활동이 없습니다.</div>';
        }
        else {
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
            recordsList.querySelectorAll('.record-card.is-clickable[data-sentence-id]').forEach((card) => {
                const sentenceId = card.getAttribute('data-sentence-id');
                if (!sentenceId)
                    return;
                const targetUrl = `/sentence-detail.html?id=${sentenceId}`;
                card.addEventListener('click', () => {
                    window.location.href = targetUrl;
                });
                card.addEventListener('keydown', (event) => {
                    if (event.key !== 'Enter' && event.key !== ' ')
                        return;
                    event.preventDefault();
                    window.location.href = targetUrl;
                });
            });
        }
    }
}
async function fetchTasteProfile(forceRefresh = false) {
    if (!forceRefresh && tasteProfileResultCache)
        return tasteProfileResultCache;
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
        const data = (await response.json());
        tasteProfileResultCache = { status: 'ok', data };
        return tasteProfileResultCache;
    }
    catch (error) {
        console.warn('독서 성향 조회 실패:', error);
        tasteProfileResultCache = { status: 'error' };
        return tasteProfileResultCache;
    }
}
async function fetchPersonalizationConsent(forceRefresh = false) {
    if (!forceRefresh && personalizationConsentCache)
        return personalizationConsentCache;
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
        const data = await response.json();
        personalizationConsentCache = normalizeConsentStatus(data === null || data === void 0 ? void 0 : data.status);
        return personalizationConsentCache;
    }
    catch (error) {
        console.warn('개인화 동의 상태 조회 실패:', error);
        personalizationConsentCache = 'pending';
        return personalizationConsentCache;
    }
}
async function updatePersonalizationConsent(status) {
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
        if (!response.ok)
            return false;
        const data = await response.json();
        personalizationConsentCache = normalizeConsentStatus(data === null || data === void 0 ? void 0 : data.status);
        return true;
    }
    catch (error) {
        console.warn('개인화 동의 상태 업데이트 실패:', error);
        return false;
    }
}
async function applyDynamicTasteAnalysis(analysisFallback, consentStatus, forceRefresh = false) {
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
function applySettings(data) {
    const emailNotice = document.getElementById('emailNoticeToggle');
    const smsNotice = document.getElementById('smsNoticeToggle');
    const marketingNotice = document.getElementById('marketingNoticeToggle');
    if (emailNotice)
        emailNotice.checked = data.settings.email_notice;
    if (smsNotice)
        smsNotice.checked = data.settings.sms_notice;
    if (marketingNotice)
        marketingNotice.checked = data.settings.marketing_notice;
}
function updatePaginationUI(meta) {
    const info = document.getElementById('reviewsPageInfo');
    const prev = document.getElementById('reviewsPrevBtn');
    const next = document.getElementById('reviewsNextBtn');
    if (info) {
        const totalPages = meta.total_pages > 0 ? meta.total_pages : 1;
        info.textContent = `${meta.page} / ${totalPages}`;
    }
    if (prev)
        prev.disabled = !meta.has_prev;
    if (next)
        next.disabled = !meta.has_next;
}
async function saveSettings() {
    const emailNotice = document.getElementById('emailNoticeToggle');
    const smsNotice = document.getElementById('smsNoticeToggle');
    const marketingNotice = document.getElementById('marketingNoticeToggle');
    if (!emailNotice || !smsNotice || !marketingNotice)
        return;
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
    const result = await response.json();
    if (!response.ok || !result.success) {
        throw new Error('설정 저장에 실패했습니다.');
    }
}
function initSettingsActions() {
    const toggleIds = ['emailNoticeToggle', 'smsNoticeToggle', 'marketingNoticeToggle'];
    toggleIds.forEach((id) => {
        const toggle = document.getElementById(id);
        if (!toggle)
            return;
        toggle.addEventListener('change', async () => {
            try {
                await saveSettings();
            }
            catch (error) {
                console.error(error);
                alert('설정 저장 중 오류가 발생했습니다.');
            }
        });
    });
}
async function loadReviewPage(page) {
    const response = await fetch(`${API_BASE_URL}/mypage/reviews?page=${page}&limit=${REVIEWS_PAGE_SIZE}`, { headers: getAuthHeaders() });
    if (response.status === 401) {
        alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
        window.location.href = '/login.html';
        return;
    }
    const result = await response.json();
    if (!response.ok || !result.success) {
        throw new Error('리뷰 목록을 불러오지 못했습니다.');
    }
    reviewPagination = result.data.pagination;
    renderReviews(result.data.items);
    updatePaginationUI(reviewPagination);
}
function initPaginationActions() {
    const reviewsPrevBtn = document.getElementById('reviewsPrevBtn');
    const reviewsNextBtn = document.getElementById('reviewsNextBtn');
    reviewsPrevBtn === null || reviewsPrevBtn === void 0 ? void 0 : reviewsPrevBtn.addEventListener('click', async () => {
        if (!reviewPagination.has_prev)
            return;
        await loadReviewPage(reviewPagination.page - 1);
    });
    reviewsNextBtn === null || reviewsNextBtn === void 0 ? void 0 : reviewsNextBtn.addEventListener('click', async () => {
        if (!reviewPagination.has_next)
            return;
        await loadReviewPage(reviewPagination.page + 1);
    });
}
async function fetchMyPageOverview() {
    const response = await fetch(`${API_BASE_URL}/mypage/overview`, {
        headers: getAuthHeaders(),
    });
    if (response.status === 401) {
        alert('로그인이 만료되었습니다. 다시 로그인해주세요.');
        window.location.href = '/login.html';
        throw new Error('AUTH_REDIRECT');
    }
    const result = await response.json();
    if (!result.success) {
        throw new Error('마이페이지 데이터를 불러오지 못했습니다.');
    }
    return result.data;
}
function isMyPageTabName(value) {
    return value === 'reviews' || value === 'records' || value === 'analysis' || value === 'settings';
}
function isAuthRedirectError(error) {
    return error instanceof Error && error.message === 'AUTH_REDIRECT';
}
async function loadTabData(tabName) {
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
            personalizationConsentCache = normalizeConsentStatus(data.personalization_consent === null || data.personalization_consent === void 0 ? void 0 : data.personalization_consent.status);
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
async function activateTab(tabName) {
    const tabs = document.querySelectorAll('.profile-tab');
    const panels = document.querySelectorAll('.mypage-panel');
    tabs.forEach((item) => item.classList.remove('active'));
    panels.forEach((panel) => panel.classList.remove('active'));
    const targetTab = document.querySelector(`.profile-tab[data-tab="${tabName}"]`);
    const targetPanel = document.getElementById(`${tabName}Tab`);
    targetTab === null || targetTab === void 0 ? void 0 : targetTab.classList.add('active');
    targetPanel === null || targetPanel === void 0 ? void 0 : targetPanel.classList.add('active');
    window.history.replaceState({}, '', `#${tabName}`);
    try {
        await loadTabData(tabName);
    }
    catch (error) {
        if (isAuthRedirectError(error))
            return;
        console.error(`${tabName} tab load failed:`, error);
        alert('탭 데이터를 불러오지 못했습니다.');
    }
}
function initTabs() {
    const tabs = document.querySelectorAll('.profile-tab');
    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            const tabName = tab.getAttribute('data-tab') || '';
            if (!isMyPageTabName(tabName))
                return;
            void activateTab(tabName);
        });
    });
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
async function initTasteProfileAction() {
    const editTasteProfileBtn = document.getElementById('editTasteProfileBtn');
    if (!editTasteProfileBtn)
        return;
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
function initActions() {
    const editProfileBtn = document.getElementById('editProfileBtn');
    const avatarEditBtn = document.querySelector('.avatar-edit');
    const avatarFileInput = document.getElementById('avatarFileInput');
    const profileAvatar = document.getElementById('profileAvatar');
    const changePasswordBtn = document.getElementById('changePasswordBtn');
    const deleteAccountBtn = document.getElementById('deleteAccountBtn');
    avatarEditBtn === null || avatarEditBtn === void 0 ? void 0 : avatarEditBtn.addEventListener('click', () => {
        avatarFileInput === null || avatarFileInput === void 0 ? void 0 : avatarFileInput.click();
    });
    avatarFileInput === null || avatarFileInput === void 0 ? void 0 : avatarFileInput.addEventListener('change', async () => {
        var _a;
        const file = (_a = avatarFileInput.files) === null || _a === void 0 ? void 0 : _a[0];
        if (!file)
            return;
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
            const result = await response.json();
            if (!response.ok || !result.success) {
                throw new Error('프로필 사진 변경에 실패했습니다.');
            }
            if (profileAvatar)
                profileAvatar.src = result.data.profile_image || DEFAULT_PROFILE_IMAGE;
            const userInfoStr = localStorage.getItem('userInfo');
            if (userInfoStr) {
                const userInfo = JSON.parse(userInfoStr);
                userInfo.profileImage = result.data.profile_image || DEFAULT_PROFILE_IMAGE;
                localStorage.setItem('userInfo', JSON.stringify(userInfo));
            }
            alert('프로필 사진이 수정되었습니다.');
        }
        catch (error) {
            console.error(error);
            alert('프로필 사진 수정 중 오류가 발생했습니다.');
        }
        finally {
            avatarFileInput.value = '';
        }
    });
    editProfileBtn === null || editProfileBtn === void 0 ? void 0 : editProfileBtn.addEventListener('click', async () => {
        var _a;
        const currentName = (((_a = document.getElementById('profileName')) === null || _a === void 0 ? void 0 : _a.textContent) || '').trim();
        const nextName = prompt('변경할 이름을 입력하세요.', currentName);
        if (!nextName)
            return;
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
            if (profileName)
                profileName.textContent = result.data.name;
            const userInfoStr = localStorage.getItem('userInfo');
            if (userInfoStr) {
                const userInfo = JSON.parse(userInfoStr);
                userInfo.username = result.data.name;
                localStorage.setItem('userInfo', JSON.stringify(userInfo));
            }
            alert('이름이 수정되었습니다.');
        }
        catch (error) {
            console.error(error);
            alert('이름 수정 중 오류가 발생했습니다.');
        }
    });
    changePasswordBtn === null || changePasswordBtn === void 0 ? void 0 : changePasswordBtn.addEventListener('click', () => {
        alert('ChaekMate는 소셜 로그인 전용 서비스입니다. 비밀번호 변경 대신 가입한 소셜 계정에서 계정 보안을 관리해주세요.');
    });
    deleteAccountBtn === null || deleteAccountBtn === void 0 ? void 0 : deleteAccountBtn.addEventListener('click', () => {
        if (confirm('정말로 회원 탈퇴하시겠습니까?')) {
            alert('회원 탈퇴 기능은 준비 중입니다.');
        }
    });
}
function getInitialTabFromHash() {
    const hash = window.location.hash.replace('#', '').trim();
    if (isMyPageTabName(hash))
        return hash;
    return 'reviews';
}
async function initMyPage() {
    if (!ensureLogin())
        return;
    initTabs();
    initSearch();
    initActions();
    initSettingsActions();
    initPaginationActions();
    try {
        const overviewData = await fetchMyPageOverview();
        renderProfile(overviewData);
        const initialTab = getInitialTabFromHash();
        await activateTab(initialTab);
    }
    catch (error) {
        if (isAuthRedirectError(error))
            return;
        console.error('MyPage load failed:', error);
        alert('마이페이지 데이터를 불러오지 못했습니다.');
    }
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initMyPage();
    });
}
else {
    initMyPage();
}
export { initMyPage };
