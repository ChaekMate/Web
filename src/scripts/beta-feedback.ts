import { API_BASE_URL as BETA_FEEDBACK_API_BASE_URL } from './runtime-config.js';

export {};

interface StoredUserInfo {
  username?: string;
}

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

const getRefreshToken = (): string | null => {
  const raw = localStorage.getItem('refresh_token');
  if (!raw) return null;
  return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
};

const ensureAccessToken = async (): Promise<string | null> => {
  const existing = getToken();
  if (existing) return existing;

  const refreshToken = getRefreshToken();
  const csrfToken = getCookieValue(CSRF_COOKIE_NAME);
  if (!csrfToken && !refreshToken) return null;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (csrfToken) {
    headers[CSRF_HEADER_NAME] = csrfToken;
  }

  const response = await fetch(`${BETA_FEEDBACK_API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    credentials: refreshToken && !csrfToken ? 'omit' : 'include',
    headers,
    body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {}),
  });

  if (!response.ok) return null;
  const payload = await response.json().catch(() => null) as { access_token?: string } | null;
  const accessToken = payload?.access_token?.trim() || '';
  if (!accessToken) return null;
  localStorage.setItem('access_token', accessToken);
  localStorage.setItem('token', accessToken);
  if (typeof (payload as { refresh_token?: string } | null)?.refresh_token === 'string' && payload.refresh_token.trim()) {
    localStorage.setItem('refresh_token', payload.refresh_token.trim());
  }
  localStorage.setItem('isLoggedIn', 'true');
  return accessToken;
};

const setStatusMessage = (message: string, isError = false): void => {
  const statusEl = document.getElementById('betaFeedbackStatus');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#bd1f2d' : '#4b5563';
};

const fetchNicknameFromServer = async (): Promise<string> => {
  const token = getToken();
  if (!token) return '';

  try {
    const response = await fetch(`${BETA_FEEDBACK_API_BASE_URL}/auth/me`, {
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
  const nicknameInput = document.getElementById('feedbackNickname') as HTMLInputElement | null;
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
      // Ignore broken local storage payloads.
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
    alert('로그인 후 의견 제출이 가능합니다.');
    window.location.href = `/login.html?redirect=${encodeURIComponent(window.location.pathname)}`;
    return;
  }

  const nicknameInput = document.getElementById('feedbackNickname') as HTMLInputElement | null;
  const titleInput = document.getElementById('feedbackTitle') as HTMLInputElement | null;
  const contentInput = document.getElementById('feedbackContent') as HTMLTextAreaElement | null;

  if (!nicknameInput || !titleInput || !contentInput) return;

  const nickname = nicknameInput.value.trim();
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title || !content) {
    setStatusMessage('제목과 자유 의견을 모두 입력해 주세요.', true);
    return;
  }

  setStatusMessage('자유 의견을 저장하는 중입니다...');

  try {
    const response = await fetch(`${BETA_FEEDBACK_API_BASE_URL}/inquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        [CSRF_HEADER_NAME]: getCookieValue(CSRF_COOKIE_NAME) || '',
      },
      body: JSON.stringify({
        category: 'suggestion',
        title: `[베타 의견] ${title}`,
        content: `[작성자 닉네임]\n${nickname || '-'}\n\n[의견 내용]\n${content}`,
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { detail?: string } | null;
      setStatusMessage(payload?.detail || '의견 제출에 실패했습니다.', true);
      return;
    }

    titleInput.value = '';
    contentInput.value = '';
    setStatusMessage('자유 의견이 저장되었습니다. 추가 의견도 계속 남길 수 있습니다.');
    alert('자유 의견이 저장되었습니다. 감사합니다!');
  } catch {
    setStatusMessage('의견 제출 중 오류가 발생했습니다.', true);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  void ensureAccessToken();
  void applyStoredNickname();

  const form = document.getElementById('betaFeedbackForm') as HTMLFormElement | null;
  form?.addEventListener('submit', (event) => {
    void handleSubmit(event);
  });
});
