console.log('🔐 ChaekMate Login 로드 완료!');
const LOGIN_API_BASE_URL = 'http://localhost:8000/api/v1';
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';
function setPostLoginRedirect(path) {
    if (!path || !path.startsWith('/') || path.startsWith('//') || path.startsWith('/login.html')) {
        return;
    }
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, path);
}
function cachePostLoginRedirectOnEntry() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('redirect');
    if (fromQuery) {
        setPostLoginRedirect(fromQuery);
        return;
    }
    const referrer = document.referrer;
    if (!referrer)
        return;
    try {
        const refUrl = new URL(referrer);
        if (refUrl.origin === window.location.origin && !refUrl.pathname.endsWith('/login.html')) {
            setPostLoginRedirect(`${refUrl.pathname}${refUrl.search}`);
        }
    }
    catch (error) {
        console.warn('리다이렉트 referrer 파싱 실패:', error);
    }
}
const requestSocialAuthUrl = async (provider) => {
    const response = await fetch(`${LOGIN_API_BASE_URL}/auth/${provider}`, {
        credentials: 'include',
    });
    const data = await response.json();
    if (!response.ok || !(data === null || data === void 0 ? void 0 : data.success) || !(data === null || data === void 0 ? void 0 : data.auth_url)) {
        throw new Error(`${provider} 인증 URL을 받지 못했습니다.`);
    }
    if (provider === 'naver' && data.state) {
        sessionStorage.setItem('naver_oauth_state', data.state);
    }
    return data.auth_url;
};
const initSocialLogin = () => {
    const buttonMap = [
        { selector: '.btn-google', provider: 'google', alertName: 'Google' },
        { selector: '.btn-kakao', provider: 'kakao', alertName: 'Kakao' },
        { selector: '.btn-naver', provider: 'naver', alertName: 'Naver' },
    ];
    buttonMap.forEach(({ selector, provider, alertName }) => {
        const button = document.querySelector(selector);
        if (!button)
            return;
        button.addEventListener('click', async () => {
            try {
                const authUrl = await requestSocialAuthUrl(provider);
                window.location.href = authUrl;
            }
            catch (error) {
                console.error(`❌ ${alertName} 로그인 오류:`, error);
                alert(`${alertName} 로그인 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.`);
            }
        });
    });
    console.log('✅ 소셜 로그인 버튼 초기화 완료');
};
const initLogin = () => {
    console.log('🎬 Login 초기화 시작...');
    cachePostLoginRedirectOnEntry();
    initSocialLogin();
    console.log('✨ Login 초기화 완료!');
};
document.addEventListener('DOMContentLoaded', initLogin);
export {};
