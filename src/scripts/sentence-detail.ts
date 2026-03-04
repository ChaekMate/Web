export {};
import { applyLoginBlurGuard, isAuthenticated } from './auth-guard.js';

const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const DEFAULT_IMAGE = '/src/images/default-profile.svg';
const COMMENTS_PAGE_SIZE = 8;
const FOLLOWED_USERS_STORAGE_KEY = 'chaekmate_followed_users';

interface SentenceItem {
    id: number;
    quote: string;
    date_text: string;
    created_at: string | null;
    page_number: number | null;
    thoughts: string | null;
    image_url: string | null;
    book: {
        id: number;
        title: string;
        author: string;
        publisher: string;
        cover_image: string;
    };
    author: {
        id: number;
        name: string;
        avatar: string;
    };
    stats: {
        likes: number;
        comments: number;
        bookmarks: number;
    };
    tags: string[];
    ai_analysis?: {
        title?: string | null;
        description?: string | null;
        emotion_label?: string | null;
        topic_label?: string | null;
        comment?: string | null;
        metric_label?: string | null;
        metric_score?: number | string | null;
        metric?: {
            label?: string | null;
            score?: number | string | null;
        } | null;
    } | null;
}

interface SentenceDetailResponse {
    success: boolean;
    data: {
        item: SentenceItem;
        related: SentenceItem[];
        is_mine: boolean;
    };
}

interface CommentItem {
    id: number;
    content: string;
    created_at: string | null;
    date_text: string;
    is_mine?: boolean;
    author: {
        id: number | null;
        name: string;
        avatar: string;
    };
}

interface CommentListResponse {
    success: boolean;
    data: {
        items: CommentItem[];
        total: number;
    };
}

interface FollowedUserCache {
    userId: number;
    name: string;
    avatar: string;
    followedAt: string;
    followerCount?: number;
}

let currentSentenceId = 0;
let currentAuthorId = 0;
let commentOffset = 0;
let commentTotal = 0;
let currentSentenceItem: SentenceItem | null = null;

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
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}

function requireLoginRedirect(message: string): boolean {
    if (getToken()) return true;
    if (confirm(`${message}\n로그인 페이지로 이동할까요?`)) {
        window.location.href = '/login.html';
    }
    return false;
}

function normalizeUserHandle(name: string): string {
    return `@${(name || '')
        .trim()
        .replace(/\s+/g, '_')
        .toLowerCase()}`;
}

function normalizeFollowedUserCache(value: unknown): FollowedUserCache | null {
    if (!value || typeof value !== 'object') return null;
    const item = value as Partial<FollowedUserCache>;
    const userId = Number.parseInt(String(item.userId ?? ''), 10);
    if (!Number.isFinite(userId) || userId <= 0) return null;

    return {
        userId,
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `@user_${userId}`,
        avatar: typeof item.avatar === 'string' && item.avatar.trim() ? item.avatar.trim() : DEFAULT_IMAGE,
        followedAt: typeof item.followedAt === 'string' && item.followedAt ? item.followedAt : new Date().toISOString(),
        followerCount: Number.isFinite(Number(item.followerCount)) ? Math.max(0, Number(item.followerCount)) : undefined
    };
}

function loadFollowedUserCache(): FollowedUserCache[] {
    const raw = localStorage.getItem(FOLLOWED_USERS_STORAGE_KEY);
    if (!raw) return [];

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];

        return parsed
            .map(normalizeFollowedUserCache)
            .filter((item): item is FollowedUserCache => item !== null);
    } catch {
        return [];
    }
}

function saveFollowedUserCache(items: FollowedUserCache[]): void {
    localStorage.setItem(FOLLOWED_USERS_STORAGE_KEY, JSON.stringify(items));
}

function syncFollowedUserCache(following: boolean, followersCount?: number): void {
    if (!currentSentenceItem?.author?.id) return;

    const userId = currentSentenceItem.author.id;
    const cached = loadFollowedUserCache().filter((item) => item.userId !== userId);

    if (following) {
        cached.unshift({
            userId,
            name: currentSentenceItem.author.name || `@user_${userId}`,
            avatar: currentSentenceItem.author.avatar || DEFAULT_IMAGE,
            followedAt: new Date().toISOString(),
            followerCount: Number.isFinite(Number(followersCount)) ? Math.max(0, Number(followersCount)) : undefined
        });
    }

    saveFollowedUserCache(cached.slice(0, 50));
}

function openFollowInfo(item: SentenceItem): void {
    const params = new URLSearchParams({
        userId: String(item.author.id || ''),
        name: item.author.name || '',
        avatar: item.author.avatar || DEFAULT_IMAGE
    });

    window.location.href = `/follow-info.html?${params.toString()}`;
}

function isMineByLocalUserInfo(item: SentenceItem): boolean {
    const userInfoRaw = localStorage.getItem('userInfo');
    if (!userInfoRaw) return false;

    try {
        const userInfo = JSON.parse(userInfoRaw) as { username?: string };
        const username = (userInfo.username || '').trim();
        if (!username) return false;
        return normalizeUserHandle(username) === (item.author?.name || '').toLowerCase();
    } catch {
        return false;
    }
}

function authHeaders(contentType = true): HeadersInit {
    const token = getToken();
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
}

function getSentenceIdFromQuery(): number | null {
    const raw = new URLSearchParams(window.location.search).get('id');
    if (!raw) return null;
    const id = Number(raw);
    if (!Number.isFinite(id) || id <= 0) return null;
    return id;
}

function formatDateText(isoDate: string | null, fallback: string): string {
    if (!isoDate) return fallback;
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return fallback;
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const mm = m < 10 ? `0${m}` : String(m);
    const dd = d < 10 ? `0${d}` : String(d);
    return `Curated on ${y}.${mm}.${dd}`;
}

function formatDateYmd(isoDate: string | null, fallback: string): string {
    if (!isoDate) return fallback;
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return fallback;
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const mm = m < 10 ? `0${m}` : String(m);
    const dd = d < 10 ? `0${d}` : String(d);
    return `${y}-${mm}-${dd}`;
}

function parseAiMetricScore(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
        const numeric = Number.parseFloat(value.replace('%', '').trim());
        if (Number.isFinite(numeric)) return numeric;
    }
    return null;
}

function renderAiChips(chipsEl: HTMLElement, emotion: string, topic: string): void {
    const chips = [
        emotion ? `감정: ${emotion}` : '',
        topic ? `주제: ${topic}` : '',
    ].filter(Boolean);

    chipsEl.innerHTML = '';
    if (!chips.length) {
        chipsEl.style.display = 'none';
        return;
    }

    chips.forEach((label) => {
        const chip = document.createElement('span');
        chip.className = 'ai-chip';
        chip.textContent = label;
        chipsEl.appendChild(chip);
    });
    chipsEl.style.display = 'flex';
}

function renderAiInsight(item: SentenceItem): void {
    const aiInsightEl = document.getElementById('detailAiInsight');
    const aiTitleEl = document.getElementById('detailAiTitle');
    const aiChipsEl = document.getElementById('detailAiChips') as HTMLElement | null;
    const aiDescriptionEl = document.getElementById('detailAiDescription');
    const aiMetricEl = document.getElementById('detailAiMetric');
    const aiMetricNameEl = document.getElementById('detailAiMetricName');
    const aiMetricValueEl = document.getElementById('detailAiMetricValue');
    const aiMetricFillEl = document.getElementById('detailAiMetricFill') as HTMLElement | null;

    if (!aiInsightEl || !aiTitleEl || !aiChipsEl || !aiDescriptionEl || !aiMetricEl || !aiMetricNameEl || !aiMetricValueEl || !aiMetricFillEl) {
        return;
    }

    const ai = item.ai_analysis || null;
    const emotion = (ai?.emotion_label || '').trim();
    const topic = (ai?.topic_label || '').trim();
    const comment = (ai?.comment || '').trim();
    const fallbackDescription = [emotion ? `감정 ${emotion}` : '', topic ? `주제 ${topic}` : '', comment]
        .filter(Boolean)
        .join(' · ');
    const description = (ai?.description || fallbackDescription).trim();
    if (!description) {
        aiInsightEl.style.display = 'none';
        renderAiChips(aiChipsEl, '', '');
        return;
    }

    aiInsightEl.style.display = 'block';
    aiTitleEl.textContent = 'AI Comment';
    renderAiChips(aiChipsEl, emotion, topic);
    aiDescriptionEl.textContent = description;
    aiMetricEl.style.display = 'none';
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
    searchInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter') handleSearch();
    });
}

function renderRelated(related: SentenceItem[]): void {
    const relatedGrid = document.getElementById('relatedGrid');
    const relatedHeaderTitle = document.getElementById('relatedHeaderTitle');
    const viewAllBtn = document.getElementById('relatedViewAllBtn');
    if (!relatedGrid || !relatedHeaderTitle) return;

    if (!related.length) {
        relatedHeaderTitle.textContent = 'RELATED SENTENCES';
        relatedGrid.innerHTML = '<p class="related-text">연관 문장이 없습니다.</p>';
        viewAllBtn?.addEventListener('click', () => {
            window.location.href = '/sentence-sns.html';
        });
        return;
    }

    relatedHeaderTitle.textContent = `MORE FROM ${related[0].author.name.toUpperCase()}`;
    relatedGrid.innerHTML = related
        .map(
            (item) => `
            <article class="related-card" data-sentence-id="${item.id}">
                <p class="related-text">"${escapeHtml(item.quote)}"</p>
                <div class="related-card-bottom">
                    <p class="related-meta">${escapeHtml(item.book.author)} · ${escapeHtml(item.book.title)}</p>
                    <p class="related-date">${escapeHtml(formatDateYmd(item.created_at, item.date_text || ''))}</p>
                </div>
            </article>
        `,
        )
        .join('');

    relatedGrid.querySelectorAll('.related-card').forEach((card) => {
        card.addEventListener('click', () => {
            const sentenceId = (card as HTMLElement).getAttribute('data-sentence-id');
            if (!sentenceId) return;
            window.location.href = `/sentence-detail.html?id=${sentenceId}`;
        });
    });

    viewAllBtn?.addEventListener('click', () => {
        window.location.href = '/sentence-sns.html';
    });
}

async function updateCountAction(
    sentenceId: number,
    action: 'like' | 'bookmark',
    nextActive: boolean,
): Promise<number | null> {
    const delta = nextActive ? 1 : -1;
    const response = await fetch(`${API_BASE_URL}/sentences/${sentenceId}/${action}`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ delta }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) return null;
    return action === 'like' ? Number(result.data.likes) : Number(result.data.bookmarks);
}

function bindLikeBookmarkButtons(item: SentenceItem): void {
    const likeBtn = document.querySelector('.like-btn') as HTMLElement | null;
    const bookmarkBtn = document.querySelector('.bookmark-btn') as HTMLElement | null;
    const likeCountEl = document.getElementById('likeCount');
    const bookmarkCountEl = document.getElementById('bookmarkCount');

    if (likeCountEl) likeCountEl.textContent = String(item.stats.likes);
    if (bookmarkCountEl) bookmarkCountEl.textContent = String(item.stats.bookmarks);

    likeBtn?.addEventListener('click', async () => {
        if (!requireLoginRedirect('좋아요는 로그인 후 이용할 수 있습니다.')) return;
        const nextActive = !likeBtn.classList.contains('active');
        const nextCount = await updateCountAction(item.id, 'like', nextActive);
        if (nextCount === null) return;
        likeBtn.classList.toggle('active', nextActive);
        if (likeCountEl) likeCountEl.textContent = String(nextCount);
    });

    bookmarkBtn?.addEventListener('click', async () => {
        if (!requireLoginRedirect('저장은 로그인 후 이용할 수 있습니다.')) return;
        const nextActive = !bookmarkBtn.classList.contains('active');
        const nextCount = await updateCountAction(item.id, 'bookmark', nextActive);
        if (nextCount === null) return;
        bookmarkBtn.classList.toggle('active', nextActive);
        if (bookmarkCountEl) bookmarkCountEl.textContent = String(nextCount);
    });
}

function bindShareButton(sentenceId: number): void {
    const shareBtn = document.querySelector('.share-btn');
    shareBtn?.addEventListener('click', async () => {
        if (!requireLoginRedirect('공유는 로그인 후 이용할 수 있습니다.')) return;
        const shareUrl = `${window.location.origin}/sentence-detail.html?id=${sentenceId}`;
        try {
            await fetch(`${API_BASE_URL}/sentences/${sentenceId}/share`, { method: 'POST' });
            if (navigator.share) {
                await navigator.share({
                    title: '문장 공유',
                    text: '이 문장을 확인해보세요.',
                    url: shareUrl,
                });
            } else if (navigator.clipboard) {
                await navigator.clipboard.writeText(shareUrl);
                alert('링크가 복사되었습니다.');
            }
        } catch (error) {
            console.error(error);
        }
    });
}

async function bindDeleteButton(isMine: boolean): Promise<void> {
    const deleteBtn = document.getElementById('deletePostBtn');
    if (!deleteBtn) return;
    const canShow = isMine || Boolean(getToken());
    if (!canShow) {
        deleteBtn.style.display = 'none';
        return;
    }
    deleteBtn.style.display = 'inline-flex';
    deleteBtn.addEventListener('click', async () => {
        if (!confirm('이 게시글을 삭제하시겠습니까?')) return;
        const response = await fetch(`${API_BASE_URL}/sentences/${currentSentenceId}`, {
            method: 'DELETE',
            headers: authHeaders(),
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            alert(result.detail || '게시글 삭제에 실패했습니다.');
            return;
        }
        alert('게시글이 삭제되었습니다.');
        window.location.href = '/sentence-sns.html';
    });
}

async function bindEditButton(isMine: boolean): Promise<void> {
    const editBtn = document.getElementById('editPostBtn');
    if (!editBtn) return;
    const canShow = isMine;
    if (!canShow) {
        editBtn.style.display = 'none';
        return;
    }
    editBtn.style.display = 'inline-flex';
    editBtn.addEventListener('click', () => {
        if (!currentSentenceId) return;
        window.location.href = `/sentence-write.html?editId=${currentSentenceId}`;
    });
}

async function applyFollowStatus(): Promise<void> {
    const followBtn = document.getElementById('followAuthorBtn') as HTMLButtonElement | null;
    if (!followBtn) return;

    if (!currentAuthorId) {
        followBtn.style.display = 'none';
        return;
    }

    const token = getToken();
    if (!token) {
        followBtn.textContent = '팔로우';
        followBtn.classList.remove('active');
        followBtn.onclick = () => {
            if (confirm('로그인 후 팔로우할 수 있습니다. 로그인 페이지로 이동할까요?')) {
                window.location.href = '/login.html';
            }
        };
        return;
    }

    const statusResponse = await fetch(`${API_BASE_URL}/sentences/users/${currentAuthorId}/follow-status`, {
        headers: authHeaders(false),
    });
    const statusResult = await statusResponse.json();
    if (!statusResponse.ok || !statusResult.success) {
        followBtn.style.display = 'none';
        return;
    }
    if (statusResult.data.self) {
        followBtn.style.display = 'none';
        return;
    }

    const setText = (following: boolean): void => {
        followBtn.textContent = following ? '팔로잉' : '팔로우';
        followBtn.classList.toggle('active', following);
    };
    setText(Boolean(statusResult.data.following));
    syncFollowedUserCache(Boolean(statusResult.data.following), statusResult.data.followers_count || 0);

    followBtn.onclick = async () => {
        const response = await fetch(`${API_BASE_URL}/sentences/users/${currentAuthorId}/follow`, {
            method: 'POST',
            headers: authHeaders(false),
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            alert(result.detail || '팔로우 처리에 실패했습니다.');
            return;
        }
        const following = Boolean(result.data.following);
        setText(following);
        syncFollowedUserCache(following, result.data.followers_count || 0);
    };
}

function renderCommentCount(total: number): void {
    const commentCountBadge = document.getElementById('commentCountBadge');
    if (commentCountBadge) {
        commentCountBadge.textContent = `(${total})`;
    }
}

function renderComments(items: CommentItem[], append: boolean): void {
    const commentsList = document.getElementById('commentsList');
    if (!commentsList) return;

    if (!append) commentsList.innerHTML = '';
    if (!append && !items.length) {
        commentsList.innerHTML = '<p class="comment-text">아직 댓글이 없습니다.</p>';
        return;
    }

    commentsList.insertAdjacentHTML(
        'beforeend',
        items
            .map(
                (item) => `
                <div class="comment-item">
                    <img src="${escapeHtml(item.author.avatar || DEFAULT_IMAGE)}" class="comment-avatar" alt="user">
                    <div class="comment-content">
                        <p class="comment-username">${escapeHtml(item.author.name)}</p>
                        <p class="comment-body">${escapeHtml(item.content)}</p>
                        <div class="comment-meta-row">
                            <p class="comment-date">${escapeHtml(item.date_text)}</p>
                            ${
                                item.is_mine
                                    ? `<button type="button" class="comment-delete-btn" data-comment-id="${item.id}">삭제</button>`
                                    : ''
                            }
                        </div>
                    </div>
                </div>
            `,
            )
            .join(''),
    );
}

async function deleteComment(commentId: number): Promise<boolean> {
    const response = await fetch(`${API_BASE_URL}/sentences/${currentSentenceId}/comments/${commentId}`, {
        method: 'DELETE',
        headers: authHeaders(false),
    });

    const result = await response.json();
    if (!response.ok || !result.success) {
        alert(result.detail || '댓글 삭제에 실패했습니다.');
        return false;
    }
    return true;
}

function updateLoadMoreVisibility(): void {
    const btn = document.getElementById('loadMoreCommentsBtn');
    if (!btn) return;
    btn.style.display = commentOffset < commentTotal ? 'block' : 'none';
}

async function loadComments(append: boolean): Promise<void> {
    const params = new URLSearchParams();
    params.set('limit', String(COMMENTS_PAGE_SIZE));
    params.set('offset', String(commentOffset));

    const response = await fetch(`${API_BASE_URL}/sentences/${currentSentenceId}/comments?${params.toString()}`, {
        headers: authHeaders(false),
    });
    const result: CommentListResponse = await response.json();
    if (!response.ok || !result.success) {
        if (response.status === 401) {
            alert('로그인이 만료되었습니다. 다시 로그인해 주세요.');
            window.location.href = '/login.html';
            return;
        }
        alert('댓글을 불러오지 못했습니다.');
        return;
    }

    commentTotal = result.data.total || 0;
    commentOffset += (result.data.items || []).length;

    renderCommentCount(commentTotal);
    renderComments(result.data.items || [], append);
    updateLoadMoreVisibility();
}

function bindCommentForm(): void {
    const form = document.getElementById('commentForm') as HTMLFormElement | null;
    const commentInput = document.getElementById('commentText') as HTMLInputElement | null;
    const commentCount = document.getElementById('commentCount');
    const loadMoreBtn = document.getElementById('loadMoreCommentsBtn');
    const commentsList = document.getElementById('commentsList');

    commentInput?.addEventListener('input', () => {
        if (commentCount) commentCount.textContent = String(commentInput.value.length);
    });

    form?.addEventListener('submit', async (e: Event) => {
        e.preventDefault();
        const token = getToken();
        if (!token) {
            alert('로그인 후 댓글을 작성할 수 있습니다.');
            window.location.href = '/login.html';
            return;
        }

        const content = (commentInput?.value || '').trim();
        if (!content) return;

        const response = await fetch(`${API_BASE_URL}/sentences/${currentSentenceId}/comments`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ content }),
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            alert(result.detail || '댓글 작성 실패');
            return;
        }

        if (commentInput) commentInput.value = '';
        if (commentCount) commentCount.textContent = '0';

        commentOffset = 0;
        await loadComments(false);
    });

    loadMoreBtn?.addEventListener('click', async () => {
        await loadComments(true);
    });

    commentsList?.addEventListener('click', async (e: Event) => {
        const target = e.target as HTMLElement;
        const deleteBtn = target.closest('.comment-delete-btn') as HTMLElement | null;
        if (!deleteBtn) return;

        const commentId = Number(deleteBtn.getAttribute('data-comment-id') || '0');
        if (!Number.isFinite(commentId) || commentId <= 0) return;
        if (!confirm('댓글을 삭제하시겠습니까?')) return;

        const ok = await deleteComment(commentId);
        if (!ok) return;

        commentOffset = 0;
        await loadComments(false);
    });
}

function renderDetail(item: SentenceItem): void {
    currentSentenceId = item.id;
    currentAuthorId = item.author.id;
    currentSentenceItem = item;

    const quoteEl = document.getElementById('detailQuote');
    const authorNameEl = document.getElementById('detailAuthorName');
    const bookTitleEl = document.getElementById('detailBookTitle');
    const avatarEl = document.getElementById('detailAvatar');
    const usernameEl = document.getElementById('detailUsername');
    const postTimeEl = document.getElementById('detailPostTime');
    const thoughtsEl = document.getElementById('detailThoughts');
    const tagsEl = document.getElementById('detailTags');
    const userReflectionEl = document.querySelector('.user-reflection');
    const postImageWrap = document.getElementById('detailPostImageWrap');
    const postImageEl = document.getElementById('detailPostImage') as HTMLImageElement | null;
    const bookRefEl = document.getElementById('detailBookRef');
    const bookCoverEl = document.getElementById('detailBookCover') as HTMLImageElement | null;
    const bookCardTitleEl = document.getElementById('detailBookCardTitle');
    const bookCardAuthorEl = document.getElementById('detailBookCardAuthor');
    const bookCardPublisherEl = document.getElementById('detailBookCardPublisher');
    const bookLinkEl = document.getElementById('detailBookLink') as HTMLAnchorElement | null;

    if (quoteEl) {
        quoteEl.textContent = `"${item.quote}"`;
        quoteEl.setAttribute('data-sentence-id', String(item.id));
    }
    if (authorNameEl) authorNameEl.textContent = `— ${item.book.author || '-'}`;
    if (bookTitleEl) bookTitleEl.textContent = item.book.title || '-';
    if (avatarEl) {
        const avatar = item.author.avatar || DEFAULT_IMAGE;
        avatarEl.innerHTML = `<img src="${escapeHtml(avatar)}" alt="${escapeHtml(item.author.name || '@user')}">`;
        avatarEl.style.cursor = 'pointer';
        avatarEl.addEventListener('click', () => {
            openFollowInfo(item);
        });
        const avatarImg = avatarEl.querySelector('img') as HTMLImageElement | null;
        if (avatarImg) {
            avatarImg.onerror = () => {
                avatarImg.src = DEFAULT_IMAGE;
            };
        }
    }
    if (usernameEl) {
        usernameEl.textContent = item.author.name || '@user';
        usernameEl.style.cursor = 'pointer';
        usernameEl.addEventListener('click', () => {
            openFollowInfo(item);
        });
    }
    if (postTimeEl) postTimeEl.textContent = formatDateText(item.created_at, item.date_text);
    if (thoughtsEl) thoughtsEl.textContent = item.thoughts && item.thoughts.trim() ? item.thoughts : '작성된 감상이 없습니다.';

    if (tagsEl) {
        if (!item.tags.length) {
            tagsEl.innerHTML = '<span class="tag">#문장</span>';
        } else {
            tagsEl.innerHTML = item.tags
                .map((tag) => `<span class="tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</span>`)
                .join('');
            tagsEl.querySelectorAll('.tag').forEach((tagEl) => {
                tagEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const tag = (tagEl as HTMLElement).getAttribute('data-tag');
                    if (!tag) return;
                    window.location.href = `/sentence-sns.html?tag=${encodeURIComponent(tag)}`;
                });
            });
        }
    }

    if (postImageWrap && postImageEl) {
        if (item.image_url) {
            postImageWrap.style.display = 'block';
            userReflectionEl?.classList.add('has-image');
            postImageEl.src = item.image_url;
            postImageEl.onerror = () => {
                postImageWrap.style.display = 'none';
                userReflectionEl?.classList.remove('has-image');
            };
        } else {
            postImageWrap.style.display = 'none';
            userReflectionEl?.classList.remove('has-image');
        }
    }

    const cover = item.book.cover_image || DEFAULT_IMAGE;
    if (bookRefEl) {
        bookRefEl.setAttribute('data-book-id', String(item.book.id));
        bookRefEl.addEventListener('click', () => {
            window.location.href = `/book-detail.html?id=${item.book.id}`;
        });
    }
    if (bookCoverEl) {
        bookCoverEl.src = cover;
        bookCoverEl.onerror = () => {
            bookCoverEl.src = DEFAULT_IMAGE;
        };
    }
    if (bookCardTitleEl) bookCardTitleEl.textContent = item.book.title;
    if (bookCardAuthorEl) bookCardAuthorEl.textContent = item.book.author;
    if (bookCardPublisherEl) bookCardPublisherEl.textContent = item.book.publisher || '-';
    if (bookLinkEl) bookLinkEl.href = `/book-detail.html?id=${item.book.id}`;

    renderAiInsight(item);
    bindLikeBookmarkButtons(item);
    bindShareButton(item.id);
}

async function fetchSentenceDetail(sentenceId: number): Promise<SentenceDetailResponse['data']> {
    const response = await fetch(`${API_BASE_URL}/sentences/${sentenceId}`, {
        headers: authHeaders(false),
    });
    const result: SentenceDetailResponse = await response.json();
    if (!response.ok || !result.success) {
        throw new Error('문장 상세 조회 실패');
    }
    return result.data;
}

async function initSentenceDetail(): Promise<void> {
    initSearch();

    if (!isAuthenticated()) {
        applyLoginBlurGuard({
            targets: ['.detail-container', '.related-sentences', '.detail-nav-actions'],
            overlayContainer: 'body',
            message: '문장 상세 페이지는 로그인 후 이용할 수 있습니다.',
            title: '접근 제한',
            fixedOverlay: true,
        });
        return;
    }

    bindCommentForm();

    const sentenceId = getSentenceIdFromQuery();
    if (!sentenceId) {
        alert('잘못된 접근입니다.');
        window.location.href = '/sentence-sns.html';
        return;
    }

    try {
        const data = await fetchSentenceDetail(sentenceId);
        renderDetail(data.item);
        renderRelated(data.related || []);
        const resolvedIsMine = Boolean(data.is_mine) || isMineByLocalUserInfo(data.item);
        await bindEditButton(resolvedIsMine);
        await bindDeleteButton(resolvedIsMine);
        await applyFollowStatus();
        commentOffset = 0;
        await loadComments(false);
    } catch (error) {
        console.error(error);
        alert('게시글을 불러오지 못했습니다.');
        window.location.href = '/sentence-sns.html';
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initSentenceDetail();
    });
} else {
    initSentenceDetail();
}
