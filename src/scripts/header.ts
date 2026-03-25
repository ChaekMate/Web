import { API_BASE_URL as HEADER_API_BASE_URL } from './runtime-config.js';

export {};

console.log('HEADER TS START');

const HEADER_DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';
const SESSION_LAST_ACTIVITY_KEY = 'session_last_activity_at';
const SESSION_LAST_CLOSED_AT_KEY = 'session_last_closed_at';
const ACCESS_REFRESH_BEFORE_MS = 5 * 60 * 1000; // access 만료 5분 전 갱신
const ACTIVE_WINDOW_MS = 2 * 60 * 1000; // 최근 2분 이내 활동 시 활성 사용자로 간주
const CLOSED_AUTO_LOGOUT_MS = 10 * 60 * 1000; // 페이지 종료 후 10분 미복귀 시 로그아웃
const SESSION_MONITOR_INTERVAL_MS = 60 * 1000;
const ACTIVITY_WRITE_THROTTLE_MS = 15 * 1000;
const NOTIFICATION_POLL_INTERVAL_MS = 30 * 1000;
const PERSONALIZATION_CONSENT_SETUP_PATH = '/taste-profile-setup.html';
const MARKETING_CONSENT_PATH = '/marketing-consent.html';
const PROFILE_REQUIRED_PATH = '/profile-required.html';
const BETA_ENTRY_PATH = '/chaekmate.html';
const CSRF_COOKIE_NAME = 'chaekmate_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
const CONSENT_GATE_EXEMPT_PATHS = new Set([
  '/login.html',
  '/auth-callback.html',
  '/social-complete.html',
  PROFILE_REQUIRED_PATH,
  MARKETING_CONSENT_PATH,
]);
const BETA_GATE_EXEMPT_PATHS = new Set([
  '/login.html',
  '/auth-callback.html',
  '/social-complete.html',
  PROFILE_REQUIRED_PATH,
  MARKETING_CONSENT_PATH,
  BETA_ENTRY_PATH,
]);
let sessionMonitorTimer: number | null = null;
let lastActivityWriteAt = 0;
let refreshInFlight: Promise<boolean> | null = null;
let notificationPollTimer: number | null = null;
let notificationPanelElement: HTMLElement | null = null;
let notificationOutsideHandler: ((event: MouseEvent) => void) | null = null;

interface UserInfo {
  username: string;
  profileImage: string;
  isPremium?: boolean;
  isAdmin?: boolean;
}

type PersonalizationConsentStatus = 'pending' | 'agreed' | 'declined';

interface PersonalizationConsentResponse {
  success: boolean;
  status: PersonalizationConsentStatus;
  can_use_personalization: boolean;
}

interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  target_url?: string | null;
  is_read: boolean;
  created_at: string;
}

interface NotificationListResponse {
  success: boolean;
  data?: {
    items: NotificationItem[];
    total: number;
    unread_count: number;
  };
}

function getCurrentPathWithQuery(): string {
  return `${window.location.pathname}${window.location.search}`;
}

function getPathAliases(path: string): Set<string> {
  const aliases = new Set<string>([path]);
  if (path.endsWith('.html')) {
    aliases.add(path.slice(0, -5));
  }
  return aliases;
}

function pathMatches(path: string, targetPath: string): boolean {
  return getPathAliases(targetPath).has(path);
}

function getLoginRedirectUrl(): string {
  return `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
}

function cacheCurrentPageForPostLogin(): void {
  const path = window.location.pathname;
  if (
    pathMatches(path, '/login.html')
    || pathMatches(path, '/auth-callback.html')
    || pathMatches(path, PROFILE_REQUIRED_PATH)
    || pathMatches(path, MARKETING_CONSENT_PATH)
  ) return;
  sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, getCurrentPathWithQuery());
}

function clearAuthStorage(): void {
  localStorage.removeItem('isLoggedIn');
  localStorage.removeItem('userInfo');
  localStorage.removeItem('access_token');
  localStorage.removeItem('token');
  localStorage.removeItem('refresh_token');
}

function clearAccessTokenOnly(): void {
  localStorage.removeItem('access_token');
  localStorage.removeItem('token');
}

function getCookieValue(name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function getCsrfToken(): string | null {
  return getCookieValue(CSRF_COOKIE_NAME);
}

function normalizeToken(rawToken: string | null): string | null {
  if (!rawToken) return null;
  const normalized = rawToken.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
  return normalized || null;
}

function getRefreshToken(): string | null {
  return normalizeToken(localStorage.getItem('refresh_token'));
}

function decodeJwtPayload(token: string): any | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payloadJson = decodeURIComponent(
      atob(payloadBase64)
        .split('')
        .map((char) => `%${(`00${char.charCodeAt(0).toString(16)}`).slice(-2)}`)
        .join(''),
    );
    return JSON.parse(payloadJson);
  } catch {
    return null;
  }
}

function getTokenExpiryMs(token: string): number | null {
  const payload = decodeJwtPayload(token);
  const exp = typeof payload?.exp === 'number' ? payload.exp : null;
  if (!exp) return null;
  return exp * 1000;
}

function isTokenExpired(token: string): boolean {
  const expMs = getTokenExpiryMs(token);
  if (!expMs) return false;
  return Date.now() >= expMs;
}

function isAccessTokenExpiringSoon(token: string, thresholdMs: number = ACCESS_REFRESH_BEFORE_MS): boolean {
  const expMs = getTokenExpiryMs(token);
  if (!expMs) return false;
  return Date.now() >= expMs - thresholdMs;
}

function touchActivity(force = false): void {
  const now = Date.now();
  if (!force && now - lastActivityWriteAt < ACTIVITY_WRITE_THROTTLE_MS) return;
  lastActivityWriteAt = now;
  localStorage.setItem(SESSION_LAST_ACTIVITY_KEY, String(now));
  localStorage.removeItem(SESSION_LAST_CLOSED_AT_KEY);
}

function getLastActivityAt(): number {
  const raw = localStorage.getItem(SESSION_LAST_ACTIVITY_KEY);
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isRecentlyActive(): boolean {
  const lastActivityAt = getLastActivityAt();
  if (!lastActivityAt) return true;
  return Date.now() - lastActivityAt <= ACTIVE_WINDOW_MS;
}

function persistAuthTokens(accessToken: string, refreshToken?: string | null): void {
  localStorage.setItem('access_token', accessToken);
  localStorage.setItem('token', accessToken);
  if (refreshToken) {
    localStorage.setItem('refresh_token', refreshToken);
  } else {
    localStorage.removeItem('refresh_token');
  }
  localStorage.setItem('isLoggedIn', 'true');
}

async function refreshSessionTokens(reason: string): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = getRefreshToken();
  const csrfToken = getCsrfToken();
  if (!refreshToken && !csrfToken) return false;
  if (refreshToken && isTokenExpired(refreshToken)) {
    clearAuthStorage();
    return false;
  }

  refreshInFlight = (async () => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (csrfToken) {
        headers[CSRF_HEADER_NAME] = csrfToken;
      }
      const response = await fetch(`${HEADER_API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {}),
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          clearAuthStorage();
        }
        return false;
      }

      const result = await response.json();
      if (!result?.success || !result?.access_token) return false;

      persistAuthTokens(result.access_token, result.refresh_token || refreshToken || null);
      touchActivity(true);
      console.log(`[session] token refreshed (${reason})`);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function maybeRefreshSession(reason: string, force = false): Promise<void> {
  const accessToken = normalizeToken(localStorage.getItem('access_token') || localStorage.getItem('token'));
  const refreshToken = getRefreshToken();
  const csrfToken = getCsrfToken();
  if (!refreshToken && !csrfToken) return;

  if (refreshToken && isTokenExpired(refreshToken)) {
    clearAuthStorage();
    return;
  }

  const needsRefresh = !accessToken || isAccessTokenExpiringSoon(accessToken);
  if (!needsRefresh) return;
  if (!force && !isRecentlyActive()) return;

  await refreshSessionTokens(reason);
}

function applyClosedPageAutoLogoutPolicy(): boolean {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  const closedAtRaw = localStorage.getItem(SESSION_LAST_CLOSED_AT_KEY);
  if (!closedAtRaw) return false;

  const closedAt = Number(closedAtRaw);
  localStorage.removeItem(SESSION_LAST_CLOSED_AT_KEY);
  if (!Number.isFinite(closedAt)) return false;

  const idleAfterCloseMs = Date.now() - closedAt;
  if (idleAfterCloseMs > CLOSED_AUTO_LOGOUT_MS) {
    clearAuthStorage();
    return true;
  }
  return false;
}

function setupActivityListeners(): void {
  const onActivity = (): void => touchActivity(false);
  ['click', 'keydown', 'scroll', 'mousemove', 'touchstart'].forEach((eventName) => {
    window.addEventListener(eventName, onActivity, { passive: true });
  });

  window.addEventListener('focus', () => touchActivity(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      touchActivity(true);
      void maybeRefreshSession('visibility');
    }
  });
}

function setupCloseTimestampTracking(): void {
  const markClosed = (): void => {
    localStorage.setItem(SESSION_LAST_CLOSED_AT_KEY, String(Date.now()));
  };
  window.addEventListener('beforeunload', markClosed);
  window.addEventListener('pagehide', markClosed);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      markClosed();
    }
  });
}

function startSessionMonitor(): void {
  if (sessionMonitorTimer !== null) {
    window.clearInterval(sessionMonitorTimer);
  }
  sessionMonitorTimer = window.setInterval(() => {
    void maybeRefreshSession('interval');
  }, SESSION_MONITOR_INTERVAL_MS);
}

async function bootstrapSession(): Promise<void> {
  const wasAutoLoggedOut = applyClosedPageAutoLogoutPolicy();
  if (wasAutoLoggedOut) {
    window.location.replace(getCurrentPathWithQuery());
    return;
  }
  touchActivity(true);
  await maybeRefreshSession('bootstrap', true);
  setupActivityListeners();
  setupCloseTimestampTracking();
  startSessionMonitor();
}

function getValidAccessToken(): string | null {
  const token = normalizeToken(localStorage.getItem('access_token') || localStorage.getItem('token'));
  if (!token) return null;

  if (isTokenExpired(token)) {
    clearAccessTokenOnly();
    return null;
  }

  if (localStorage.getItem('access_token') !== token) {
    localStorage.setItem('access_token', token);
  }
  if (localStorage.getItem('token') !== token) {
    localStorage.setItem('token', token);
  }

  return token;
}

function getStoredUserInfo(): UserInfo | null {
  const userInfoStr = localStorage.getItem('userInfo');
  if (!userInfoStr) return null;

  try {
    const parsed = JSON.parse(userInfoStr) as Partial<UserInfo>;
    return {
      username: parsed.username || '사용자',
      profileImage: parsed.profileImage || HEADER_DEFAULT_PROFILE_IMAGE,
      isPremium: Boolean(parsed.isPremium),
      isAdmin: Boolean(parsed.isAdmin),
    };
  } catch {
    return null;
  }
}

function getFallbackHeaderUserInfo(): UserInfo {
  return {
    username: '사용자',
    profileImage: HEADER_DEFAULT_PROFILE_IMAGE,
    isPremium: false,
    isAdmin: false,
  };
}

async function hydrateUserInfoFromServer(): Promise<UserInfo | null> {
  let token = getValidAccessToken();
  if (!token) {
    await maybeRefreshSession('hydrate', true);
    token = getValidAccessToken();
  }
  if (!token) return null;

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/mypage/overview`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
      clearAuthStorage();
      return null;
    }
    if (!response.ok) return null;

    const result = await response.json();
    if (!result?.success || !result?.data?.profile) return null;

    let isAdmin = false;
    try {
      const meResponse = await fetch(`${HEADER_API_BASE_URL}/auth/me`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (meResponse.ok) {
        const meData = await meResponse.json();
        isAdmin = Boolean(meData?.is_admin);
      }
    } catch {
      isAdmin = false;
    }

    const serverUserInfo: UserInfo = {
      username: result.data.profile.name || '사용자',
      profileImage: result.data.profile.profile_image || HEADER_DEFAULT_PROFILE_IMAGE,
      isPremium: false,
      isAdmin,
    };

    localStorage.setItem('userInfo', JSON.stringify(serverUserInfo));
    localStorage.setItem('isLoggedIn', 'true');
    return serverUserInfo;
  } catch {
    return null;
  }
}

function removePersonalizationConsentModal(): void {
  const modal = document.querySelector('.personalization-consent-overlay');
  if (modal) modal.remove();
  document.body.classList.remove('personalization-consent-open');
}

function isAuthenticated(): boolean {
  return localStorage.getItem('isLoggedIn') === 'true' || Boolean(getValidAccessToken());
}

function isConsentGateExemptPath(path: string = window.location.pathname): boolean {
  return Array.from(CONSENT_GATE_EXEMPT_PATHS).some((targetPath) => pathMatches(path, targetPath));
}

function isBetaGateExemptPath(path: string = window.location.pathname): boolean {
  return Array.from(BETA_GATE_EXEMPT_PATHS).some((targetPath) => pathMatches(path, targetPath));
}

function redirectToMarketingConsentPage(): void {
  if (pathMatches(window.location.pathname, MARKETING_CONSENT_PATH)) return;
  const redirect = encodeURIComponent(getCurrentPathWithQuery());
  window.location.href = `${MARKETING_CONSENT_PATH}?redirect=${redirect}`;
}

function redirectToRequiredProfilePage(): void {
  if (pathMatches(window.location.pathname, PROFILE_REQUIRED_PATH)) return;
  const redirect = encodeURIComponent(getCurrentPathWithQuery());
  window.location.href = `${PROFILE_REQUIRED_PATH}?redirect=${redirect}`;
}

function redirectToBetaEntryPage(): void {
  if (pathMatches(window.location.pathname, BETA_ENTRY_PATH)) return;
  window.location.replace(`${BETA_ENTRY_PATH}?beta_required=1`);
}

async function fetchConsentGateStatus(): Promise<{ profileCompleted: boolean; marketingAgreed: boolean; personalizationAgreed: boolean } | null> {
  const token = getValidAccessToken();
  if (!token) return null;

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/mypage/overview`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
      clearAuthStorage();
      removePersonalizationConsentModal();
      return null;
    }
    if (!response.ok) return null;

    const result = await response.json();
    if (!result?.success || !result?.data) return null;

    return {
      profileCompleted: result.data.profile?.profile_completed === true,
      marketingAgreed: result.data.settings?.marketing_notice === true,
      personalizationAgreed: result.data.personalization_consent?.status === 'agreed',
    };
  } catch {
    return null;
  }
}

async function fetchBetaAccessGateStatus(): Promise<boolean | null> {
  const token = getValidAccessToken();
  if (!token) return null;

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/beta-access/status`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
      clearAuthStorage();
      removePersonalizationConsentModal();
      return null;
    }
    if (!response.ok) return null;

    const result = await response.json();
    return result?.has_beta_access === true;
  } catch {
    return null;
  }
}

async function fetchPersonalizationConsentStatus(): Promise<PersonalizationConsentResponse | null> {
  const token = getValidAccessToken();
  if (!token) return null;

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/recommendations/personalization-consent/me`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
      clearAuthStorage();
      removePersonalizationConsentModal();
      return null;
    }
    if (!response.ok) return null;

    const result = (await response.json()) as PersonalizationConsentResponse;
    if (!result?.success) return null;
    return result;
  } catch {
    return null;
  }
}

async function updatePersonalizationConsentStatus(
  status: Extract<PersonalizationConsentStatus, 'agreed' | 'declined'>,
): Promise<PersonalizationConsentResponse | null> {
  const token = getValidAccessToken();
  if (!token) return null;

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/recommendations/personalization-consent`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });

    if (response.status === 401) {
      clearAuthStorage();
      removePersonalizationConsentModal();
      return null;
    }
    if (!response.ok) return null;

    const result = (await response.json()) as PersonalizationConsentResponse;
    if (!result?.success) return null;
    return result;
  } catch {
    return null;
  }
}

function renderPersonalizationConsentModal(): void {
  if (document.querySelector('.personalization-consent-overlay')) return;

  const overlay = document.createElement('div');
  overlay.className = 'personalization-consent-overlay';
  overlay.innerHTML = `
    <article class="personalization-consent-modal" role="dialog" aria-modal="true" aria-labelledby="personalizationConsentTitle">
      <h3 id="personalizationConsentTitle" class="personalization-consent-title">독서 성향 및 프로파일 활용 동의</h3>
      <p class="personalization-consent-desc">
        맞춤 추천, 도서 비교 적합도, 독서 성향 분석에는 독서 성향 데이터 활용 동의가 필요합니다.
      </p>
      <p class="personalization-consent-note">
        동의 여부를 먼저 선택해주세요. 선택 전까지 이 안내가 계속 표시됩니다.
      </p>
      <div class="personalization-consent-actions">
        <button type="button" class="personalization-consent-agree">동의</button>
        <button type="button" class="personalization-consent-decline">미동의</button>
      </div>
    </article>
  `;

  const agreeButton = overlay.querySelector('.personalization-consent-agree') as HTMLButtonElement | null;
  const declineButton = overlay.querySelector('.personalization-consent-decline') as HTMLButtonElement | null;

  const setBusy = (busy: boolean): void => {
    if (agreeButton) agreeButton.disabled = busy;
    if (declineButton) declineButton.disabled = busy;
  };

  agreeButton?.addEventListener('click', async () => {
    setBusy(true);
    const updated = await updatePersonalizationConsentStatus('agreed');
    if (!updated) {
      setBusy(false);
      alert('동의 처리 중 오류가 발생했습니다. 다시 시도해주세요.');
      return;
    }
    removePersonalizationConsentModal();
    if (window.location.pathname === '/mypage.html') return;
    if (window.location.pathname !== PERSONALIZATION_CONSENT_SETUP_PATH) {
      window.location.href = PERSONALIZATION_CONSENT_SETUP_PATH;
    }
  });

  declineButton?.addEventListener('click', async () => {
    setBusy(true);
    const updated = await updatePersonalizationConsentStatus('declined');
    if (!updated) {
      setBusy(false);
      alert('미동의 처리 중 오류가 발생했습니다. 다시 시도해주세요.');
      return;
    }
    removePersonalizationConsentModal();
  });

  document.body.appendChild(overlay);
  document.body.classList.add('personalization-consent-open');
}

async function initPersonalizationConsentGate(): Promise<void> {
  if (!isAuthenticated()) {
    removePersonalizationConsentModal();
    return;
  }

  if (isConsentGateExemptPath()) {
    removePersonalizationConsentModal();
    return;
  }

  const consentState = await fetchConsentGateStatus();
  if (!consentState) return;

  if (!consentState.profileCompleted) {
    redirectToRequiredProfilePage();
    return;
  }

  if (!consentState.marketingAgreed || !consentState.personalizationAgreed) {
    removePersonalizationConsentModal();
    redirectToMarketingConsentPage();
    return;
  }

  removePersonalizationConsentModal();
}

async function initBetaAccessGate(): Promise<void> {
  if (!isAuthenticated()) {
    return;
  }

  if (isBetaGateExemptPath()) {
    return;
  }

  const hasBetaAccess = await fetchBetaAccessGateStatus();
  if (hasBetaAccess === null || hasBetaAccess === true) {
    return;
  }

  redirectToBetaEntryPage();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getNotificationDotElement(): HTMLElement | null {
  return document.querySelector('#btn-notifications .notification-dot') as HTMLElement | null;
}

function setNotificationDotVisible(visible: boolean): void {
  const dot = getNotificationDotElement();
  if (!dot) return;
  dot.classList.toggle('is-hidden', !visible);
}

function closeNotificationPanel(): void {
  if (notificationOutsideHandler) {
    document.removeEventListener('click', notificationOutsideHandler, true);
    notificationOutsideHandler = null;
  }
  if (notificationPanelElement) {
    notificationPanelElement.remove();
    notificationPanelElement = null;
  }
}

function stopNotificationPolling(): void {
  if (notificationPollTimer !== null) {
    window.clearInterval(notificationPollTimer);
    notificationPollTimer = null;
  }
}

async function fetchUnreadNotificationCount(): Promise<number> {
  const token = getValidAccessToken();
  if (!token) return 0;

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/notifications/unread-count`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
      clearAuthStorage();
      return 0;
    }
    if (!response.ok) return 0;

    const result = await response.json();
    const count = Number(result?.data?.count || 0);
    return Number.isFinite(count) ? Math.max(0, count) : 0;
  } catch {
    return 0;
  }
}

async function refreshNotificationIndicator(): Promise<void> {
  const unreadCount = await fetchUnreadNotificationCount();
  setNotificationDotVisible(unreadCount > 0);
}

async function fetchNotifications(limit = 20): Promise<{ items: NotificationItem[]; unreadCount: number }> {
  const token = getValidAccessToken();
  if (!token) return { items: [], unreadCount: 0 };

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/notifications?limit=${limit}&offset=0`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
      clearAuthStorage();
      return { items: [], unreadCount: 0 };
    }
    if (!response.ok) return { items: [], unreadCount: 0 };

    const result = (await response.json()) as NotificationListResponse;
    if (!result?.success || !result?.data) return { items: [], unreadCount: 0 };

    return {
      items: Array.isArray(result.data.items) ? result.data.items : [],
      unreadCount: Number(result.data.unread_count || 0),
    };
  } catch {
    return { items: [], unreadCount: 0 };
  }
}

async function markNotificationAsRead(notificationId: number): Promise<void> {
  const token = getValidAccessToken();
  if (!token) return;

  try {
    await fetch(`${HEADER_API_BASE_URL}/notifications/${notificationId}/read`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // no-op
  }
}

async function markAllNotificationsAsRead(): Promise<void> {
  const token = getValidAccessToken();
  if (!token) return;

  try {
    await fetch(`${HEADER_API_BASE_URL}/notifications/read-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // no-op
  }
}

async function deleteNotification(notificationId: number): Promise<boolean> {
  const token = getValidAccessToken();
  if (!token) return false;

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/notifications/${notificationId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401) {
      clearAuthStorage();
      return false;
    }
    return response.ok;
  } catch {
    return false;
  }
}

async function deleteAllNotifications(): Promise<number> {
  const token = getValidAccessToken();
  if (!token) return 0;

  try {
    const response = await fetch(`${HEADER_API_BASE_URL}/notifications`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401) {
      clearAuthStorage();
      return 0;
    }
    if (!response.ok) return 0;
    const result = await response.json();
    const deleted = Number(result?.data?.deleted || 0);
    return Number.isFinite(deleted) ? Math.max(0, deleted) : 0;
  } catch {
    return 0;
  }
}

function formatNotificationDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function positionNotificationPanel(triggerButton: HTMLElement, panel: HTMLElement): void {
  const rect = triggerButton.getBoundingClientRect();
  const top = rect.bottom + 10;
  const right = Math.max(12, window.innerWidth - rect.right);
  panel.style.top = `${top}px`;
  panel.style.right = `${right}px`;
}

function createNotificationPanelHtml(items: NotificationItem[], unreadCount: number): string {
  if (!items.length) {
    return `
      <div class="notification-panel-header">
        <h3 class="notification-panel-title">알림</h3>
        <div class="notification-panel-actions">
          <span class="notification-panel-unread">새 알림 0</span>
        </div>
      </div>
      <p class="notification-panel-empty">새로운 알림이 없습니다.</p>
    `;
  }

  const rows = items.map((item) => `
    <li class="notification-item-row">
      <button
        type="button"
        class="notification-item"
        data-notification-id="${item.id}"
        data-target-url="${escapeHtml(item.target_url || '')}"
      >
        <p class="notification-item-title">${escapeHtml(item.title || '알림')}</p>
        <p class="notification-item-message">${escapeHtml(item.message || '')}</p>
        <p class="notification-item-date">${formatNotificationDate(item.created_at)}</p>
      </button>
      <button
        type="button"
        class="notification-item-delete"
        data-delete-notification-id="${item.id}"
        aria-label="알림 삭제"
      >
        ×
      </button>
    </li>
  `).join('');

  return `
    <div class="notification-panel-header">
      <h3 class="notification-panel-title">알림</h3>
      <div class="notification-panel-actions">
        <span class="notification-panel-unread">새 알림 ${Math.max(0, unreadCount)}</span>
        <button type="button" class="notification-clear-all-btn">전체 삭제</button>
      </div>
    </div>
    <ul class="notification-panel-list">${rows}</ul>
  `;
}

async function openNotificationPanel(triggerButton: HTMLElement): Promise<void> {
  const { items, unreadCount } = await fetchNotifications(20);

  closeNotificationPanel();

  const panel = document.createElement('section');
  panel.className = 'notification-panel';
  panel.setAttribute('aria-label', '알림 내역');
  panel.innerHTML = createNotificationPanelHtml(items, unreadCount);
  document.body.appendChild(panel);

  positionNotificationPanel(triggerButton, panel);
  notificationPanelElement = panel;

  panel.querySelectorAll('.notification-item').forEach((button) => {
    button.addEventListener('click', async (event: Event) => {
      const target = event.currentTarget as HTMLElement;
      const notificationId = Number(target.dataset.notificationId || 0);
      const targetUrl = (target.dataset.targetUrl || '').trim();

      if (notificationId > 0) {
        await markNotificationAsRead(notificationId);
      }

      closeNotificationPanel();
      setNotificationDotVisible(false);

      if (targetUrl) {
        window.location.href = targetUrl;
      }
    });
  });

  panel.querySelectorAll('.notification-item-delete').forEach((button) => {
    button.addEventListener('click', async (event: Event) => {
      event.preventDefault();
      event.stopPropagation();

      const target = event.currentTarget as HTMLElement;
      const notificationId = Number(target.dataset.deleteNotificationId || 0);
      if (notificationId <= 0) return;

      const deleted = await deleteNotification(notificationId);
      if (!deleted) {
        alert('알림 삭제에 실패했습니다.');
        return;
      }

      await openNotificationPanel(triggerButton);
      await refreshNotificationIndicator();
    });
  });

  const clearAllButton = panel.querySelector('.notification-clear-all-btn') as HTMLButtonElement | null;
  clearAllButton?.addEventListener('click', async (event: Event) => {
    event.preventDefault();
    event.stopPropagation();

    const deleted = await deleteAllNotifications();
    if (deleted <= 0) {
      alert('삭제할 알림이 없습니다.');
      return;
    }

    await openNotificationPanel(triggerButton);
    await refreshNotificationIndicator();
  });

  if (unreadCount > 0) {
    await markAllNotificationsAsRead();
    setNotificationDotVisible(false);
  }

  notificationOutsideHandler = (event: MouseEvent) => {
    const target = event.target as Node;
    if (!panel.contains(target) && !triggerButton.contains(target)) {
      closeNotificationPanel();
    }
  };
  setTimeout(() => {
    if (notificationOutsideHandler) {
      document.addEventListener('click', notificationOutsideHandler, true);
    }
  }, 0);
}

function startNotificationPolling(): void {
  stopNotificationPolling();

  void refreshNotificationIndicator();
  notificationPollTimer = window.setInterval(() => {
    void refreshNotificationIndicator();
  }, NOTIFICATION_POLL_INTERVAL_MS);
}

function renderLoggedInHeader(headerRight: Element, userInfo: UserInfo): void {
  const actionAreaHTML = `
    <div id="user-action-area">
      <button id="btn-notifications" class="action-icon-btn">
        <i class="fa-regular fa-bell"></i>
        <span class="notification-dot is-hidden" aria-hidden="true"></span>
      </button>
      <button id="btn-wishlist" class="action-icon-btn">
        <i class="fa-solid fa-heart"></i>
      </button>
      <div id="user-profile-area">
        <div class="user-info-text">
          ${userInfo.isPremium ? '<span class="premium-label">Premium Member</span>' : ''}
          <span class="user-name">${userInfo.username}</span>
        </div>
        <div class="profile-image-wrapper">
          <img src="${userInfo.profileImage || HEADER_DEFAULT_PROFILE_IMAGE}" alt="User profile image">
        </div>
        <button class="profile-dropdown-btn" id="profile-dropdown-toggle">
          <i class="fa-solid fa-chevron-down"></i>
        </button>
      </div>
    </div>
  `;

  headerRight.insertAdjacentHTML('beforeend', actionAreaHTML);
  attachLoggedInEvents(userInfo);
}

function renderLoggedOutHeader(headerRight: Element): void {
  const actionAreaHTML = `
    <div id="user-action-area">
      <button id="btn-wishlist" class="action-icon-btn">
        <i class="fa-regular fa-heart"></i>
      </button>
      <button id="btn-user" class="action-icon-btn">
        <i class="fa-regular fa-user"></i>
      </button>
    </div>
  `;

  headerRight.insertAdjacentHTML('beforeend', actionAreaHTML);
  attachLoggedOutEvents();
}

const updateHeader = async (): Promise<void> => {
  const accessToken = localStorage.getItem('access_token');
  const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true' || Boolean(accessToken);
  const headerRight = document.querySelector('.header-right');
  if (!headerRight) return;

  closeNotificationPanel();
  stopNotificationPolling();

  const existingActionArea = headerRight.querySelector('#user-action-area');
  if (existingActionArea) existingActionArea.remove();

  if (!isLoggedIn) {
    removePersonalizationConsentModal();
    renderLoggedOutHeader(headerRight);
    return;
  }

  // 토큰이 있는데 플래그가 누락된 케이스 보정
  if (accessToken && localStorage.getItem('isLoggedIn') !== 'true') {
    localStorage.setItem('isLoggedIn', 'true');
  }

  const serverInfo = await hydrateUserInfoFromServer();
  const storedInfo = getStoredUserInfo();
  const userInfo = serverInfo || storedInfo;
  const activeAccessToken = getValidAccessToken() || localStorage.getItem('access_token');

  if (userInfo) {
    renderLoggedInHeader(headerRight, userInfo);
    return;
  }

  if (activeAccessToken) {
    renderLoggedInHeader(headerRight, getFallbackHeaderUserInfo());
    return;
  }

  clearAuthStorage();
  renderLoggedOutHeader(headerRight);
};

const attachLoggedInEvents = (userInfo: UserInfo): void => {
  const notificationsBtn = document.getElementById('btn-notifications');
  const wishlistBtn = document.getElementById('btn-wishlist');
  const profileToggle = document.getElementById('profile-dropdown-toggle');
  const profileArea = document.getElementById('user-profile-area');
  const profileImageWrapper = profileArea?.querySelector('.profile-image-wrapper') as HTMLElement | null;

  if (notificationsBtn) {
    notificationsBtn.addEventListener('click', async (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const button = event.currentTarget as HTMLElement;
      if (notificationPanelElement) {
        closeNotificationPanel();
        return;
      }

      await openNotificationPanel(button);
    });
  }

  startNotificationPolling();

  if (wishlistBtn) {
    wishlistBtn.addEventListener('click', () => {
      location.href = '/wishlist.html';
    });
  }

  if (profileToggle && profileArea) {
    profileToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleProfileDropdown(profileArea, Boolean(userInfo.isAdmin));
    });
  }

  if (profileImageWrapper && profileArea) {
    profileImageWrapper.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleProfileDropdown(profileArea, Boolean(userInfo.isAdmin));
    });
  }
};

const attachLoggedOutEvents = (): void => {
  const wishlistBtn = document.getElementById('btn-wishlist');
  const userBtn = document.getElementById('btn-user');

  if (wishlistBtn) {
    wishlistBtn.addEventListener('click', () => {
      alert('로그인이 필요한 서비스입니다.');
      location.href = getLoginRedirectUrl();
    });
  }

  if (userBtn) {
    userBtn.addEventListener('click', () => {
      location.href = getLoginRedirectUrl();
    });
  }
};

const toggleProfileDropdown = (profileArea: HTMLElement, isAdmin: boolean): void => {
  const existing = profileArea.querySelector('.profile-dropdown-menu');
  if (existing) {
    existing.classList.toggle('show');
    return;
  }

  const dropdownMenu = document.createElement('div');
  dropdownMenu.className = 'profile-dropdown-menu show';
  dropdownMenu.innerHTML = `
    <a href="/mypage.html" class="dropdown-link">
      <i class="fa-regular fa-user"></i> 마이페이지
    </a>
    <a href="/wishlist.html" class="dropdown-link">
      <i class="fa-regular fa-heart"></i> 위시리스트
    </a>
    <a href="/follow-list.html" class="dropdown-link">
      <i class="fa-solid fa-user-group"></i> 팔로우 관리
    </a>
    <a href="/beta-hub.html" class="dropdown-link">
      <i class="fa-solid fa-flask"></i> 베타 허브
    </a>
    ${isAdmin ? `
    <a href="/erp.html" class="dropdown-link">
      <i class="fa-solid fa-user-shield"></i> 관리자 페이지
    </a>` : ''}
    <div class="dropdown-divider"></div>
    <button class="dropdown-link" id="btn-logout">
      <i class="fa-solid fa-right-from-bracket"></i> 로그아웃
    </button>
  `;

  profileArea.appendChild(dropdownMenu);
  const logoutBtn = document.getElementById('btn-logout');
  logoutBtn?.addEventListener('click', handleLogout);

  setTimeout(() => {
    document.addEventListener(
      'click',
      (e: MouseEvent) => {
        const target = e.target as HTMLElement;
        if (!profileArea.contains(target)) {
          dropdownMenu.classList.remove('show');
          setTimeout(() => dropdownMenu.remove(), 200);
        }
      },
      { once: true },
    );
  }, 0);
};

const handleLogout = (): void => {
  if (!confirm('로그아웃 하시겠습니까?')) return;

  closeNotificationPanel();
  stopNotificationPolling();
  const csrfToken = getCsrfToken();
  const headers: Record<string, string> = {};
  if (csrfToken) {
    headers[CSRF_HEADER_NAME] = csrfToken;
  }

  void fetch(`${HEADER_API_BASE_URL}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    headers,
  }).finally(() => {
    clearAuthStorage();
    alert('로그아웃 되었습니다.');
    window.location.replace(getCurrentPathWithQuery());
  });
};

const handleHeaderSearch = (): void => {
  const searchInput = document.getElementById('searchInput') as HTMLInputElement | null;
  if (!searchInput || !searchInput.value.trim()) return;
  location.href = `/search.html?q=${encodeURIComponent(searchInput.value.trim())}`;
};

const attachTopNavDiscussLink = (): void => {
  const discussLink = document.querySelector('#top-nav a[href="/discuss.html"]') as HTMLAnchorElement | null;
  if (!discussLink) return;

  discussLink.addEventListener('click', (e: MouseEvent) => {
    e.preventDefault();
    window.location.assign('/discuss.html?v=20260228');
  });
};

document.addEventListener('DOMContentLoaded', async () => {
    cacheCurrentPageForPostLogin();
    await bootstrapSession();
    await updateHeader();
    await initBetaAccessGate();
    await initPersonalizationConsentGate();
    attachTopNavDiscussLink();

  const searchBtn = document.getElementById('searchBtn');
  searchBtn?.addEventListener('click', handleHeaderSearch);

  const searchInput = document.getElementById('searchInput');
  searchInput?.addEventListener('keypress', (e: KeyboardEvent) => {
    if (e.key === 'Enter') handleHeaderSearch();
  });
});

console.log('HEADER TS END');
