import { API_BASE_URL as SOCIAL_COMPLETE_API_BASE_URL } from './runtime-config.js';

export {};

const DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';
const TASTE_PROMPT_AFTER_LOGIN_KEY = 'chaekmate_taste_prompt_after_login';

interface SocialCompleteResponse {
    success: boolean;
    access_token?: string;
    refresh_token?: string;
    token_type: string;
    is_new_user?: boolean;
}

interface HeaderUserInfo {
    username: string;
    profileImage: string;
    isPremium: boolean;
    profileCompleted: boolean;
}

function getCurrentPathWithQuery(): string {
    return `${window.location.pathname}${window.location.search}`;
}

function getLoginRedirectUrl(): string {
    return `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
}

function consumePostLoginRedirect(): string | null {
    const value = sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY);
    if (!value) return null;
    sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
    return value;
}

function resolvePostLoginRedirectPath(): string {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('redirect');
    if (fromQuery && fromQuery.startsWith('/') && !fromQuery.startsWith('//') && !fromQuery.startsWith('/login.html')) {
        return fromQuery;
    }

    const fromStorage = consumePostLoginRedirect();
    if (fromStorage && fromStorage.startsWith('/') && !fromStorage.startsWith('//') && !fromStorage.startsWith('/login.html')) {
        return fromStorage;
    }

    return '/home.html';
}

function parseErrorDetail(payload: any): string {
    if (!payload) return '요청 처리에 실패했습니다.';
    if (typeof payload.detail === 'string') return payload.detail;
    if (Array.isArray(payload.detail) && payload.detail.length > 0) {
        const first = payload.detail[0];
        if (typeof first === 'string') return first;
        if (first && typeof first.msg === 'string') return first.msg;
    }
    return '요청 처리에 실패했습니다.';
}

function persistAuthTokens(accessToken?: string, refreshToken?: string): void {
    if (accessToken) {
        localStorage.setItem('access_token', accessToken);
        localStorage.setItem('token', accessToken);
    }
    if (refreshToken) {
        localStorage.setItem('refresh_token', refreshToken);
    } else {
        localStorage.removeItem('refresh_token');
    }
}

async function fetchHeaderUserInfo(token: string): Promise<HeaderUserInfo> {
    if (!token) {
        return {
            username: '사용자',
            profileImage: DEFAULT_PROFILE_IMAGE,
            isPremium: false,
            profileCompleted: false,
        };
    }
    try {
        const response = await fetch(`${SOCIAL_COMPLETE_API_BASE_URL}/mypage/overview`, {
            cache: 'no-store',
            headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
            throw new Error('프로필 조회 실패');
        }

        const data = await response.json();
        if (data?.success && data?.data?.profile) {
            return {
                username: data.data.profile.name || '사용자',
                profileImage: data.data.profile.profile_image || DEFAULT_PROFILE_IMAGE,
                isPremium: false,
                profileCompleted: data.data.profile.profile_completed === true,
            };
        }
    } catch (error) {
        console.warn('프로필 정보 조회 실패:', error);
    }

    return {
        username: '사용자',
        profileImage: DEFAULT_PROFILE_IMAGE,
        isPremium: false,
        profileCompleted: false,
    };
}

async function fetchBetaAccessStatus(token: string): Promise<boolean> {
    if (!token) {
        return false;
    }

    const response = await fetch(`${SOCIAL_COMPLETE_API_BASE_URL}/beta-access/status`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
        throw new Error('베타 권한 조회 실패');
    }

    const data = await response.json();
    return data?.has_beta_access === true;
}

async function submitSocialComplete(email: string, pendingToken: string): Promise<SocialCompleteResponse> {
    const response = await fetch(`${SOCIAL_COMPLETE_API_BASE_URL}/auth/social/complete`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            pending_token: pendingToken,
            email
        })
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(parseErrorDetail(payload));
    }

    return payload as SocialCompleteResponse;
}

function initSocialComplete(): void {
    const params = new URLSearchParams(window.location.search);
    const pendingToken = params.get('pending_token');
    const provider = (params.get('provider') || 'social').toLowerCase();

    const providerLabel = document.getElementById('providerLabel');
    if (providerLabel) {
        providerLabel.textContent = provider === 'kakao'
            ? 'Kakao'
            : provider === 'google'
                ? 'Google'
                : provider === 'naver'
                    ? 'Naver'
                    : provider;
    }

    if (!pendingToken) {
        alert('추가 인증 토큰이 없습니다. 다시 로그인해주세요.');
        window.location.href = getLoginRedirectUrl();
        return;
    }

    const form = document.getElementById('socialCompleteForm') as HTMLFormElement | null;
    const emailInput = document.getElementById('socialEmail') as HTMLInputElement | null;
    const submitBtn = document.getElementById('submitBtn') as HTMLButtonElement | null;
    const noticeText = document.getElementById('noticeText');

    if (!form || !emailInput || !submitBtn) return;

    form.addEventListener('submit', async (event: Event) => {
        event.preventDefault();
        const email = emailInput.value.trim();
        if (!email) {
            alert('이메일을 입력해주세요.');
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = '처리 중...';
        if (noticeText) noticeText.textContent = '입력한 이메일로 계정을 생성하고 있습니다.';

        try {
            const data = await submitSocialComplete(email, pendingToken);
            if (data.access_token) {
                persistAuthTokens(data.access_token, data.refresh_token);
            }
            localStorage.setItem('isLoggedIn', 'true');
            sessionStorage.setItem(TASTE_PROMPT_AFTER_LOGIN_KEY, '1');

            const userInfo = await fetchHeaderUserInfo(data.access_token || '');
            localStorage.setItem('userInfo', JSON.stringify(userInfo));
            const hasBetaAccess = await fetchBetaAccessStatus(data.access_token || '');

            const redirectPath = resolvePostLoginRedirectPath();
            if (noticeText) {
                noticeText.textContent = data.is_new_user || !userInfo.profileCompleted
                    ? '로그인 완료! 정보 입력 페이지로 이동합니다.'
                    : !hasBetaAccess && redirectPath !== '/chaekmate.html'
                        ? '로그인 완료! 베타 코드 확인 페이지로 이동합니다.'
                    : '로그인 완료! 이동 중입니다.';
            }
            window.location.href = data.is_new_user || !userInfo.profileCompleted
                ? `/profile-required.html?redirect=${encodeURIComponent(redirectPath)}`
                : !hasBetaAccess && redirectPath !== '/chaekmate.html'
                    ? '/chaekmate.html?beta_required=1'
                : redirectPath;
        } catch (error) {
            console.error('소셜 로그인 추가 단계 실패:', error);
            alert(error instanceof Error ? error.message : '처리에 실패했습니다.');
            if (noticeText) noticeText.textContent = '다시 시도해주세요.';
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = '계속하기';
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSocialComplete);
} else {
    initSocialComplete();
}
