const PROFILE_REQUIRED_API_BASE_URL = 'http://localhost:8000/api/v1';
const DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const CSRF_COOKIE_NAME = 'chaekmate_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
function getToken() {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw)
        return null;
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}
function getCookieValue(name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
}
async function ensureAccessToken() {
    var _a;
    const existing = getToken();
    if (existing)
        return existing;
    const csrfToken = getCookieValue(CSRF_COOKIE_NAME);
    if (!csrfToken)
        return null;
    const response = await fetch(`${PROFILE_REQUIRED_API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            [CSRF_HEADER_NAME]: csrfToken,
        },
        body: '{}',
    });
    if (!response.ok)
        return null;
    const payload = await response.json().catch(() => null);
    const accessToken = ((_a = payload === null || payload === void 0 ? void 0 : payload.access_token) === null || _a === void 0 ? void 0 : _a.trim()) || '';
    if (!accessToken)
        return null;
    localStorage.setItem('access_token', accessToken);
    localStorage.setItem('token', accessToken);
    localStorage.setItem('isLoggedIn', 'true');
    return accessToken;
}
function getRedirectPath() {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get('redirect');
    if (redirect && redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.startsWith('/login.html')) {
        return redirect;
    }
    return '/home.html';
}
function setStatus(message, isError = false) {
    const statusEl = document.getElementById('profileRequiredStatus');
    if (!statusEl)
        return;
    statusEl.textContent = message;
    statusEl.style.color = isError ? '#dc2626' : '#4b5563';
}
async function fetchOverview(token) {
    const response = await fetch(`${PROFILE_REQUIRED_API_BASE_URL}/mypage/overview`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401) {
        window.location.href = `/login.html?redirect=${encodeURIComponent('/profile-required.html')}`;
        throw new Error('AUTH_REDIRECT');
    }
    const payload = (await response.json());
    if (!response.ok || !payload.success) {
        throw new Error('프로필 정보를 불러오지 못했습니다.');
    }
    return payload.data;
}
function applyOverview(data) {
    const titleEl = document.getElementById('profileRequiredTitle');
    if (titleEl)
        titleEl.textContent = data.profile.profile_completed ? '프로필 수정' : '기본 정보 입력';
    const nameInput = document.getElementById('requiredName');
    const nicknameInput = document.getElementById('requiredNickname');
    const phoneInput = document.getElementById('requiredPhone');
    const birthInput = document.getElementById('requiredBirthDate');
    const genderInput = document.querySelector(`input[name="requiredGender"][value="${data.profile.gender || ''}"]`);
    if (nameInput)
        nameInput.value = data.profile.name || '';
    if (nicknameInput)
        nicknameInput.value = data.profile.nickname || '';
    if (phoneInput)
        phoneInput.value = data.profile.phone_number || '';
    if (birthInput)
        birthInput.value = data.profile.birth_date || '';
    if (genderInput)
        genderInput.checked = true;
}
async function saveProfile(token) {
    var _a, _b;
    const nameInput = document.getElementById('requiredName');
    const nicknameInput = document.getElementById('requiredNickname');
    const phoneInput = document.getElementById('requiredPhone');
    const birthInput = document.getElementById('requiredBirthDate');
    const genderInput = document.querySelector('input[name="requiredGender"]:checked');
    const name = (nameInput === null || nameInput === void 0 ? void 0 : nameInput.value.trim()) || '';
    const nickname = (nicknameInput === null || nicknameInput === void 0 ? void 0 : nicknameInput.value.trim()) || '';
    const phoneNumber = (phoneInput === null || phoneInput === void 0 ? void 0 : phoneInput.value.trim()) || '';
    const birthDate = (birthInput === null || birthInput === void 0 ? void 0 : birthInput.value) || '';
    const gender = (genderInput === null || genderInput === void 0 ? void 0 : genderInput.value) || '';
    if (!name || !birthDate || !gender) {
        throw new Error('이름, 생년월일, 성별은 필수 입력입니다.');
    }
    const response = await fetch(`${PROFILE_REQUIRED_API_BASE_URL}/mypage/profile`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            [CSRF_HEADER_NAME]: getCookieValue(CSRF_COOKIE_NAME) || '',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
            name,
            nickname: nickname || null,
            phone_number: phoneNumber || null,
            birth_date: birthDate,
            gender,
        }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !(payload === null || payload === void 0 ? void 0 : payload.success)) {
        throw new Error((payload === null || payload === void 0 ? void 0 : payload.detail) || '프로필 저장에 실패했습니다.');
    }
    const userInfoStr = localStorage.getItem('userInfo');
    if (userInfoStr) {
        try {
            const userInfo = JSON.parse(userInfoStr);
            userInfo.username = ((_a = payload.data) === null || _a === void 0 ? void 0 : _a.name) || name;
            userInfo.profileImage = userInfo.profileImage || DEFAULT_PROFILE_IMAGE;
            localStorage.setItem('userInfo', JSON.stringify(userInfo));
        }
        catch {
            localStorage.setItem('userInfo', JSON.stringify({
                username: ((_b = payload.data) === null || _b === void 0 ? void 0 : _b.name) || name,
                profileImage: DEFAULT_PROFILE_IMAGE,
                isPremium: false,
            }));
        }
    }
}
function resolveNextPath(overview) {
    var _a, _b;
    const redirectPath = getRedirectPath();
    const marketingAgreed = ((_a = overview.settings) === null || _a === void 0 ? void 0 : _a.marketing_notice) === true;
    const personalizationAgreed = ((_b = overview.personalization_consent) === null || _b === void 0 ? void 0 : _b.status) === 'agreed';
    if (!marketingAgreed || !personalizationAgreed) {
        return `/marketing-consent.html?redirect=${encodeURIComponent(redirectPath)}`;
    }
    return redirectPath;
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
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter')
            handleSearch();
    });
}
async function initProfileRequiredPage() {
    const token = await ensureAccessToken();
    if (!token) {
        window.location.href = `/login.html?redirect=${encodeURIComponent('/profile-required.html')}`;
        return;
    }
    initSearch();
    try {
        const overview = await fetchOverview(token);
        applyOverview(overview);
        const form = document.getElementById('profileRequiredForm');
        const submitBtn = document.getElementById('profileRequiredSubmit');
        if (!form || !submitBtn)
            return;
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            submitBtn.disabled = true;
            setStatus('기본 정보를 저장하는 중입니다...');
            try {
                await saveProfile(token);
                const refreshedOverview = await fetchOverview(token);
                setStatus('기본 정보가 저장되었습니다. 다음 단계로 이동합니다.');
                window.location.href = resolveNextPath(refreshedOverview);
            }
            catch (error) {
                setStatus(error instanceof Error ? error.message : '프로필 저장 중 오류가 발생했습니다.', true);
                submitBtn.disabled = false;
            }
        });
    }
    catch (error) {
        if (error instanceof Error && error.message === 'AUTH_REDIRECT')
            return;
        setStatus('프로필 정보를 불러오지 못했습니다.', true);
    }
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        void initProfileRequiredPage();
    });
}
else {
    void initProfileRequiredPage();
}
export {};
