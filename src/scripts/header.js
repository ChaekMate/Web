console.log('HEADER TS START');
const HEADER_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const HEADER_DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';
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
function getValidAccessToken() {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw)
        return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    if (!token)
        return null;
    const payload = decodeJwtPayload(token);
    const exp = typeof (payload === null || payload === void 0 ? void 0 : payload.exp) === 'number' ? payload.exp : null;
    if (exp && Date.now() >= exp * 1000) {
        clearAuthStorage();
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
        window.location.assign('/discuss.html?v=20260218');
    });
};
document.addEventListener('DOMContentLoaded', async () => {
    cacheCurrentPageForPostLogin();
    await updateHeader();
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
