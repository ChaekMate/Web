import { API_BASE_URL } from './runtime-config.js';

const DEFAULT_AVATAR = '/src/images/default-profile.svg';
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';
let currentListType = 'following';
let followingUsers = [];
let followerUsers = [];
let followingTotal = 0;
let followerTotal = 0;
let targetUserId = null;
let targetUserName = '';
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function getToken() {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw)
        return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return token || null;
}
function authHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token)
        headers.Authorization = `Bearer ${token}`;
    return headers;
}
function getCurrentPathWithQuery() {
    return `${window.location.pathname}${window.location.search}`;
}
function savePostLoginRedirect() {
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, getCurrentPathWithQuery());
}
function resolveTargetContext() {
    const params = new URLSearchParams(window.location.search);
    const parsedTargetUserId = Number.parseInt(params.get('targetUserId') || '', 10);
    if (Number.isFinite(parsedTargetUserId) && parsedTargetUserId > 0) {
        targetUserId = parsedTargetUserId;
    }
    else {
        targetUserId = null;
    }
    targetUserName = (params.get('targetName') || '').trim();
}
function isTargetMode() {
    return Number.isFinite(targetUserId) && Number(targetUserId) > 0;
}
function renderPageContext() {
    const eyebrowEl = document.getElementById('followListEyebrow');
    const titleEl = document.getElementById('followListTitle');
    const descEl = document.getElementById('followListDesc');
    if (!eyebrowEl || !titleEl || !descEl)
        return;
    if (isTargetMode()) {
        const displayName = targetUserName || `@user_${targetUserId}`;
        eyebrowEl.textContent = 'Target Follow List';
        titleEl.textContent = `${displayName}님의 팔로워 · 팔로잉`;
        descEl.textContent = '팔로워 또는 팔로잉 계정을 선택하면 상세 프로필로 이동합니다.';
        return;
    }
    eyebrowEl.textContent = 'Follow Management';
    titleEl.textContent = '팔로워 · 팔로잉 계정 리스트';
    descEl.textContent = '계정을 선택하면 팔로우 상세 정보 페이지로 이동합니다.';
}
function normalizeUserHandle(name) {
    const clean = (name || '').trim();
    if (!clean)
        return '@reader';
    return clean.startsWith('@') ? clean : `@${clean.replace(/\s+/g, '_')}`;
}
function formatDate(iso) {
    const time = new Date(iso).getTime();
    if (!Number.isFinite(time))
        return '-';
    const date = new Date(time);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}.${mm}.${dd}`;
}
function setLoginGate(visible) {
    const gateEl = document.getElementById('loginGate');
    if (!gateEl)
        return;
    gateEl.classList.toggle('hidden', !visible);
}
function renderSummary() {
    const followingCountEl = document.getElementById('followingCount');
    const followerCountEl = document.getElementById('followerCount');
    if (followingCountEl)
        followingCountEl.textContent = followingTotal.toLocaleString();
    if (followerCountEl)
        followerCountEl.textContent = followerTotal.toLocaleString();
}
function getActiveUsers() {
    return currentListType === 'followers' ? followerUsers : followingUsers;
}
function readKeyword() {
    const inputEl = document.getElementById('accountSearchInput');
    return (inputEl?.value || '').trim().toLowerCase();
}
function filterUsers(users) {
    const keyword = readKeyword();
    if (!keyword)
        return users;
    return users.filter((item) => item.name.toLowerCase().includes(keyword));
}
function renderTabs() {
    document.querySelectorAll('.list-tab').forEach((tab) => {
        const type = (tab.dataset.type || '');
        tab.classList.toggle('active', type === currentListType);
    });
}
function openFollowInfo(user) {
    const params = new URLSearchParams({
        userId: String(user.userId),
        name: user.name,
        avatar: user.avatar || DEFAULT_AVATAR
    });
    window.location.href = `/follow-info.html?${params.toString()}`;
}
function mapFollowApiItem(item) {
    const userId = Number(item.user_id || 0);
    return {
        userId,
        name: (item.name || '').trim() || `@user_${userId}`,
        avatar: (item.avatar || '').trim() || DEFAULT_AVATAR,
        followedAt: item.followed_at || new Date().toISOString(),
        followerCount: Number(item.follower_count || 0),
    };
}
async function fetchUserFollowUsers(userId, type) {
    if (!userId)
        return { items: [], total: 0 };
    try {
        const params = new URLSearchParams({
            limit: '200',
            offset: '0',
        });
        const endpointType = type === 'following' ? 'following' : 'followers';
        const response = await fetch(`${API_BASE_URL}/sentences/users/${userId}/${endpointType}?${params.toString()}`);
        if (!response.ok)
            return { items: [], total: 0 };
        const result = await response.json();
        if (!result.success || !Array.isArray(result.data.items))
            return { items: [], total: 0 };
        return {
            items: result.data.items.map(mapFollowApiItem),
            total: Number(result.data.total || 0),
        };
    }
    catch (error) {
        console.error('팔로우 목록 조회 실패:', error);
        return { items: [], total: 0 };
    }
}
function renderAccountList() {
    const listEl = document.getElementById('accountList');
    if (!listEl)
        return;
    const users = filterUsers(getActiveUsers());
    if (!users.length) {
        const emptyMessage = currentListType === 'followers'
            ? '표시할 팔로워 계정이 없습니다.'
            : '팔로잉한 계정이 없습니다.';
        listEl.innerHTML = `<p class="empty">${emptyMessage}</p>`;
        return;
    }
    listEl.innerHTML = users.map((item) => `
        <button type="button"
            class="account-item-btn"
            data-user-id="${item.userId}"
            data-user-name="${encodeURIComponent(item.name)}"
            data-user-avatar="${encodeURIComponent(item.avatar || DEFAULT_AVATAR)}"
        >
            <img class="account-avatar" src="${escapeHtml(item.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(item.name)}">
            <div class="account-main">
                <strong>${escapeHtml(item.name)}</strong>
                <span>${escapeHtml(normalizeUserHandle(item.name))}</span>
            </div>
            <div class="account-meta">
                <span class="chip">팔로워 ${Number(item.followerCount || 0).toLocaleString()}명</span>
                <span class="date">${formatDate(item.followedAt)}</span>
            </div>
        </button>
    `).join('');
    listEl.querySelectorAll('.account-item-btn').forEach((button) => {
        button.addEventListener('click', () => {
            const userId = Number.parseInt(button.dataset.userId || '', 10);
            if (!Number.isFinite(userId) || userId <= 0)
                return;
            openFollowInfo({
                userId,
                name: decodeURIComponent(button.dataset.userName || `@user_${userId}`),
                avatar: decodeURIComponent(button.dataset.userAvatar || DEFAULT_AVATAR),
                followedAt: new Date().toISOString()
            });
        });
    });
}
async function fetchCurrentUserId() {
    const token = getToken();
    if (!token)
        return null;
    try {
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok)
            return null;
        const result = await response.json();
        const id = Number(result?.id);
        if (!Number.isFinite(id) || id <= 0)
            return null;
        return id;
    }
    catch {
        return null;
    }
}
function initHeaderSearch() {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput?.value.trim();
        if (!keyword)
            return;
        window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
    };
    searchBtn?.addEventListener('click', handleSearch);
    searchInput?.addEventListener('keypress', (event) => {
        if (event.key === 'Enter')
            handleSearch();
    });
}
function bindUiEvents() {
    document.querySelectorAll('.list-tab').forEach((button) => {
        button.addEventListener('click', () => {
            const nextType = button.dataset.type;
            if (!nextType || nextType === currentListType)
                return;
            currentListType = nextType;
            renderTabs();
            renderAccountList();
        });
    });
    const accountSearchInput = document.getElementById('accountSearchInput');
    accountSearchInput?.addEventListener('input', renderAccountList);
    const refreshBtn = document.getElementById('refreshListBtn');
    refreshBtn?.addEventListener('click', async () => {
        await loadAndRender();
    });
    const goLoginBtn = document.getElementById('goLoginBtn');
    goLoginBtn?.addEventListener('click', () => {
        savePostLoginRedirect();
        window.location.href = `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
    });
    window.addEventListener('storage', (event) => {
        if (!isTargetMode() && !event.key) {
            loadAndRender();
        }
    });
}
async function loadAndRender() {
    if (isTargetMode()) {
        const [followingResult, followerResult] = await Promise.all([
            fetchUserFollowUsers(targetUserId || 0, 'following'),
            fetchUserFollowUsers(targetUserId || 0, 'followers'),
        ]);
        followingUsers = followingResult.items;
        followerUsers = followerResult.items;
        followingTotal = followingResult.total;
        followerTotal = followerResult.total;
        renderSummary();
        renderTabs();
        renderAccountList();
        return;
    }
    const currentUserId = await fetchCurrentUserId();
    if (!currentUserId) {
        followingUsers = [];
        followerUsers = [];
        followingTotal = 0;
        followerTotal = 0;
        renderSummary();
        renderTabs();
        renderAccountList();
        return;
    }
    const [followingResult, followerResult] = await Promise.all([
        fetchUserFollowUsers(currentUserId, 'following'),
        fetchUserFollowUsers(currentUserId, 'followers'),
    ]);
    followingUsers = followingResult.items.filter((user) => user.userId !== currentUserId);
    followerUsers = followerResult.items.filter((user) => user.userId !== currentUserId);
    followingTotal = followingResult.total;
    followerTotal = followerResult.total;
    renderSummary();
    renderTabs();
    renderAccountList();
}
function resolveInitialTab() {
    const tab = new URLSearchParams(window.location.search).get('tab');
    return tab === 'followers' ? 'followers' : 'following';
}
async function initFollowList() {
    initHeaderSearch();
    resolveTargetContext();
    renderPageContext();
    currentListType = resolveInitialTab();
    const loggedIn = Boolean(getToken());
    setLoginGate(!loggedIn && !isTargetMode());
    bindUiEvents();
    if (isTargetMode()) {
        await loadAndRender();
        return;
    }
    if (!loggedIn) {
        followingUsers = [];
        followerUsers = [];
        renderSummary();
        renderTabs();
        const listEl = document.getElementById('accountList');
        if (listEl)
            listEl.innerHTML = '<p class="empty">로그인 후 팔로우 리스트를 확인할 수 있습니다.</p>';
        return;
    }
    await loadAndRender();
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFollowList);
}
else {
    initFollowList();
}
export {};
