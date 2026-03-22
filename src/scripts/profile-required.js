import { API_BASE_URL as PROFILE_REQUIRED_API_BASE_URL } from './runtime-config.js';

const DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const CSRF_COOKIE_NAME = 'chaekmate_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
const DISALLOWED_REDIRECT_PREFIXES = [
    '/login.html',
    '/auth-callback',
    '/auth-callback.html',
    '/profile-required',
    '/profile-required.html',
    '/social-complete',
    '/social-complete.html',
];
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
function getRefreshToken() {
    const raw = localStorage.getItem('refresh_token');
    if (!raw)
        return null;
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}
async function ensureAccessToken() {
    const existing = getToken();
    if (existing)
        return existing;
    const refreshToken = getRefreshToken();
    const csrfToken = getCookieValue(CSRF_COOKIE_NAME);
    if (!csrfToken && !refreshToken)
        return null;
    const headers = {
        'Content-Type': 'application/json',
    };
    if (csrfToken) {
        headers[CSRF_HEADER_NAME] = csrfToken;
    }
    const response = await fetch(`${PROFILE_REQUIRED_API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: refreshToken && !csrfToken ? 'omit' : 'include',
        headers,
        body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {}),
    });
    if (!response.ok)
        return null;
    const payload = await response.json().catch(() => null);
    const accessToken = payload?.access_token?.trim() || '';
    if (!accessToken)
        return null;
    localStorage.setItem('access_token', accessToken);
    localStorage.setItem('token', accessToken);
    if (payload?.refresh_token?.trim()) {
        localStorage.setItem('refresh_token', payload.refresh_token.trim());
    }
    localStorage.setItem('isLoggedIn', 'true');
    return accessToken;
}
function getRedirectPath() {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get('redirect');
    if (redirect
        && redirect.startsWith('/')
        && !redirect.startsWith('//')
        && !DISALLOWED_REDIRECT_PREFIXES.some((prefix) => redirect.startsWith(prefix))) {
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
    const nameInput = document.getElementById('requiredName');
    const nicknameInput = document.getElementById('requiredNickname');
    const phoneInput = document.getElementById('requiredPhone');
    const birthInput = document.getElementById('requiredBirthDate');
    const genderInput = document.querySelector('input[name="requiredGender"]:checked');
    const name = nameInput?.value.trim() || '';
    const nickname = nicknameInput?.value.trim() || '';
    const phoneNumber = phoneInput?.value.trim() || '';
    const birthDate = birthInput?.value || '';
    const gender = genderInput?.value || '';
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
    if (!response.ok || !payload?.success) {
        throw new Error(payload?.detail || '프로필 저장에 실패했습니다.');
    }
    const userInfoStr = localStorage.getItem('userInfo');
    if (userInfoStr) {
        try {
            const userInfo = JSON.parse(userInfoStr);
            userInfo.username = payload.data?.name || name;
            userInfo.profileImage = userInfo.profileImage || DEFAULT_PROFILE_IMAGE;
            localStorage.setItem('userInfo', JSON.stringify(userInfo));
        }
        catch {
            localStorage.setItem('userInfo', JSON.stringify({
                username: payload.data?.name || name,
                profileImage: DEFAULT_PROFILE_IMAGE,
                isPremium: false,
            }));
        }
    }
}
function resolveNextPath(overview) {
    const redirectPath = getRedirectPath();
    const marketingAgreed = overview.settings?.marketing_notice === true;
    const personalizationAgreed = overview.personalization_consent?.status === 'agreed';
    if (!marketingAgreed || !personalizationAgreed) {
        return `/marketing-consent.html?redirect=${encodeURIComponent(redirectPath)}`;
    }
    return redirectPath;
}
function initSearch() {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput?.value.trim();
        if (!keyword)
            return;
        window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
    };
    searchBtn?.addEventListener('click', handleSearch);
    searchInput?.addEventListener('keypress', (event) => {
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
