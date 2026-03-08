console.log('📝 ChaekMate Signup 로드 완료!');
const SIGNUP_API_BASE_URL = 'http://localhost:8000/api/v1';
const requestSocialAuthUrl = async (provider) => {
    const response = await fetch(`${SIGNUP_API_BASE_URL}/auth/${provider}`, {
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
const initSignupSocial = () => {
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
    console.log('✅ 소셜 회원가입 버튼 초기화 완료');
};
const initSignup = () => {
    console.log('🎬 ChaekMate Signup 초기화 시작...');
    initSignupSocial();
    const goLoginBtn = document.getElementById('goLoginBtn');
    goLoginBtn === null || goLoginBtn === void 0 ? void 0 : goLoginBtn.addEventListener('click', () => {
        window.location.href = '/login.html';
    });
    console.log('✨ ChaekMate Signup 초기화 완료!');
};
document.addEventListener('DOMContentLoaded', initSignup);
export {};
