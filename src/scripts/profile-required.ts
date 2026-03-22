import { API_BASE_URL as PROFILE_REQUIRED_API_BASE_URL } from './runtime-config.js';

export {};

const DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const CSRF_COOKIE_NAME = 'chaekmate_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';

type OverviewPayload = {
  success: boolean;
  data: {
    profile: {
      name: string;
      nickname?: string | null;
      phone_number?: string | null;
      birth_date?: string | null;
      gender?: string | null;
      profile_completed?: boolean;
      profile_image?: string | null;
    };
    settings?: {
      marketing_notice?: boolean;
    };
    personalization_consent?: {
      status?: 'pending' | 'agreed' | 'declined';
    };
  };
};

function getToken(): string | null {
  const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
  if (!raw) return null;
  return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}

function getCookieValue(name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function ensureAccessToken(): Promise<string | null> {
  const existing = getToken();
  if (existing) return existing;

  const csrfToken = getCookieValue(CSRF_COOKIE_NAME);
  if (!csrfToken) return null;

  const response = await fetch(`${PROFILE_REQUIRED_API_BASE_URL}/auth/refresh`, {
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
}

function getRedirectPath(): string {
  const params = new URLSearchParams(window.location.search);
  const redirect = params.get('redirect');
  if (redirect && redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.startsWith('/login.html')) {
    return redirect;
  }
  return '/home.html';
}

function setStatus(message: string, isError = false): void {
  const statusEl = document.getElementById('profileRequiredStatus');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#dc2626' : '#4b5563';
}

async function fetchOverview(token: string): Promise<OverviewPayload['data']> {
  const response = await fetch(`${PROFILE_REQUIRED_API_BASE_URL}/mypage/overview`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status === 401) {
    window.location.href = `/login.html?redirect=${encodeURIComponent('/profile-required.html')}`;
    throw new Error('AUTH_REDIRECT');
  }

  const payload = (await response.json()) as OverviewPayload;
  if (!response.ok || !payload.success) {
    throw new Error('프로필 정보를 불러오지 못했습니다.');
  }

  return payload.data;
}

function applyOverview(data: OverviewPayload['data']): void {
  const titleEl = document.getElementById('profileRequiredTitle');
  if (titleEl) titleEl.textContent = data.profile.profile_completed ? '프로필 수정' : '기본 정보 입력';

  const nameInput = document.getElementById('requiredName') as HTMLInputElement | null;
  const nicknameInput = document.getElementById('requiredNickname') as HTMLInputElement | null;
  const phoneInput = document.getElementById('requiredPhone') as HTMLInputElement | null;
  const birthInput = document.getElementById('requiredBirthDate') as HTMLInputElement | null;
  const genderInput = document.querySelector<HTMLInputElement>(`input[name="requiredGender"][value="${data.profile.gender || ''}"]`);

  if (nameInput) nameInput.value = data.profile.name || '';
  if (nicknameInput) nicknameInput.value = data.profile.nickname || '';
  if (phoneInput) phoneInput.value = data.profile.phone_number || '';
  if (birthInput) birthInput.value = data.profile.birth_date || '';
  if (genderInput) genderInput.checked = true;
}

async function saveProfile(token: string): Promise<void> {
  const nameInput = document.getElementById('requiredName') as HTMLInputElement | null;
  const nicknameInput = document.getElementById('requiredNickname') as HTMLInputElement | null;
  const phoneInput = document.getElementById('requiredPhone') as HTMLInputElement | null;
  const birthInput = document.getElementById('requiredBirthDate') as HTMLInputElement | null;
  const genderInput = document.querySelector<HTMLInputElement>('input[name="requiredGender"]:checked');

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

  const payload = await response.json().catch(() => null) as { success?: boolean; detail?: string; data?: { name?: string } } | null;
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
    } catch {
      localStorage.setItem('userInfo', JSON.stringify({
        username: payload.data?.name || name,
        profileImage: DEFAULT_PROFILE_IMAGE,
        isPremium: false,
      }));
    }
  }
}

function resolveNextPath(overview: OverviewPayload['data']): string {
  const redirectPath = getRedirectPath();
  const marketingAgreed = overview.settings?.marketing_notice === true;
  const personalizationAgreed = overview.personalization_consent?.status === 'agreed';
  if (!marketingAgreed || !personalizationAgreed) {
    return `/marketing-consent.html?redirect=${encodeURIComponent(redirectPath)}`;
  }
  return redirectPath;
}

function initSearch(): void {
  const searchBtn = document.getElementById('searchBtn');
  const searchInput = document.getElementById('searchInput') as HTMLInputElement | null;
  const handleSearch = (): void => {
    const keyword = searchInput?.value.trim();
    if (!keyword) return;
    window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
  };
  searchBtn?.addEventListener('click', handleSearch);
  searchInput?.addEventListener('keypress', (event: KeyboardEvent) => {
    if (event.key === 'Enter') handleSearch();
  });
}

async function initProfileRequiredPage(): Promise<void> {
  const token = await ensureAccessToken();
  if (!token) {
    window.location.href = `/login.html?redirect=${encodeURIComponent('/profile-required.html')}`;
    return;
  }

  initSearch();

  try {
    const overview = await fetchOverview(token);
    applyOverview(overview);

    const form = document.getElementById('profileRequiredForm') as HTMLFormElement | null;
    const submitBtn = document.getElementById('profileRequiredSubmit') as HTMLButtonElement | null;
    if (!form || !submitBtn) return;

    form.addEventListener('submit', async (event: Event) => {
      event.preventDefault();
      submitBtn.disabled = true;
      setStatus('기본 정보를 저장하는 중입니다...');
      try {
        await saveProfile(token);
        const refreshedOverview = await fetchOverview(token);
        setStatus('기본 정보가 저장되었습니다. 다음 단계로 이동합니다.');
        window.location.href = resolveNextPath(refreshedOverview);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : '프로필 저장 중 오류가 발생했습니다.', true);
        submitBtn.disabled = false;
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'AUTH_REDIRECT') return;
    setStatus('프로필 정보를 불러오지 못했습니다.', true);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void initProfileRequiredPage();
  });
} else {
  void initProfileRequiredPage();
}
