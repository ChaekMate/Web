console.log('HEADER TS START');
const HEADER_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const HEADER_DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';
const SESSION_LAST_ACTIVITY_KEY = 'session_last_activity_at';
const SESSION_LAST_CLOSED_AT_KEY = 'session_last_closed_at';
const ACCESS_REFRESH_BEFORE_MS = 5 * 60 * 1000;
const ACTIVE_WINDOW_MS = 2 * 60 * 1000;
const CLOSED_AUTO_LOGOUT_MS = 10 * 60 * 1000;
const SESSION_MONITOR_INTERVAL_MS = 60 * 1000;
const ACTIVITY_WRITE_THROTTLE_MS = 15 * 1000;
const PERSONALIZATION_CONSENT_SETUP_PATH = '/taste-profile-setup.html';
let sessionMonitorTimer = null;
let lastActivityWriteAt = 0;
let refreshInFlight = null;
function getCurrentPathWithQuery() {
    return `${window.location.pathname}${window.location.search}`;
}
function getLoginRedirectUrl() {
    return `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
}
function cacheCurrentPageForPostLogin() {
    const path = window.location.pathname;
    if (path === '/login.html' || path === '/auth-callback.html')
        return;
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, getCurrentPathWithQuery());
}
function clearAuthStorage() {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('userInfo');
    localStorage.removeItem('access_token');
    localStorage.removeItem('token');
    localStorage.removeItem('refresh_token');
}
function clearAccessTokenOnly() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('token');
}
function normalizeToken(rawToken) {
    if (!rawToken)
        return null;
    const normalized = rawToken.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return normalized || null;
}
function getRefreshToken() {
    return normalizeToken(localStorage.getItem('refresh_token'));
}
function decodeJwtPayload(token) {
    try {
        const parts = token.split('.');
        if (parts.length < 2)
            return null;
        const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const payloadJson = decodeURIComponent(atob(payloadBase64)
            .split('')
            .map((char) => `%${(`00${char.charCodeAt(0).toString(16)}`).slice(-2)}`)
            .join(''));
        return JSON.parse(payloadJson);
    }
    catch (_a) {
        return null;
    }
}
function getTokenExpiryMs(token) {
    var _a;
    const payload = decodeJwtPayload(token);
    const exp = typeof ((_a = payload) === null || _a === void 0 ? void 0 : _a.exp) === 'number' ? payload.exp : null;
    if (!exp)
        return null;
    return exp * 1000;
}
function isTokenExpired(token) {
    const expMs = getTokenExpiryMs(token);
    if (!expMs)
        return false;
    return Date.now() >= expMs;
}
function isAccessTokenExpiringSoon(token, thresholdMs = ACCESS_REFRESH_BEFORE_MS) {
    const expMs = getTokenExpiryMs(token);
    if (!expMs)
        return false;
    return Date.now() >= expMs - thresholdMs;
}
function touchActivity(force = false) {
    const now = Date.now();
    if (!force && now - lastActivityWriteAt < ACTIVITY_WRITE_THROTTLE_MS)
        return;
    lastActivityWriteAt = now;
    localStorage.setItem(SESSION_LAST_ACTIVITY_KEY, String(now));
    localStorage.removeItem(SESSION_LAST_CLOSED_AT_KEY);
}
function getLastActivityAt() {
    const raw = localStorage.getItem(SESSION_LAST_ACTIVITY_KEY);
    if (!raw)
        return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
}
function isRecentlyActive() {
    const lastActivityAt = getLastActivityAt();
    if (!lastActivityAt)
        return true;
    return Date.now() - lastActivityAt <= ACTIVE_WINDOW_MS;
}
function persistAuthTokens(accessToken, refreshToken) {
    localStorage.setItem('access_token', accessToken);
    localStorage.setItem('token', accessToken);
    if (refreshToken) {
        localStorage.setItem('refresh_token', refreshToken);
    }
    localStorage.setItem('isLoggedIn', 'true');
}
async function refreshSessionTokens(reason) {
    if (refreshInFlight)
        return refreshInFlight;
    const refreshToken = getRefreshToken();
    if (!refreshToken)
        return false;
    if (isTokenExpired(refreshToken)) {
        clearAuthStorage();
        return false;
    }
    refreshInFlight = (async () => {
        try {
            const response = await fetch(`${HEADER_API_BASE_URL}/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token: refreshToken }),
            });
            if (!response.ok) {
                if (response.status === 401 || response.status === 403) {
                    clearAuthStorage();
                }
                return false;
            }
            const result = await response.json();
            if (!(result === null || result === void 0 ? void 0 : result.success) || !(result === null || result === void 0 ? void 0 : result.access_token))
                return false;
            persistAuthTokens(result.access_token, result.refresh_token || refreshToken);
            touchActivity(true);
            console.log(`[session] token refreshed (${reason})`);
            return true;
        }
        catch (_a) {
            return false;
        }
        finally {
            refreshInFlight = null;
        }
    })();
    return refreshInFlight;
}
async function maybeRefreshSession(reason, force = false) {
    const accessToken = normalizeToken(localStorage.getItem('access_token') || localStorage.getItem('token'));
    const refreshToken = getRefreshToken();
    if (!refreshToken)
        return;
    if (isTokenExpired(refreshToken)) {
        clearAuthStorage();
        return;
    }
    const needsRefresh = !accessToken || isAccessTokenExpiringSoon(accessToken);
    if (!needsRefresh)
        return;
    if (!force && !isRecentlyActive())
        return;
    await refreshSessionTokens(reason);
}
function applyClosedPageAutoLogoutPolicy() {
    const refreshToken = getRefreshToken();
    if (!refreshToken)
        return;
    const closedAtRaw = localStorage.getItem(SESSION_LAST_CLOSED_AT_KEY);
    if (!closedAtRaw)
        return;
    const closedAt = Number(closedAtRaw);
    localStorage.removeItem(SESSION_LAST_CLOSED_AT_KEY);
    if (!Number.isFinite(closedAt))
        return;
    const idleAfterCloseMs = Date.now() - closedAt;
    if (idleAfterCloseMs > CLOSED_AUTO_LOGOUT_MS) {
        clearAuthStorage();
    }
}
function setupActivityListeners() {
    const onActivity = () => touchActivity(false);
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
function setupCloseTimestampTracking() {
    const markClosed = () => {
        localStorage.setItem(SESSION_LAST_CLOSED_AT_KEY, String(Date.now()));
    };
    window.addEventListener('beforeunload', markClosed);
    window.addEventListener('pagehide', markClosed);
}
function startSessionMonitor() {
    if (sessionMonitorTimer !== null) {
        window.clearInterval(sessionMonitorTimer);
    }
    sessionMonitorTimer = window.setInterval(() => {
        void maybeRefreshSession('interval');
    }, SESSION_MONITOR_INTERVAL_MS);
}
async function bootstrapSession() {
    applyClosedPageAutoLogoutPolicy();
    touchActivity(true);
    await maybeRefreshSession('bootstrap', true);
    setupActivityListeners();
    setupCloseTimestampTracking();
    startSessionMonitor();
}
function getValidAccessToken() {
    const token = normalizeToken(localStorage.getItem('access_token') || localStorage.getItem('token'));
    if (!token)
        return null;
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
function getStoredUserInfo() {
    const userInfoStr = localStorage.getItem('userInfo');
    if (!userInfoStr)
        return null;
    try {
        const parsed = JSON.parse(userInfoStr);
        return {
            username: parsed.username || '사용자',
            profileImage: parsed.profileImage || HEADER_DEFAULT_PROFILE_IMAGE,
            isPremium: Boolean(parsed.isPremium),
            isAdmin: Boolean(parsed.isAdmin),
        };
    }
    catch (_a) {
        return null;
    }
}
async function hydrateUserInfoFromServer() {
    var _a;
    const token = getValidAccessToken();
    if (!token)
        return null;
    try {
        const response = await fetch(`${HEADER_API_BASE_URL}/mypage/overview`, {
            cache: 'no-store',
            headers: { Authorization: `Bearer ${token}` },
        });
        if (response.status === 401) {
            clearAuthStorage();
            return null;
        }
        if (!response.ok)
            return null;
        const result = await response.json();
        if (!(result === null || result === void 0 ? void 0 : result.success) || !((_a = result === null || result === void 0 ? void 0 : result.data) === null || _a === void 0 ? void 0 : _a.profile))
            return null;
        let isAdmin = false;
        try {
            const meResponse = await fetch(`${HEADER_API_BASE_URL}/auth/me`, {
                cache: 'no-store',
                headers: { Authorization: `Bearer ${token}` },
            });
            if (meResponse.ok) {
                const meData = await meResponse.json();
                isAdmin = Boolean(meData === null || meData === void 0 ? void 0 : meData.is_admin);
            }
        }
        catch (_b) {
            isAdmin = false;
        }
        const serverUserInfo = {
            username: result.data.profile.name || '사용자',
            profileImage: result.data.profile.profile_image || HEADER_DEFAULT_PROFILE_IMAGE,
            isPremium: false,
            isAdmin,
        };
        localStorage.setItem('userInfo', JSON.stringify(serverUserInfo));
        localStorage.setItem('isLoggedIn', 'true');
        return serverUserInfo;
    }
    catch (_c) {
        return null;
    }
}
function removePersonalizationConsentModal() {
    const modal = document.querySelector('.personalization-consent-overlay');
    if (modal)
        modal.remove();
    document.body.classList.remove('personalization-consent-open');
}
function isAuthenticated() {
    return localStorage.getItem('isLoggedIn') === 'true' || Boolean(getValidAccessToken());
}
async function fetchPersonalizationConsentStatus() {
    const token = getValidAccessToken();
    if (!token)
        return null;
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
        if (!response.ok)
            return null;
        const result = await response.json();
        if (!(result === null || result === void 0 ? void 0 : result.success))
            return null;
        return result;
    }
    catch (_a) {
        return null;
    }
}
async function updatePersonalizationConsentStatus(status) {
    const token = getValidAccessToken();
    if (!token)
        return null;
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
        if (!response.ok)
            return null;
        const result = await response.json();
        if (!(result === null || result === void 0 ? void 0 : result.success))
            return null;
        return result;
    }
    catch (_b) {
        return null;
    }
}
function renderPersonalizationConsentModal() {
    if (document.querySelector('.personalization-consent-overlay'))
        return;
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
    const agreeButton = overlay.querySelector('.personalization-consent-agree');
    const declineButton = overlay.querySelector('.personalization-consent-decline');
    const setBusy = (busy) => {
        if (agreeButton)
            agreeButton.disabled = busy;
        if (declineButton)
            declineButton.disabled = busy;
    };
    agreeButton === null || agreeButton === void 0 ? void 0 : agreeButton.addEventListener('click', async () => {
        setBusy(true);
        const updated = await updatePersonalizationConsentStatus('agreed');
        if (!updated) {
            setBusy(false);
            alert('동의 처리 중 오류가 발생했습니다. 다시 시도해주세요.');
            return;
        }
        removePersonalizationConsentModal();
        if (window.location.pathname === '/mypage.html')
            return;
        if (window.location.pathname !== PERSONALIZATION_CONSENT_SETUP_PATH) {
            window.location.href = PERSONALIZATION_CONSENT_SETUP_PATH;
        }
    });
    declineButton === null || declineButton === void 0 ? void 0 : declineButton.addEventListener('click', async () => {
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
async function initPersonalizationConsentGate() {
    if (!isAuthenticated()) {
        removePersonalizationConsentModal();
        return;
    }
    const consent = await fetchPersonalizationConsentStatus();
    if (!consent)
        return;
    if (consent.status === 'pending') {
        renderPersonalizationConsentModal();
        return;
    }
    removePersonalizationConsentModal();
}
function renderLoggedInHeader(headerRight, userInfo) {
    const actionAreaHTML = `
    <div id="user-action-area">
      <button id="btn-notifications" class="action-icon-btn">
        <i class="fa-regular fa-bell"></i>
        <span class="notification-dot"></span>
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
function renderLoggedOutHeader(headerRight) {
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
const updateHeader = async () => {
    const accessToken = localStorage.getItem('access_token');
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true' || Boolean(accessToken);
    const headerRight = document.querySelector('.header-right');
    if (!headerRight)
        return;
    const existingActionArea = headerRight.querySelector('#user-action-area');
    if (existingActionArea)
        existingActionArea.remove();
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
    if (userInfo) {
        renderLoggedInHeader(headerRight, userInfo);
        return;
    }
    clearAuthStorage();
    renderLoggedOutHeader(headerRight);
};
const attachLoggedInEvents = (userInfo) => {
    const notificationsBtn = document.getElementById('btn-notifications');
    const wishlistBtn = document.getElementById('btn-wishlist');
    const profileToggle = document.getElementById('profile-dropdown-toggle');
    const profileArea = document.getElementById('user-profile-area');
    const profileImageWrapper = profileArea === null || profileArea === void 0 ? void 0 : profileArea.querySelector('.profile-image-wrapper');
    if (notificationsBtn) {
        notificationsBtn.addEventListener('click', () => {
            alert('알림 기능은 준비중입니다.');
        });
    }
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
const attachLoggedOutEvents = () => {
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
const toggleProfileDropdown = (profileArea, isAdmin) => {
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
    ${isAdmin ? `
    <a href="/manager.html" class="dropdown-link">
      <i class="fa-solid fa-user-shield"></i> 관리자 페이지
    </a>` : ''}
    <div class="dropdown-divider"></div>
    <button class="dropdown-link" id="btn-logout">
      <i class="fa-solid fa-right-from-bracket"></i> 로그아웃
    </button>
  `;
    profileArea.appendChild(dropdownMenu);
    const logoutBtn = document.getElementById('btn-logout');
    logoutBtn === null || logoutBtn === void 0 ? void 0 : logoutBtn.addEventListener('click', handleLogout);
    setTimeout(() => {
        document.addEventListener('click', (e) => {
            const target = e.target;
            if (!profileArea.contains(target)) {
                dropdownMenu.classList.remove('show');
                setTimeout(() => dropdownMenu.remove(), 200);
            }
        }, { once: true });
    }, 0);
};
const handleLogout = () => {
    if (!confirm('로그아웃 하시겠습니까?'))
        return;
    clearAuthStorage();
    alert('로그아웃 되었습니다.');
    window.location.replace(getCurrentPathWithQuery());
};
const handleHeaderSearch = () => {
    const searchInput = document.getElementById('searchInput');
    if (!searchInput || !searchInput.value.trim())
        return;
    location.href = `/search.html?q=${encodeURIComponent(searchInput.value.trim())}`;
};
const attachTopNavDiscussLink = () => {
    const discussLink = document.querySelector('#top-nav a[href="/discuss.html"]');
    if (!discussLink)
        return;
    discussLink.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.assign('/discuss.html?v=20260228');
    });
};
document.addEventListener('DOMContentLoaded', async () => {
    cacheCurrentPageForPostLogin();
    await bootstrapSession();
    await updateHeader();
    await initPersonalizationConsentGate();
    attachTopNavDiscussLink();
    const searchBtn = document.getElementById('searchBtn');
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleHeaderSearch);
    const searchInput = document.getElementById('searchInput');
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter')
            handleHeaderSearch();
    });
});
console.log('HEADER TS END');
export {};
