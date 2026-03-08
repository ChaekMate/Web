export {};

const API_BASE_URL = 'http://localhost:8000/api/v1';
const DEFAULT_AVATAR = '/src/images/default-profile.svg';
const FOLLOWING_STORAGE_KEY = 'chaekmate_followed_users';
const FOLLOWER_STORAGE_KEYS = ['chaekmate_follower_users', 'chaekmate_followers_users'];
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';

type FollowListType = 'following' | 'followers';

interface FollowUser {
    userId: number;
    name: string;
    avatar: string;
    followedAt: string;
    followerCount?: number;
}

interface FollowStatusResponse {
    success: boolean;
    data: {
        following: boolean;
        followers_count: number;
        following_count: number;
        self: boolean;
    };
}

interface FollowUserApiItem {
    user_id: number;
    name: string;
    avatar: string;
    followed_at: string | null;
    follower_count: number;
}

interface FollowUsersResponse {
    success: boolean;
    data: {
        items: FollowUserApiItem[];
        total: number;
    };
}

interface AuthMeResponse {
    id?: number;
}

let currentListType: FollowListType = 'following';
let followingUsers: FollowUser[] = [];
let followerUsers: FollowUser[] = [];
let targetUserId: number | null = null;
let targetUserName = '';

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getToken(): string | null {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw) return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return token || null;
}

function authHeaders(): HeadersInit {
    const headers: HeadersInit = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
}

function getCurrentPathWithQuery(): string {
    return `${window.location.pathname}${window.location.search}`;
}

function savePostLoginRedirect(): void {
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, getCurrentPathWithQuery());
}

function resolveTargetContext(): void {
    const params = new URLSearchParams(window.location.search);
    const parsedTargetUserId = Number.parseInt(params.get('targetUserId') || '', 10);
    if (Number.isFinite(parsedTargetUserId) && parsedTargetUserId > 0) {
        targetUserId = parsedTargetUserId;
    } else {
        targetUserId = null;
    }

    targetUserName = (params.get('targetName') || '').trim();
}

function isTargetMode(): boolean {
    return Number.isFinite(targetUserId) && Number(targetUserId) > 0;
}

function renderPageContext(): void {
    const eyebrowEl = document.getElementById('followListEyebrow');
    const titleEl = document.getElementById('followListTitle');
    const descEl = document.getElementById('followListDesc');
    if (!eyebrowEl || !titleEl || !descEl) return;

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

function normalizeUserHandle(name: string): string {
    const clean = (name || '').trim();
    if (!clean) return '@reader';
    return clean.startsWith('@') ? clean : `@${clean.replace(/\s+/g, '_')}`;
}

function normalizeFollowedUser(value: unknown): FollowUser | null {
    if (!value || typeof value !== 'object') return null;
    const item = value as Partial<FollowUser>;
    const userId = Number.parseInt(String(item.userId ?? ''), 10);
    if (!Number.isFinite(userId) || userId <= 0) return null;

    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `@user_${userId}`;
    const avatar = typeof item.avatar === 'string' && item.avatar.trim() ? item.avatar.trim() : DEFAULT_AVATAR;
    const followedAt = typeof item.followedAt === 'string' && item.followedAt ? item.followedAt : new Date().toISOString();
    const followerCount = Number.isFinite(Number(item.followerCount)) ? Math.max(0, Number(item.followerCount)) : undefined;

    return {
        userId,
        name,
        avatar,
        followedAt,
        followerCount
    };
}

function parseUserStorage(key: string): FollowUser[] {
    const raw = localStorage.getItem(key);
    if (!raw) return [];

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .map(normalizeFollowedUser)
            .filter((item): item is FollowUser => item !== null);
    } catch {
        return [];
    }
}

function saveUsersToStorageKey(key: string, users: FollowUser[]): void {
    localStorage.setItem(key, JSON.stringify(users));
}

function loadFollowingUsers(): FollowUser[] {
    return parseUserStorage(FOLLOWING_STORAGE_KEY)
        .sort((a, b) => new Date(b.followedAt).getTime() - new Date(a.followedAt).getTime());
}

function loadFollowerUsers(): FollowUser[] {
    const merged = new Map<number, FollowUser>();

    FOLLOWER_STORAGE_KEYS.forEach((key) => {
        parseUserStorage(key).forEach((user) => {
            const existing = merged.get(user.userId);
            if (!existing) {
                merged.set(user.userId, user);
                return;
            }

            merged.set(user.userId, {
                ...existing,
                ...user,
                followerCount: typeof user.followerCount === 'number' ? user.followerCount : existing.followerCount
            });
        });
    });

    return Array.from(merged.values())
        .sort((a, b) => new Date(b.followedAt).getTime() - new Date(a.followedAt).getTime());
}

function formatDate(iso: string): string {
    const time = new Date(iso).getTime();
    if (!Number.isFinite(time)) return '-';
    const date = new Date(time);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}.${mm}.${dd}`;
}

function setLoginGate(visible: boolean): void {
    const gateEl = document.getElementById('loginGate');
    if (!gateEl) return;
    gateEl.classList.toggle('hidden', !visible);
}

function renderSummary(): void {
    const followingCountEl = document.getElementById('followingCount');
    const followerCountEl = document.getElementById('followerCount');
    if (followingCountEl) followingCountEl.textContent = followingUsers.length.toLocaleString();
    if (followerCountEl) followerCountEl.textContent = followerUsers.length.toLocaleString();
}

function getActiveUsers(): FollowUser[] {
    return currentListType === 'followers' ? followerUsers : followingUsers;
}

function readKeyword(): string {
    const inputEl = document.getElementById('accountSearchInput') as HTMLInputElement | null;
    return (inputEl?.value || '').trim().toLowerCase();
}

function filterUsers(users: FollowUser[]): FollowUser[] {
    const keyword = readKeyword();
    if (!keyword) return users;
    return users.filter((item) => item.name.toLowerCase().includes(keyword));
}

function renderTabs(): void {
    document.querySelectorAll<HTMLButtonElement>('.list-tab').forEach((tab) => {
        const type = (tab.dataset.type || '') as FollowListType;
        tab.classList.toggle('active', type === currentListType);
    });
}

function openFollowInfo(user: FollowUser): void {
    const params = new URLSearchParams({
        userId: String(user.userId),
        name: user.name,
        avatar: user.avatar || DEFAULT_AVATAR
    });
    window.location.href = `/follow-info.html?${params.toString()}`;
}

function mapFollowApiItem(item: FollowUserApiItem): FollowUser {
    const userId = Number(item.user_id || 0);
    return {
        userId,
        name: (item.name || '').trim() || `@user_${userId}`,
        avatar: (item.avatar || '').trim() || DEFAULT_AVATAR,
        followedAt: item.followed_at || new Date().toISOString(),
        followerCount: Number(item.follower_count || 0),
    };
}

async function fetchTargetFollowUsers(type: FollowListType): Promise<FollowUser[]> {
    if (!targetUserId) return [];

    try {
        const params = new URLSearchParams({
            limit: '200',
            offset: '0',
        });
        const endpointType = type === 'following' ? 'following' : 'followers';
        const response = await fetch(`${API_BASE_URL}/sentences/users/${targetUserId}/${endpointType}?${params.toString()}`);
        if (!response.ok) return [];

        const result = await response.json() as FollowUsersResponse;
        if (!result.success || !Array.isArray(result.data.items)) return [];
        return result.data.items.map(mapFollowApiItem);
    } catch (error) {
        console.error('대상 팔로우 목록 조회 실패:', error);
        return [];
    }
}

function renderAccountList(): void {
    const listEl = document.getElementById('accountList');
    if (!listEl) return;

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

    listEl.querySelectorAll<HTMLButtonElement>('.account-item-btn').forEach((button) => {
        button.addEventListener('click', () => {
            const userId = Number.parseInt(button.dataset.userId || '', 10);
            if (!Number.isFinite(userId) || userId <= 0) return;
            openFollowInfo({
                userId,
                name: decodeURIComponent(button.dataset.userName || `@user_${userId}`),
                avatar: decodeURIComponent(button.dataset.userAvatar || DEFAULT_AVATAR),
                followedAt: new Date().toISOString()
            });
        });
    });
}

async function hydrateFollowerCounts(users: FollowUser[]): Promise<FollowUser[]> {
    if (!users.length || !getToken()) return users;

    const enriched = await Promise.all(users.map(async (user) => {
        try {
            const response = await fetch(`${API_BASE_URL}/sentences/users/${user.userId}/follow-status`, {
                headers: authHeaders()
            });
            if (!response.ok) return user;

            const result = await response.json() as FollowStatusResponse;
            if (!result.success) return user;
            if (result.data.self) return null;

            return {
                ...user,
                followerCount: Number(result.data.followers_count || 0)
            };
        } catch {
            return user;
        }
    }));

    return enriched.filter((item): item is FollowUser => item !== null);
}

async function fetchCurrentUserId(): Promise<number | null> {
    const token = getToken();
    if (!token) return null;

    try {
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok) return null;

        const result = await response.json() as AuthMeResponse;
        const id = Number(result?.id);
        if (!Number.isFinite(id) || id <= 0) return null;
        return id;
    } catch {
        return null;
    }
}

function initHeaderSearch(): void {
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

function bindUiEvents(): void {
    document.querySelectorAll<HTMLButtonElement>('.list-tab').forEach((button) => {
        button.addEventListener('click', () => {
            const nextType = button.dataset.type as FollowListType | undefined;
            if (!nextType || nextType === currentListType) return;
            currentListType = nextType;
            renderTabs();
            renderAccountList();
        });
    });

    const accountSearchInput = document.getElementById('accountSearchInput') as HTMLInputElement | null;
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

    window.addEventListener('storage', (event: StorageEvent) => {
        if (isTargetMode()) return;
        const keys = [FOLLOWING_STORAGE_KEY, ...FOLLOWER_STORAGE_KEYS];
        if (!event.key || keys.includes(event.key)) {
            loadAndRender();
        }
    });
}

async function loadAndRender(): Promise<void> {
    if (isTargetMode()) {
        followingUsers = await fetchTargetFollowUsers('following');
        followerUsers = await fetchTargetFollowUsers('followers');
        renderSummary();
        renderTabs();
        renderAccountList();
        return;
    }

    followingUsers = loadFollowingUsers();
    followerUsers = loadFollowerUsers();

    const currentUserId = await fetchCurrentUserId();
    if (currentUserId) {
        followingUsers = followingUsers.filter((user) => user.userId !== currentUserId);
        followerUsers = followerUsers.filter((user) => user.userId !== currentUserId);

        saveUsersToStorageKey(FOLLOWING_STORAGE_KEY, followingUsers);
        FOLLOWER_STORAGE_KEYS.forEach((key) => {
            const filtered = parseUserStorage(key).filter((user) => user.userId !== currentUserId);
            saveUsersToStorageKey(key, filtered);
        });
    }

    followingUsers = await hydrateFollowerCounts(followingUsers);
    followerUsers = await hydrateFollowerCounts(followerUsers);

    renderSummary();
    renderTabs();
    renderAccountList();
}

function resolveInitialTab(): FollowListType {
    const tab = new URLSearchParams(window.location.search).get('tab');
    return tab === 'followers' ? 'followers' : 'following';
}

async function initFollowList(): Promise<void> {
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
        if (listEl) listEl.innerHTML = '<p class="empty">로그인 후 팔로우 리스트를 확인할 수 있습니다.</p>';
        return;
    }

    await loadAndRender();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFollowList);
} else {
    initFollowList();
}
