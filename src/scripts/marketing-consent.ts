import { API_BASE_URL as MARKETING_API_BASE_URL } from './runtime-config.js';

export {};

const CSRF_COOKIE_NAME = 'chaekmate_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';

const getToken = (): string | null => {
  const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
  if (!raw) return null;
  return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
};

const getCookieValue = (name: string): string | null => {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
};

const ensureAccessToken = async (): Promise<string | null> => {
  const existing = getToken();
  if (existing) return existing;

  const csrfToken = getCookieValue(CSRF_COOKIE_NAME);
  if (!csrfToken) return null;

  const response = await fetch(`${MARKETING_API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      [CSRF_HEADER_NAME]: csrfToken,
    },
    body: '{}',
  });

  if (!response.ok) return null;
  const payload = await response.json().catch(() => null) as { access_token?: string } | null;
  const accessToken = payload?.access_token?.trim() || '';
  if (!accessToken) return null;
  localStorage.setItem('access_token', accessToken);
  localStorage.setItem('token', accessToken);
  localStorage.setItem('isLoggedIn', 'true');
  return accessToken;
};

const getRedirectPath = (): string => {
  const params = new URLSearchParams(window.location.search);
  const redirect = params.get('redirect');
  if (redirect && redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.startsWith('/login.html')) {
    return redirect;
  }
  return '/home.html';
};

const setStatus = (message: string, isError = false): void => {
  const statusEl = document.getElementById('marketingConsentStatus');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#bd1f2d' : '#4b5563';
};

const updateMarketingConsent = async (token: string): Promise<void> => {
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

const ensureRequiredProfileCompleted = async (token: string): Promise<boolean> => {
  const response = await fetch(`${MARKETING_API_BASE_URL}/mypage/overview`, {
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) return true;
  const payload = await response.json().catch(() => null) as { data?: { profile?: { profile_completed?: boolean } } } | null;
  return payload?.data?.profile?.profile_completed === true;
};

const initMarketingConsentPage = (): void => {
  const agreeButton = document.getElementById('marketingAgreeBtn') as HTMLButtonElement | null;
  if (!agreeButton) return;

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
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '동의 저장 중 오류가 발생했습니다.', true);
      agreeButton.disabled = false;
    }
  });
};

document.addEventListener('DOMContentLoaded', initMarketingConsentPage);
