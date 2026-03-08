const MARKETING_API_BASE_URL = 'http://localhost:8000/api/v1';
const CSRF_COOKIE_NAME = 'chaekmate_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
const getToken = () => {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw)
        return null;
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
};
const getCookieValue = (name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
};
const ensureAccessToken = async () => {
    var _a;
    const existing = getToken();
    if (existing)
        return existing;
    const csrfToken = getCookieValue(CSRF_COOKIE_NAME);
    if (!csrfToken)
        return null;
    const response = await fetch(`${MARKETING_API_BASE_URL}/auth/refresh`, {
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
};
const getRedirectPath = () => {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get('redirect');
    if (redirect && redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.startsWith('/login.html')) {
        return redirect;
    }
    return '/home.html';
};
const setStatus = (message, isError = false) => {
    const statusEl = document.getElementById('marketingConsentStatus');
    if (!statusEl)
        return;
    statusEl.textContent = message;
    statusEl.style.color = isError ? '#bd1f2d' : '#4b5563';
};
const updateMarketingConsent = async (token) => {
    const settingsResponse = await fetch(`${MARKETING_API_BASE_URL}/mypage/settings`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            [CSRF_HEADER_NAME]: getCookieValue(CSRF_COOKIE_NAME) || '',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
            email_notice: true,
            sms_notice: false,
            marketing_notice: true,
        }),
    });
    if (!settingsResponse.ok) {
        throw new Error('마케팅 수신 동의 저장에 실패했습니다.');
    }
    const personalizationResponse = await fetch(`${MARKETING_API_BASE_URL}/recommendations/personalization-consent`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            [CSRF_HEADER_NAME]: getCookieValue(CSRF_COOKIE_NAME) || '',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: 'agreed' }),
    });
    if (!personalizationResponse.ok) {
        throw new Error('사용자 분석 동의 저장에 실패했습니다.');
    }
};
const ensureRequiredProfileCompleted = async (token) => {
    var _a, _b;
    const response = await fetch(`${MARKETING_API_BASE_URL}/mypage/overview`, {
        cache: 'no-store',
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });
    if (!response.ok)
        return true;
    const payload = await response.json().catch(() => null);
    return ((_b = (_a = payload === null || payload === void 0 ? void 0 : payload.data) === null || _a === void 0 ? void 0 : _a.profile) === null || _b === void 0 ? void 0 : _b.profile_completed) === true;
};
const initMarketingConsentPage = () => {
    const agreeButton = document.getElementById('marketingAgreeBtn');
    if (!agreeButton)
        return;
    void ensureAccessToken().then((token) => {
        if (!token) {
            window.location.href = `/login.html?redirect=${encodeURIComponent('/marketing-consent.html')}`;
            return null;
        }
        return ensureRequiredProfileCompleted(token).then((isCompleted) => {
            if (!isCompleted) {
                window.location.href = `/profile-required.html?redirect=${encodeURIComponent(getRedirectPath())}`;
            }
            return token;
        });
    });
    agreeButton.addEventListener('click', async () => {
        const token = await ensureAccessToken();
        if (!token) {
            window.location.href = `/login.html?redirect=${encodeURIComponent('/marketing-consent.html')}`;
            return;
        }
        agreeButton.disabled = true;
        setStatus('동의 정보를 저장하는 중입니다...');
        try {
            await updateMarketingConsent(token);
            setStatus('동의가 저장되었습니다. 서비스를 시작합니다.');
            window.location.href = getRedirectPath();
        }
        catch (error) {
            setStatus(error instanceof Error ? error.message : '동의 저장 중 오류가 발생했습니다.', true);
            agreeButton.disabled = false;
        }
    });
};
document.addEventListener('DOMContentLoaded', initMarketingConsentPage);
export {};
