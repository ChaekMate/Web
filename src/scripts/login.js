var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
// login.ts 수정
console.log('🔐 ChaekMate Login 로드 완료!');
const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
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
const login = (email, password) => __awaiter(this, void 0, void 0, function* () {
    try {
        const response = yield fetch(`${API_BASE_URL}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password })
        });
        const data = yield response.json();
        if (!response.ok) {
            throw new Error(data.detail || '로그인에 실패했습니다.');
        }
        return data;
    }
    catch (error) {
        throw error;
    }
});
const fetchHeaderUserInfo = (token, fallbackEmail) => __awaiter(this, void 0, void 0, function* () {
    var _a;
    try {
        const response = yield fetch(`${API_BASE_URL}/mypage/overview`, {
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok) {
            throw new Error('프로필 조회 실패');
        }
        const data = yield response.json();
        if ((data === null || data === void 0 ? void 0 : data.success) && ((_a = data === null || data === void 0 ? void 0 : data.data) === null || _a === void 0 ? void 0 : _a.profile)) {
            return {
                username: data.data.profile.name || fallbackEmail.split('@')[0] || '사용자',
                profileImage: data.data.profile.profile_image || DEFAULT_PROFILE_IMAGE,
                isPremium: false,
            };
        }
    }
    catch (error) {
        console.warn('프로필 정보를 불러오지 못해 기본값 사용:', error);
    }
    return {
        username: fallbackEmail.split('@')[0] || '사용자',
        profileImage: DEFAULT_PROFILE_IMAGE,
        isPremium: false,
    };
});
// 로그인 폼 처리
const initLoginForm = () => {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) {
        console.error('loginForm을 찾을 수 없습니다.');
        return;
    }
    loginForm.addEventListener('submit', (e) => __awaiter(this, void 0, void 0, function* () {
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
            const data = yield login(email, password);
            console.log('✅ 로그인 성공:', data);
            // 토큰 저장
            persistAuthTokens(data.access_token || data.token, data.refresh_token);
            // 헤더바 업데이트를 위한 localStorage 설정
            const resolvedAccessToken = data.access_token || data.token;
            if (!resolvedAccessToken) {
                throw new Error('로그인 토큰을 받지 못했습니다.');
            }
            localStorage.setItem('isLoggedIn', 'true');
            const headerUserInfo = yield fetchHeaderUserInfo(resolvedAccessToken, email);
            localStorage.setItem('userInfo', JSON.stringify(headerUserInfo));
            alert('로그인 성공!');
            // 홈으로 이동
            window.location.href = '/home.html';
        }
        catch (error) {
            console.error('❌ 로그인 실패:', error);
            alert(error.message || '로그인 중 오류가 발생했습니다.');
        }
    }));
    console.log('✅ 로그인 폼 초기화 완료');
};
// ==================== 소셜 로그인 ====================
const initSocialLogin = () => {
    const googleBtn = document.querySelector('.btn-google');
    const kakaoBtn = document.querySelector('.btn-kakao');
    const naverBtn = document.querySelector('.btn-naver');
    // Google 로그인
    if (googleBtn) {
        googleBtn.addEventListener('click', () => __awaiter(this, void 0, void 0, function* () {
            try {
                console.log('🔍 Google 로그인 시작...');
                const response = yield fetch(`${API_BASE_URL}/auth/google`);
                const data = yield response.json();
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
        }));
    }
    // Kakao 로그인
    if (kakaoBtn) {
        kakaoBtn.addEventListener('click', () => __awaiter(this, void 0, void 0, function* () {
            try {
                console.log('🔍 Kakao 로그인 시작...');
                const response = yield fetch(`${API_BASE_URL}/auth/kakao`);
                const data = yield response.json();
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
        }));
    }
    // Naver 로그인
    if (naverBtn) {
        naverBtn.addEventListener('click', () => __awaiter(this, void 0, void 0, function* () {
            try {
                console.log('🔍 Naver 로그인 시작...');
                const response = yield fetch(`${API_BASE_URL}/auth/naver`);
                const data = yield response.json();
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
        }));
    }
    console.log('✅ 소셜 로그인 버튼 초기화 완료');
};
// 메인 초기화
const initLogin = () => {
    console.log('🎬 Login 초기화 시작...');
    initLoginForm();
    initSocialLogin();
    console.log('✨ Login 초기화 완료!');
};
document.addEventListener('DOMContentLoaded', initLogin);
