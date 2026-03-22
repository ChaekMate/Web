import { API_BASE_URL } from './runtime-config.js';

export {};

const DEFAULT_AVATAR = '/src/images/default-profile.svg';
const FOLLOWED_USERS_STORAGE_KEY = 'chaekmate_followed_users';
const FEED_PAGE_SIZE = 50;
const FEED_MAX_PAGES = 5;

interface FollowedUser {
    userId: number;
    name: string;
    avatar: string;
    followedAt: string;
    followerCount?: number;
}

interface SentenceFeedItem {
    id: number;
    quote: string;
    date_text: string;
    created_at?: string | null;
    book: {
        id: number;
        title: string;
        author: string;
        cover_image: string;
    };
    author: {
        id?: number;
        name: string;
        avatar: string;
    };
    stats: {
        likes: number;
        comments: number;
        bookmarks: number;
    };
}

interface SentenceFeedResponse {
    success: boolean;
    data: {
        items: SentenceFeedItem[];
        total: number;
    };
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

interface FollowSummaryResponse {
    success: boolean;
    data: {
        followers_count: number;
        following_count: number;
    };
}

interface AuthMeResponse {
    id?: number;
}

interface FollowToggleResponse {
    success: boolean;
    data: {
        following: boolean;
        followers_count: number;
        following_count: number;
    };
}

interface CompletedBook {
    id: number;
    title: string;
    author: string;
    coverImage: string;
    activityCount: number;
}

let currentTargetUserId: number | null = null;
let currentTargetName = '팔로우 계정';
let currentTargetAvatar = DEFAULT_AVATAR;
let currentUserId: number | null = null;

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

function requireLogin(message: string): boolean {
    if (getToken()) return true;
    if (confirm(`${message}\n로그인 페이지로 이동할까요?`)) {
        window.location.href = `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
    }
    return false;
}

function normalizeUserHandle(name: string): string {
    const clean = (name || '').trim();
    if (!clean) return '@reader';
    return clean.startsWith('@') ? clean : `@${clean.replace(/\s+/g, '_')}`;
}

function trimText(value: string, maxLength = 96): string {
    const clean = (value || '').trim();
    if (clean.length <= maxLength) return clean;
    return `${clean.slice(0, maxLength)}...`;
}

function normalizeFollowedUser(value: unknown): FollowedUser | null {
    if (!value || typeof value !== 'object') return null;
    const item = value as Partial<FollowedUser>;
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

function loadFollowedUsers(): FollowedUser[] {
    const raw = localStorage.getItem(FOLLOWED_USERS_STORAGE_KEY);
    if (!raw) return [];

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .map(normalizeFollowedUser)
            .filter((item): item is FollowedUser => item !== null)
            .filter((item) => !currentUserId || item.userId !== currentUserId)
            .sort((a, b) => new Date(b.followedAt).getTime() - new Date(a.followedAt).getTime());
    } catch {
        return [];
    }
}

function saveFollowedUsers(users: FollowedUser[]): void {
    localStorage.setItem(FOLLOWED_USERS_STORAGE_KEY, JSON.stringify(users));
}

function sanitizeFollowedUsersByCurrentUser(): void {
    if (!currentUserId) return;
    const next = loadFollowedUsers().filter((item) => item.userId !== currentUserId);
    saveFollowedUsers(next);
}

function upsertFollowedUser(user: FollowedUser): void {
    const users = loadFollowedUsers();
    const next = users.filter((item) => item.userId !== user.userId);
    next.unshift(user);
    saveFollowedUsers(next.slice(0, 50));
}

function removeFollowedUser(userId: number): void {
    const users = loadFollowedUsers().filter((item) => item.userId !== userId);
    saveFollowedUsers(users);
}

function renderFollowedAccountList(selectedUserId: number | null): void {
    const listEl = document.getElementById('followedAccountList');
    if (!listEl) return;

    const users = loadFollowedUsers();
    if (!users.length) {
        listEl.innerHTML = '<li class="empty">아직 팔로우한 계정이 없습니다.</li>';
        return;
    }

    listEl.innerHTML = users.map((item) => `
        <li>
            <button
                type="button"
                class="followed-account-item-btn ${selectedUserId === item.userId ? 'active' : ''}"
                data-user-id="${item.userId}"
                data-user-name="${escapeHtml(item.name)}"
                data-user-avatar="${escapeHtml(item.avatar || DEFAULT_AVATAR)}"
            >
                <img src="${escapeHtml(item.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(item.name)}">
                <div>
                    <strong>${escapeHtml(item.name)}</strong>
                    <span>${normalizeUserHandle(item.name)}</span>
                </div>
            </button>
        </li>
    `).join('');

    listEl.querySelectorAll('.followed-account-item-btn').forEach((button) => {
        button.addEventListener('click', () => {
            const target = button as HTMLElement;
            const userId = Number.parseInt(target.dataset.userId || '', 10);
            if (!Number.isFinite(userId) || userId <= 0) return;

            const userName = target.dataset.userName || '';
            const userAvatar = target.dataset.userAvatar || DEFAULT_AVATAR;
            const params = new URLSearchParams({
                userId: String(userId),
                name: userName,
                avatar: userAvatar
            });
            window.location.href = `/follow-info.html?${params.toString()}`;
        });
    });
}

function parseTargetFromQuery(): { userId: number | null; name: string; avatar: string } {
    const params = new URLSearchParams(window.location.search);
    const userIdRaw = params.get('userId') || params.get('id');
    const userIdParsed = Number.parseInt(userIdRaw || '', 10);
    const userId = Number.isFinite(userIdParsed) && userIdParsed > 0 ? userIdParsed : null;
    const name = (params.get('name') || '').trim();
    const avatar = (params.get('avatar') || '').trim() || DEFAULT_AVATAR;

    return { userId, name, avatar };
}

function resolveInitialTarget(): { userId: number | null; name: string; avatar: string } {
    const queryTarget = parseTargetFromQuery();
    if (queryTarget.userId && (!currentUserId || queryTarget.userId !== currentUserId)) return queryTarget;
    if (queryTarget.userId && currentUserId && queryTarget.userId === currentUserId) {
        return { userId: null, name: '', avatar: DEFAULT_AVATAR };
    }

    const followedUsers = loadFollowedUsers();
    if (!followedUsers.length) return queryTarget;

    const first = followedUsers[0];
    return {
        userId: first.userId,
        name: first.name,
        avatar: first.avatar || DEFAULT_AVATAR
    };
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

function renderProfileHeader(): void {
    const avatarEl = document.getElementById('targetAvatar') as HTMLImageElement | null;
    const nameEl = document.getElementById('targetName');
    const handleEl = document.getElementById('targetHandle');

    if (avatarEl) {
        avatarEl.src = currentTargetAvatar || DEFAULT_AVATAR;
        avatarEl.onerror = () => {
            avatarEl.src = DEFAULT_AVATAR;
        };
    }

    if (nameEl) nameEl.textContent = currentTargetName || '팔로우 계정';
    if (handleEl) handleEl.textContent = normalizeUserHandle(currentTargetName);
}

function renderNoTargetState(): void {
    const activityList = document.getElementById('activityList');
    const completedBooks = document.getElementById('completedBooks');
    const followBtn = document.getElementById('followToggleBtn') as HTMLButtonElement | null;
    const followHint = document.getElementById('followHint');

    if (activityList) activityList.innerHTML = '<p class="empty">조회할 계정을 선택해주세요.</p>';
    if (completedBooks) completedBooks.innerHTML = '<p class="empty">완독 도서 정보가 없습니다.</p>';
    if (followBtn) {
        followBtn.disabled = true;
        followBtn.textContent = '계정 선택 필요';
    }
    if (followHint) followHint.textContent = '문장 상세 페이지에서 작성자를 팔로우하면 목록에 표시됩니다.';
    setFollowerCount(0);
    setFollowingCount(0);
}

async function fetchFeedPage(offset: number): Promise<SentenceFeedResponse['data'] | null> {
    try {
        const params = new URLSearchParams({
            sort: 'latest',
            limit: String(FEED_PAGE_SIZE),
            offset: String(offset)
        });

        const response = await fetch(`${API_BASE_URL}/sentences?${params.toString()}`);
        if (!response.ok) return null;
        const result = await response.json() as SentenceFeedResponse;
        if (!result.success) return null;
        return result.data;
    } catch (error) {
        console.error('문장 피드 조회 실패:', error);
        return null;
    }
}

async function loadTargetActivities(userId: number): Promise<SentenceFeedItem[]> {
    let offset = 0;
    let total = Number.MAX_SAFE_INTEGER;
    let page = 0;
    const collected: SentenceFeedItem[] = [];

    while (offset < total && page < FEED_MAX_PAGES) {
        const data = await fetchFeedPage(offset);
        if (!data) break;

        total = data.total;
        const matched = data.items.filter((item) => Number(item.author?.id) === userId);
        collected.push(...matched);

        offset += FEED_PAGE_SIZE;
        page += 1;
        if (!data.items.length) break;
    }

    return collected;
}

function renderActivities(items: SentenceFeedItem[]): void {
    const listEl = document.getElementById('activityList');
    if (!listEl) return;

    if (!items.length) {
        listEl.innerHTML = '<p class="empty">공개된 SNS 활동 내역이 없습니다.</p>';
        return;
    }

    listEl.innerHTML = items.map((item) => `
        <article class="activity-item">
            <div class="activity-main">
                <p class="activity-quote">"${escapeHtml(trimText(item.quote, 120))}"</p>
                <p class="activity-meta">
                    ${escapeHtml(item.date_text || '-')}
                    · ${escapeHtml(item.book.title || '-')}
                    · 좋아요 ${Number(item.stats?.likes || 0).toLocaleString()}
                </p>
            </div>
            <div class="activity-actions">
                <button type="button" class="activity-view-btn" data-sentence-id="${item.id}">등록 글 확인</button>
            </div>
        </article>
    `).join('');

    listEl.querySelectorAll('.activity-view-btn').forEach((button) => {
        button.addEventListener('click', () => {
            const id = Number.parseInt((button as HTMLElement).dataset.sentenceId || '', 10);
            if (!Number.isFinite(id) || id <= 0) return;
            window.location.href = `/sentence-detail.html?id=${id}`;
        });
    });
}

function extractCompletedBooks(items: SentenceFeedItem[]): CompletedBook[] {
    const bookMap = new Map<number, CompletedBook>();

    items.forEach((item) => {
        const bookId = Number(item.book?.id || 0);
        if (!Number.isFinite(bookId) || bookId <= 0) return;

        const existing = bookMap.get(bookId);
        if (existing) {
            existing.activityCount += 1;
            return;
        }

        bookMap.set(bookId, {
            id: bookId,
            title: item.book?.title || '도서 제목 없음',
            author: item.book?.author || '저자 정보 없음',
            coverImage: item.book?.cover_image || DEFAULT_AVATAR,
            activityCount: 1
        });
    });

    return Array.from(bookMap.values())
        .sort((a, b) => b.activityCount - a.activityCount || a.title.localeCompare(b.title))
        .slice(0, 12);
}

function renderCompletedBooks(books: CompletedBook[]): void {
    const gridEl = document.getElementById('completedBooks');
    if (!gridEl) return;

    if (!books.length) {
        gridEl.innerHTML = '<p class="empty">완독으로 표시할 도서가 없습니다.</p>';
        return;
    }

    gridEl.innerHTML = books.map((book) => `
        <article class="completed-card" data-book-id="${book.id}">
            <img class="completed-cover" src="${escapeHtml(book.coverImage || DEFAULT_AVATAR)}" alt="${escapeHtml(book.title)}">
            <div class="completed-info">
                <h3>${escapeHtml(trimText(book.title, 44))}</h3>
                <p>${escapeHtml(trimText(book.author, 28))}</p>
                <p class="meta">문장 등록 ${book.activityCount}회</p>
            </div>
        </article>
    `).join('');

    gridEl.querySelectorAll('.completed-card').forEach((card) => {
        card.addEventListener('click', () => {
            const id = Number.parseInt((card as HTMLElement).dataset.bookId || '', 10);
            if (!Number.isFinite(id) || id <= 0) return;
            window.location.href = `/book-detail.html?id=${id}`;
        });
    });
}

function setSummaryCounts(activityCount: number, completedCount: number): void {
    const activityCountEl = document.getElementById('activityCount');
    const completedCountEl = document.getElementById('completedCount');
    if (activityCountEl) activityCountEl.textContent = activityCount.toLocaleString();
    if (completedCountEl) completedCountEl.textContent = completedCount.toLocaleString();
}

function buildDummyTendency(userId: number, userName: string): { label: string; score: number }[] {
    const labels = ['몰입형 독서', '탐구형 독서', '감성형 독서', '실천형 독서'];
    const nameSeed = Array.from(userName || '').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const seed = userId * 37 + nameSeed;

    const rawScores = labels.map((_, index) => ((seed + (index + 3) * 53) % 40) + 20);
    const total = rawScores.reduce((acc, value) => acc + value, 0);

    const normalized = rawScores.map((value) => Math.round((value / total) * 100));
    const sum = normalized.reduce((acc, value) => acc + value, 0);
    if (sum !== 100) normalized[0] += 100 - sum;

    return labels.map((label, index) => ({
        label,
        score: Math.max(0, normalized[index])
    }));
}

function renderReadingTendency(): void {
    if (!currentTargetUserId) return;

    const tendencyTextEl = document.getElementById('readingTendencyText');
    const tendencyBarsEl = document.getElementById('tendencyBars');
    if (!tendencyTextEl || !tendencyBarsEl) return;

    const tendency = buildDummyTendency(currentTargetUserId, currentTargetName);
    const sorted = [...tendency].sort((a, b) => b.score - a.score);
    const top = sorted[0]?.label || '균형형';
    const second = sorted[1]?.label || '균형형';

    tendencyTextEl.innerHTML = `<strong>${escapeHtml(currentTargetName)}</strong> 님은 <strong>${escapeHtml(top)}</strong> 성향이 강하고, ${escapeHtml(second)} 패턴도 함께 보입니다. (더미 분석)`;
    tendencyBarsEl.innerHTML = tendency.map((item) => `
        <div class="tendency-item">
            <div class="tendency-label-row">
                <span>${escapeHtml(item.label)}</span>
                <strong>${item.score}%</strong>
            </div>
            <div class="tendency-bar">
                <div class="tendency-fill" style="width: ${Math.max(0, Math.min(100, item.score))}%"></div>
            </div>
        </div>
    `).join('');
}

function updateFollowHint(message: string): void {
    const hintEl = document.getElementById('followHint');
    if (hintEl) hintEl.textContent = message;
}

function setFollowerCount(count: number): void {
    const followerCountEl = document.getElementById('followerCount');
    if (followerCountEl) followerCountEl.textContent = Math.max(0, count).toLocaleString();
}

function setFollowingCount(count: number): void {
    const followingCountEl = document.getElementById('followingCount');
    if (followingCountEl) followingCountEl.textContent = Math.max(0, count).toLocaleString();
}

function openTargetFollowList(tab: 'following' | 'followers'): void {
    if (!currentTargetUserId) return;

    const params = new URLSearchParams({
        targetUserId: String(currentTargetUserId),
        targetName: currentTargetName,
        targetAvatar: currentTargetAvatar || DEFAULT_AVATAR,
        tab,
    });
    window.location.href = `/follow-list.html?${params.toString()}`;
}

function bindProfileStatsNavigation(): void {
    const followingBtn = document.getElementById('followingStatBtn');
    const followerBtn = document.getElementById('followerStatBtn');

    followingBtn?.addEventListener('click', () => {
        openTargetFollowList('following');
    });
    followerBtn?.addEventListener('click', () => {
        openTargetFollowList('followers');
    });
}

async function loadFollowSummary(): Promise<void> {
    if (!currentTargetUserId) return;

    try {
        const response = await fetch(`${API_BASE_URL}/sentences/users/${currentTargetUserId}/follow-summary`);
        if (!response.ok) return;

        const result = await response.json() as FollowSummaryResponse;
        if (!result.success) return;
        setFollowerCount(Number(result.data.followers_count || 0));
        setFollowingCount(Number(result.data.following_count || 0));
    } catch (error) {
        console.error('팔로우 요약 조회 실패:', error);
    }
}

function syncFollowedUserCache(following: boolean, followersCount?: number): void {
    if (!currentTargetUserId) return;
    if (currentUserId && currentTargetUserId === currentUserId) {
        removeFollowedUser(currentTargetUserId);
        renderFollowedAccountList(currentTargetUserId);
        return;
    }

    if (following) {
        upsertFollowedUser({
            userId: currentTargetUserId,
            name: currentTargetName,
            avatar: currentTargetAvatar || DEFAULT_AVATAR,
            followedAt: new Date().toISOString(),
            followerCount: followersCount
        });
    } else {
        removeFollowedUser(currentTargetUserId);
    }

    renderFollowedAccountList(currentTargetUserId);
}

async function initFollowButton(): Promise<void> {
    const followBtn = document.getElementById('followToggleBtn') as HTMLButtonElement | null;
    if (!followBtn || !currentTargetUserId) return;

    const setButtonState = (following: boolean): void => {
        followBtn.classList.toggle('following', following);
        followBtn.textContent = following ? '팔로잉' : '팔로우';
        updateFollowHint(following ? '현재 팔로우 중입니다.' : '팔로우하여 활동 내역을 빠르게 확인할 수 있습니다.');
    };

    const token = getToken();
    if (!token) {
        followBtn.classList.remove('following');
        followBtn.textContent = '로그인 후 팔로우';
        updateFollowHint('팔로우 기능은 로그인 후 이용할 수 있습니다.');
        followBtn.onclick = () => {
            requireLogin('팔로우 기능은 로그인 후 이용할 수 있습니다.');
        };
        return;
    }

    try {
        const statusResponse = await fetch(`${API_BASE_URL}/sentences/users/${currentTargetUserId}/follow-status`, {
            headers: authHeaders()
        });
        if (!statusResponse.ok) {
            followBtn.disabled = true;
            followBtn.textContent = '상태 확인 실패';
            updateFollowHint('팔로우 상태를 확인하지 못했습니다.');
            return;
        }

        const statusResult = await statusResponse.json() as FollowStatusResponse;
        if (!statusResult.success) {
            followBtn.disabled = true;
            followBtn.textContent = '상태 확인 실패';
            updateFollowHint('팔로우 상태를 확인하지 못했습니다.');
            return;
        }

        setFollowerCount(statusResult.data.followers_count || 0);
        setFollowingCount(statusResult.data.following_count || 0);

        if (statusResult.data.self) {
            followBtn.disabled = true;
            followBtn.textContent = '본인 계정';
            updateFollowHint('본인 계정은 팔로우할 수 없습니다.');
            return;
        }

        setButtonState(Boolean(statusResult.data.following));
        syncFollowedUserCache(Boolean(statusResult.data.following), statusResult.data.followers_count || 0);

        followBtn.onclick = async () => {
            const response = await fetch(`${API_BASE_URL}/sentences/users/${currentTargetUserId}/follow`, {
                method: 'POST',
                headers: authHeaders()
            });
            const result = await response.json() as FollowToggleResponse;
            if (!response.ok || !result.success) {
                alert('팔로우 처리에 실패했습니다.');
                return;
            }

            const following = Boolean(result.data.following);
            const followersCount = Number(result.data.followers_count || 0);
            setButtonState(following);
            setFollowerCount(followersCount);
            setFollowingCount(Number(result.data.following_count || 0));
            syncFollowedUserCache(following, followersCount);
        };
    } catch (error) {
        console.error('팔로우 버튼 초기화 실패:', error);
        followBtn.disabled = true;
        followBtn.textContent = '오류';
        updateFollowHint('팔로우 처리 중 오류가 발생했습니다.');
    }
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

async function initFollowInfo(): Promise<void> {
    initSearch();
    bindProfileStatsNavigation();
    currentUserId = await fetchCurrentUserId();
    sanitizeFollowedUsersByCurrentUser();

    const target = resolveInitialTarget();
    renderFollowedAccountList(target.userId);

    if (!target.userId) {
        renderNoTargetState();
        renderReadingTendency();
        return;
    }

    currentTargetUserId = target.userId;
    currentTargetName = target.name || `user_${target.userId}`;
    currentTargetAvatar = target.avatar || DEFAULT_AVATAR;
    renderProfileHeader();
    await loadFollowSummary();

    const activities = await loadTargetActivities(target.userId);
    if (activities.length) {
        const first = activities[0];
        if (first.author?.name) currentTargetName = first.author.name;
        if (first.author?.avatar) currentTargetAvatar = first.author.avatar;
        renderProfileHeader();
    }

    renderActivities(activities);
    const completedBooks = extractCompletedBooks(activities);
    renderCompletedBooks(completedBooks);
    setSummaryCounts(activities.length, completedBooks.length);
    renderReadingTendency();
    await initFollowButton();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFollowInfo);
} else {
    initFollowInfo();
}
