// login.ts 수정
console.log('🔐 ChaekMate Login 로드 완료!');
const LOGIN_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const LOGIN_DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';
const TASTE_PROMPT_AFTER_LOGIN_KEY = 'chaekmate_taste_prompt_after_login';
function setPostLoginRedirect(path) {
    if (!path || !path.startsWith('/') || path.startsWith('//') || path.startsWith('/login.html')) {
        return;
    }
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, path);
}
function consumePostLoginRedirect() {
    const value = sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY);
    if (!value)
        return null;
    sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
    return value;
}
function resolvePostLoginRedirectPath() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('redirect');
    if (fromQuery && fromQuery.startsWith('/') && !fromQuery.startsWith('//') && !fromQuery.startsWith('/login.html')) {
        setPostLoginRedirect(fromQuery);
        return fromQuery;
    }
    const fromStorage = consumePostLoginRedirect();
    if (fromStorage && fromStorage.startsWith('/') && !fromStorage.startsWith('//') && !fromStorage.startsWith('/login.html')) {
        return fromStorage;
    }
    const referrer = document.referrer;
    if (referrer) {
        try {
            const refUrl = new URL(referrer);
            if (refUrl.origin === window.location.origin &&
                !refUrl.pathname.endsWith('/login.html')) {
                return `${refUrl.pathname}${refUrl.search}`;
            }
        }
        catch (error) {
            console.warn('리다이렉트 referrer 파싱 실패:', error);
        }
    }
    return '/home.html';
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
        if (refUrl.origin === window.location.origin &&
            !refUrl.pathname.endsWith('/login.html')) {
            setPostLoginRedirect(`${refUrl.pathname}${refUrl.search}`);
        }
    }
    catch (error) {
        console.warn('리다이렉트 referrer 파싱 실패:', error);
    }
}
function persistAuthTokens(accessToken, refreshToken) {
    if (accessToken) {
        localStorage.setItem('access_token', accessToken);
        localStorage.setItem('token', accessToken);
    }
    if (refreshToken) {
        localStorage.setItem('refresh_token', refreshToken);
    }
}
// 로그인 API 호출
const login = async (email, password) => {
    try {
        const response = await fetch(`${LOGIN_API_BASE_URL}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password })
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.detail || '로그인에 실패했습니다.');
        }
        return data;
    }
    catch (error) {
        throw error;
    }
};
const fetchHeaderUserInfo = async (token, fallbackEmail) => {
    var _a;
    try {
        const response = await fetch(`${LOGIN_API_BASE_URL}/mypage/overview`, {
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok) {
            throw new Error('프로필 조회 실패');
        }
        const data = await response.json();
        if ((data === null || data === void 0 ? void 0 : data.success) && ((_a = data === null || data === void 0 ? void 0 : data.data) === null || _a === void 0 ? void 0 : _a.profile)) {
            return {
                username: data.data.profile.name || fallbackEmail.split('@')[0] || '사용자',
                profileImage: data.data.profile.profile_image || LOGIN_DEFAULT_PROFILE_IMAGE,
                isPremium: false,
            };
        }
    }
    catch (error) {
        console.warn('프로필 정보를 불러오지 못해 기본값 사용:', error);
    }
    return {
        username: fallbackEmail.split('@')[0] || '사용자',
        profileImage: LOGIN_DEFAULT_PROFILE_IMAGE,
        isPremium: false,
    };
};
// 로그인 폼 처리
const initLoginForm = () => {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) {
        console.error('loginForm을 찾을 수 없습니다.');
        return;
    }
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const emailInput = document.getElementById('email');
        const passwordInput = document.getElementById('password');
        const email = emailInput.value.trim();
        const password = passwordInput.value.trim();
        if (!email || !password) {
            alert('이메일과 비밀번호를 입력해주세요.');
            return;
        }
        console.log('로그인 시도:', email);
        try {
            const data = await login(email, password);
            console.log('✅ 로그인 성공:', data);
            // 토큰 저장
            persistAuthTokens(data.access_token || data.token, data.refresh_token);
            // 헤더바 업데이트를 위한 localStorage 설정
            const resolvedAccessToken = data.access_token || data.token;
            if (!resolvedAccessToken) {
                throw new Error('로그인 토큰을 받지 못했습니다.');
            }
            localStorage.setItem('isLoggedIn', 'true');
            const headerUserInfo = await fetchHeaderUserInfo(resolvedAccessToken, email);
            localStorage.setItem('userInfo', JSON.stringify(headerUserInfo));
            sessionStorage.setItem(TASTE_PROMPT_AFTER_LOGIN_KEY, '1');
            alert('로그인 성공!');
            // 로그인 직전 페이지로 복귀 (없으면 홈)
            window.location.href = resolvePostLoginRedirectPath();
        }
        catch (error) {
            console.error('❌ 로그인 실패:', error);
            alert(error.message || '로그인 중 오류가 발생했습니다.');
        }
    });
    console.log('✅ 로그인 폼 초기화 완료');
};
// ==================== 소셜 로그인 ====================
const initSocialLogin = () => {
    const googleBtn = document.querySelector('.btn-google');
    const kakaoBtn = document.querySelector('.btn-kakao');
    const naverBtn = document.querySelector('.btn-naver');
    // Google 로그인
    if (googleBtn) {
        googleBtn.addEventListener('click', async () => {
            try {
                console.log('🔍 Google 로그인 시작...');
                const response = await fetch(`${LOGIN_API_BASE_URL}/auth/google`);
                const data = await response.json();
                if (data.success && data.auth_url) {
                    console.log('✅ Google 인증 URL 받음, 리다이렉트 중...');
                    // OAuth 페이지로 리다이렉트
                    window.location.href = data.auth_url;
                }
                else {
                    throw new Error('Google 인증 URL을 받지 못했습니다.');
                }
            }
            catch (error) {
                console.error('❌ Google 로그인 오류:', error);
                alert('Google 로그인 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
            }
        });
    }
    // Kakao 로그인
    if (kakaoBtn) {
        kakaoBtn.addEventListener('click', async () => {
            try {
                console.log('🔍 Kakao 로그인 시작...');
                const response = await fetch(`${LOGIN_API_BASE_URL}/auth/kakao`);
                const data = await response.json();
                if (data.success && data.auth_url) {
                    console.log('✅ Kakao 인증 URL 받음, 리다이렉트 중...');
                    window.location.href = data.auth_url;
                }
                else {
                    throw new Error('Kakao 인증 URL을 받지 못했습니다.');
                }
            }
            catch (error) {
                console.error('❌ Kakao 로그인 오류:', error);
                alert('Kakao 로그인 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
            }
        });
    }
    // Naver 로그인
    if (naverBtn) {
        naverBtn.addEventListener('click', async () => {
            try {
                console.log('🔍 Naver 로그인 시작...');
                const response = await fetch(`${LOGIN_API_BASE_URL}/auth/naver`);
                const data = await response.json();
                if (data.success && data.auth_url) {
                    console.log('✅ Naver 인증 URL 받음, 리다이렉트 중...');
                    // ✨ state 값 저장 (선택사항 - 보안 강화)
                    if (data.state) {
                        sessionStorage.setItem('naver_oauth_state', data.state);
                    }
                    // Naver 로그인 페이지로 이동
                    window.location.href = data.auth_url;
                }
                else {
                    throw new Error('Naver 인증 URL을 받지 못했습니다.');
                }
            }
            catch (error) {
                console.error('❌ Naver 로그인 오류:', error);
                alert('Naver 로그인 중 오류가 발생했습니다.');
            }
        });
    }
    console.log('✅ 소셜 로그인 버튼 초기화 완료');
};
// 메인 초기화
const initLogin = () => {
    console.log('🎬 Login 초기화 시작...');
    cachePostLoginRedirectOnEntry();
    initLoginForm();
    initSocialLogin();
    console.log('✨ Login 초기화 완료!');
};
document.addEventListener('DOMContentLoaded', initLogin);
export {};
