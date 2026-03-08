export {};

interface StoredUserInfo {
  username?: string;
}

const BETA_SURVEY_API_BASE_URL = 'http://localhost:8000/api/v1';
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

  const response = await fetch(`${BETA_SURVEY_API_BASE_URL}/auth/refresh`, {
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

const getStatusElement = (): HTMLElement | null => document.getElementById('betaSurveyStatus');

const setStatusMessage = (message: string, isError = false): void => {
  const statusEl = getStatusElement();
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#bd1f2d' : '#4b5563';
};

const fetchNicknameFromServer = async (): Promise<string> => {
  const token = getToken();
  if (!token) return '';

  try {
    const response = await fetch(`${BETA_SURVEY_API_BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return '';

    const data = await response.json() as { name?: string };
    return (data.name || '').trim();
  } catch {
    return '';
  }
};

const applyStoredNickname = async (): Promise<void> => {
  const nicknameInput = document.getElementById('nickname') as HTMLInputElement | null;
  if (!nicknameInput || nicknameInput.value.trim()) return;

  const raw = localStorage.getItem('userInfo');
  if (raw) {
    try {
      const userInfo = JSON.parse(raw) as StoredUserInfo;
      const username = (userInfo.username || '').trim();
      if (username) {
        nicknameInput.value = username;
        return;
      }
    } catch {
      // Ignore broken local storage payloads and leave manual input available.
    }
  }

  const serverNickname = await fetchNicknameFromServer();
  if (serverNickname) {
    nicknameInput.value = serverNickname;
  }
};

const handleSubmit = async (event: Event): Promise<void> => {
  event.preventDefault();

  const token = await ensureAccessToken();
  if (!token) {
    alert('로그인 후 설문 제출이 가능합니다.');
    window.location.href = `/login.html?redirect=${encodeURIComponent(window.location.pathname)}`;
    return;
  }

  const nicknameInput = document.getElementById('nickname') as HTMLInputElement | null;
  const usageLevel = document.getElementById('usageLevel') as HTMLSelectElement | null;
  const satisfaction = document.getElementById('satisfaction') as HTMLSelectElement | null;
  const opinion = document.getElementById('opinion') as HTMLTextAreaElement | null;

  if (!nicknameInput || !usageLevel || !satisfaction || !opinion) return;

  setStatusMessage('설문 응답을 저장하는 중입니다...');

  try {
    const response = await fetch(`${BETA_SURVEY_API_BASE_URL}/beta-surveys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [CSRF_HEADER_NAME]: getCookieValue(CSRF_COOKIE_NAME) || '',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        nickname: nicknameInput.value.trim(),
        usage_level: usageLevel.value,
        satisfaction: Number(satisfaction.value),
        opinion: opinion.value.trim(),
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { detail?: string } | null;
      setStatusMessage(payload?.detail || '설문 제출에 실패했습니다.', true);
      return;
    }

    usageLevel.value = '';
    satisfaction.value = '';
    opinion.value = '';
    setStatusMessage('설문 응답이 저장되었습니다. ERP 페이지에서 바로 확인할 수 있습니다.');
    alert('설문 응답이 저장되었습니다. 감사합니다!');
  } catch {
    setStatusMessage('설문 제출 중 오류가 발생했습니다.', true);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  void ensureAccessToken();
  void applyStoredNickname();
  const form = document.getElementById('betaSurveyForm') as HTMLFormElement | null;
  form?.addEventListener('submit', (event) => {
    void handleSubmit(event);
  });
});
