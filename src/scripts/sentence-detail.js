var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const DEFAULT_IMAGE = '/src/images/default-profile.svg';
const COMMENTS_PAGE_SIZE = 8;
let currentSentenceId = 0;
let currentAuthorId = 0;
let commentOffset = 0;
let commentTotal = 0;
let currentSentenceItem = null;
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
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}
function requireLoginRedirect(message) {
    if (getToken())
        return true;
    if (confirm(`${message}\n로그인 페이지로 이동할까요?`)) {
        window.location.href = '/login.html';
    }
    return false;
}
function normalizeUserHandle(name) {
    return `@${(name || '')
        .trim()
        .replace(/\s+/g, '_')
        .toLowerCase()}`;
}
function isMineByLocalUserInfo(item) {
    var _a;
    const userInfoRaw = localStorage.getItem('userInfo');
    if (!userInfoRaw)
        return false;
    try {
        const userInfo = JSON.parse(userInfoRaw);
        const username = (userInfo.username || '').trim();
        if (!username)
            return false;
        return normalizeUserHandle(username) === (((_a = item.author) === null || _a === void 0 ? void 0 : _a.name) || '').toLowerCase();
    }
    catch (_b) {
        return false;
    }
}
function authHeaders(contentType = true) {
    const token = getToken();
    const headers = {};
    if (contentType)
        headers['Content-Type'] = 'application/json';
    if (token)
        headers.Authorization = `Bearer ${token}`;
    return headers;
}
function getSentenceIdFromQuery() {
    const raw = new URLSearchParams(window.location.search).get('id');
    if (!raw)
        return null;
    const id = Number(raw);
    if (!Number.isFinite(id) || id <= 0)
        return null;
    return id;
}
function formatDateText(isoDate, fallback) {
    if (!isoDate)
        return fallback;
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime()))
        return fallback;
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const mm = m < 10 ? `0${m}` : String(m);
    const dd = d < 10 ? `0${d}` : String(d);
    return `Curated on ${y}.${mm}.${dd}`;
}
function formatDateYmd(isoDate, fallback) {
    if (!isoDate)
        return fallback;
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime()))
        return fallback;
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const mm = m < 10 ? `0${m}` : String(m);
    const dd = d < 10 ? `0${d}` : String(d);
    return `${y}-${mm}-${dd}`;
}
function parseAiMetricScore(value) {
    if (typeof value === 'number' && Number.isFinite(value))
        return value;
    if (typeof value === 'string') {
        const numeric = Number.parseFloat(value.replace('%', '').trim());
        if (Number.isFinite(numeric))
            return numeric;
    }
    return null;
}
function renderAiInsight(item) {
    const aiInsightEl = document.getElementById('detailAiInsight');
    const aiTitleEl = document.getElementById('detailAiTitle');
    const aiDescriptionEl = document.getElementById('detailAiDescription');
    const aiMetricEl = document.getElementById('detailAiMetric');
    const aiMetricNameEl = document.getElementById('detailAiMetricName');
    const aiMetricValueEl = document.getElementById('detailAiMetricValue');
    const aiMetricFillEl = document.getElementById('detailAiMetricFill');
    if (!aiInsightEl || !aiTitleEl || !aiDescriptionEl || !aiMetricEl || !aiMetricNameEl || !aiMetricValueEl || !aiMetricFillEl) {
        return;
    }
    const ai = item.ai_analysis || null;
    const description = ((ai && ai.description) || '').trim();
    if (!description) {
        aiInsightEl.style.display = 'none';
        return;
    }
    aiInsightEl.style.display = 'block';
    aiTitleEl.textContent = ((ai && ai.title) || 'AI 분석').trim();
    aiDescriptionEl.textContent = description;
    const metricLabel = ((ai && ai.metric_label) || (ai && ai.metric && ai.metric.label) || '').trim();
    const rawMetricScore = (ai && ai.metric_score) != null
        ? ai.metric_score
        : (ai && ai.metric && ai.metric.score);
    const metricScore = parseAiMetricScore(rawMetricScore);
    if (metricLabel && metricScore !== null) {
        const clamped = Math.max(0, Math.min(100, metricScore));
        aiMetricEl.style.display = 'block';
        aiMetricNameEl.textContent = metricLabel;
        aiMetricValueEl.textContent = `${Math.round(clamped)}%`;
        aiMetricFillEl.style.width = `${clamped}%`;
    }
    else {
        aiMetricEl.style.display = 'none';
    }
}
function initSearch() {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput === null || searchInput === void 0 ? void 0 : searchInput.value.trim();
        if (!keyword)
            return;
        window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleSearch);
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter')
            handleSearch();
    });
}
function renderRelated(related) {
    const relatedGrid = document.getElementById('relatedGrid');
    const relatedHeaderTitle = document.getElementById('relatedHeaderTitle');
    const viewAllBtn = document.getElementById('relatedViewAllBtn');
    if (!relatedGrid || !relatedHeaderTitle)
        return;
    if (!related.length) {
        relatedHeaderTitle.textContent = 'RELATED SENTENCES';
        relatedGrid.innerHTML = '<p class="related-text">연관 문장이 없습니다.</p>';
        viewAllBtn === null || viewAllBtn === void 0 ? void 0 : viewAllBtn.addEventListener('click', () => {
            window.location.href = '/sentence-sns.html';
        });
        return;
    }
    relatedHeaderTitle.textContent = `MORE FROM ${related[0].author.name.toUpperCase()}`;
    relatedGrid.innerHTML = related
        .map((item) => `
            <article class="related-card" data-sentence-id="${item.id}">
                <p class="related-text">"${escapeHtml(item.quote)}"</p>
                <div class="related-card-bottom">
                    <p class="related-meta">${escapeHtml(item.book.author)} · ${escapeHtml(item.book.title)}</p>
                    <p class="related-date">${escapeHtml(formatDateYmd(item.created_at, item.date_text || ''))}</p>
                </div>
            </article>
        `)
        .join('');
    relatedGrid.querySelectorAll('.related-card').forEach((card) => {
        card.addEventListener('click', () => {
            const sentenceId = card.getAttribute('data-sentence-id');
            if (!sentenceId)
                return;
            window.location.href = `/sentence-detail.html?id=${sentenceId}`;
        });
    });
    viewAllBtn === null || viewAllBtn === void 0 ? void 0 : viewAllBtn.addEventListener('click', () => {
        window.location.href = '/sentence-sns.html';
    });
}
function updateCountAction(sentenceId, action, nextActive) {
    return __awaiter(this, void 0, void 0, function* () {
        const delta = nextActive ? 1 : -1;
        const response = yield fetch(`${API_BASE_URL}/sentences/${sentenceId}/${action}`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ delta }),
        });
        const result = yield response.json();
        if (!response.ok || !result.success)
            return null;
        return action === 'like' ? Number(result.data.likes) : Number(result.data.bookmarks);
    });
}
function bindLikeBookmarkButtons(item) {
    const likeBtn = document.querySelector('.like-btn');
    const bookmarkBtn = document.querySelector('.bookmark-btn');
    const likeCountEl = document.getElementById('likeCount');
    const bookmarkCountEl = document.getElementById('bookmarkCount');
    if (likeCountEl)
        likeCountEl.textContent = String(item.stats.likes);
    if (bookmarkCountEl)
        bookmarkCountEl.textContent = String(item.stats.bookmarks);
    likeBtn === null || likeBtn === void 0 ? void 0 : likeBtn.addEventListener('click', () => __awaiter(this, void 0, void 0, function* () {
        if (!requireLoginRedirect('좋아요는 로그인 후 이용할 수 있습니다.'))
            return;
        const nextActive = !likeBtn.classList.contains('active');
        const nextCount = yield updateCountAction(item.id, 'like', nextActive);
        if (nextCount === null)
            return;
        likeBtn.classList.toggle('active', nextActive);
        if (likeCountEl)
            likeCountEl.textContent = String(nextCount);
    }));
    bookmarkBtn === null || bookmarkBtn === void 0 ? void 0 : bookmarkBtn.addEventListener('click', () => __awaiter(this, void 0, void 0, function* () {
        if (!requireLoginRedirect('저장은 로그인 후 이용할 수 있습니다.'))
            return;
        const nextActive = !bookmarkBtn.classList.contains('active');
        const nextCount = yield updateCountAction(item.id, 'bookmark', nextActive);
        if (nextCount === null)
            return;
        bookmarkBtn.classList.toggle('active', nextActive);
        if (bookmarkCountEl)
            bookmarkCountEl.textContent = String(nextCount);
    }));
}
function bindShareButton(sentenceId) {
    const shareBtn = document.querySelector('.share-btn');
    shareBtn === null || shareBtn === void 0 ? void 0 : shareBtn.addEventListener('click', () => __awaiter(this, void 0, void 0, function* () {
        if (!requireLoginRedirect('공유는 로그인 후 이용할 수 있습니다.'))
            return;
        const shareUrl = `${window.location.origin}/sentence-detail.html?id=${sentenceId}`;
        try {
            yield fetch(`${API_BASE_URL}/sentences/${sentenceId}/share`, { method: 'POST' });
            if (navigator.share) {
                yield navigator.share({
                    title: '문장 공유',
                    text: '이 문장을 확인해보세요.',
                    url: shareUrl,
                });
            }
            else if (navigator.clipboard) {
                yield navigator.clipboard.writeText(shareUrl);
                alert('링크가 복사되었습니다.');
            }
        }
        catch (error) {
            console.error(error);
        }
    }));
}
function bindDeleteButton(isMine) {
    return __awaiter(this, void 0, void 0, function* () {
        const deleteBtn = document.getElementById('deletePostBtn');
        if (!deleteBtn)
            return;
        const canShow = isMine || Boolean(getToken());
        if (!canShow) {
            deleteBtn.style.display = 'none';
            return;
        }
        deleteBtn.style.display = 'inline-flex';
        deleteBtn.addEventListener('click', () => __awaiter(this, void 0, void 0, function* () {
            if (!confirm('이 게시글을 삭제하시겠습니까?'))
                return;
            const response = yield fetch(`${API_BASE_URL}/sentences/${currentSentenceId}`, {
                method: 'DELETE',
                headers: authHeaders(),
            });
            const result = yield response.json();
            if (!response.ok || !result.success) {
                alert(result.detail || '게시글 삭제에 실패했습니다.');
                return;
            }
            alert('게시글이 삭제되었습니다.');
            window.location.href = '/sentence-sns.html';
        }));
    });
}
function bindEditButton(isMine) {
    return __awaiter(this, void 0, void 0, function* () {
        const editBtn = document.getElementById('editPostBtn');
        if (!editBtn)
            return;
        const canShow = isMine;
        if (!canShow) {
            editBtn.style.display = 'none';
            return;
        }
        editBtn.style.display = 'inline-flex';
        editBtn.addEventListener('click', () => {
            if (!currentSentenceId)
                return;
            window.location.href = `/sentence-write.html?editId=${currentSentenceId}`;
        });
    });
}
function applyFollowStatus() {
    return __awaiter(this, void 0, void 0, function* () {
        const followBtn = document.getElementById('followAuthorBtn');
        if (!followBtn)
            return;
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
        const statusResponse = yield fetch(`${API_BASE_URL}/sentences/users/${currentAuthorId}/follow-status`, {
            headers: authHeaders(false),
        });
        const statusResult = yield statusResponse.json();
        if (!statusResponse.ok || !statusResult.success) {
            followBtn.style.display = 'none';
            return;
        }
        if (statusResult.data.self) {
            followBtn.style.display = 'none';
            return;
        }
        const setText = (following) => {
            followBtn.textContent = following ? '팔로잉' : '팔로우';
            followBtn.classList.toggle('active', following);
        };
        setText(Boolean(statusResult.data.following));
        followBtn.onclick = () => __awaiter(this, void 0, void 0, function* () {
            const response = yield fetch(`${API_BASE_URL}/sentences/users/${currentAuthorId}/follow`, {
                method: 'POST',
                headers: authHeaders(false),
            });
            const result = yield response.json();
            if (!response.ok || !result.success) {
                alert(result.detail || '팔로우 처리에 실패했습니다.');
                return;
            }
            setText(Boolean(result.data.following));
        });
    });
}
function renderCommentCount(total) {
    const commentCountBadge = document.getElementById('commentCountBadge');
    if (commentCountBadge) {
        commentCountBadge.textContent = `(${total})`;
    }
}
function renderComments(items, append) {
    const commentsList = document.getElementById('commentsList');
    if (!commentsList)
        return;
    if (!append)
        commentsList.innerHTML = '';
    if (!append && !items.length) {
        commentsList.innerHTML = '<p class="comment-text">아직 댓글이 없습니다.</p>';
        return;
    }
    commentsList.insertAdjacentHTML('beforeend', items
        .map((item) => `
                <div class="comment-item">
                    <img src="${escapeHtml(item.author.avatar || DEFAULT_IMAGE)}" class="comment-avatar" alt="user">
                    <div class="comment-content">
                        <p class="comment-username">${escapeHtml(item.author.name)}</p>
                        <p class="comment-body">${escapeHtml(item.content)}</p>
                        <div class="comment-meta-row">
                            <p class="comment-date">${escapeHtml(item.date_text)}</p>
                            ${item.is_mine
            ? `<button type="button" class="comment-delete-btn" data-comment-id="${item.id}">삭제</button>`
            : ''}
                        </div>
                    </div>
                </div>
            `)
        .join(''));
}
function deleteComment(commentId) {
    return __awaiter(this, void 0, void 0, function* () {
        const response = yield fetch(`${API_BASE_URL}/sentences/${currentSentenceId}/comments/${commentId}`, {
            method: 'DELETE',
            headers: authHeaders(false),
        });
        const result = yield response.json();
        if (!response.ok || !result.success) {
            alert(result.detail || '댓글 삭제에 실패했습니다.');
            return false;
        }
        return true;
    });
}
function updateLoadMoreVisibility() {
    const btn = document.getElementById('loadMoreCommentsBtn');
    if (!btn)
        return;
    btn.style.display = commentOffset < commentTotal ? 'block' : 'none';
}
function loadComments(append) {
    return __awaiter(this, void 0, void 0, function* () {
        const params = new URLSearchParams();
        params.set('limit', String(COMMENTS_PAGE_SIZE));
        params.set('offset', String(commentOffset));
        const response = yield fetch(`${API_BASE_URL}/sentences/${currentSentenceId}/comments?${params.toString()}`, {
            headers: authHeaders(false),
        });
        const result = yield response.json();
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
    });
}
function bindCommentForm() {
    const form = document.getElementById('commentForm');
    const commentInput = document.getElementById('commentText');
    const commentCount = document.getElementById('commentCount');
    const loadMoreBtn = document.getElementById('loadMoreCommentsBtn');
    const commentsList = document.getElementById('commentsList');
    commentInput === null || commentInput === void 0 ? void 0 : commentInput.addEventListener('input', () => {
        if (commentCount)
            commentCount.textContent = String(commentInput.value.length);
    });
    form === null || form === void 0 ? void 0 : form.addEventListener('submit', (e) => __awaiter(this, void 0, void 0, function* () {
        e.preventDefault();
        const token = getToken();
        if (!token) {
            alert('로그인 후 댓글을 작성할 수 있습니다.');
            window.location.href = '/login.html';
            return;
        }
        const content = ((commentInput === null || commentInput === void 0 ? void 0 : commentInput.value) || '').trim();
        if (!content)
            return;
        const response = yield fetch(`${API_BASE_URL}/sentences/${currentSentenceId}/comments`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ content }),
        });
        const result = yield response.json();
        if (!response.ok || !result.success) {
            alert(result.detail || '댓글 작성 실패');
            return;
        }
        if (commentInput)
            commentInput.value = '';
        if (commentCount)
            commentCount.textContent = '0';
        commentOffset = 0;
        yield loadComments(false);
    }));
    loadMoreBtn === null || loadMoreBtn === void 0 ? void 0 : loadMoreBtn.addEventListener('click', () => __awaiter(this, void 0, void 0, function* () {
        yield loadComments(true);
    }));
    commentsList === null || commentsList === void 0 ? void 0 : commentsList.addEventListener('click', (e) => __awaiter(this, void 0, void 0, function* () {
        const target = e.target;
        const deleteBtn = target.closest('.comment-delete-btn');
        if (!deleteBtn)
            return;
        const commentId = Number(deleteBtn.getAttribute('data-comment-id') || '0');
        if (!Number.isFinite(commentId) || commentId <= 0)
            return;
        if (!confirm('댓글을 삭제하시겠습니까?'))
            return;
        const ok = yield deleteComment(commentId);
        if (!ok)
            return;
        commentOffset = 0;
        yield loadComments(false);
    }));
}
function renderDetail(item) {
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
    const postImageEl = document.getElementById('detailPostImage');
    const bookRefEl = document.getElementById('detailBookRef');
    const bookCoverEl = document.getElementById('detailBookCover');
    const bookCardTitleEl = document.getElementById('detailBookCardTitle');
    const bookCardAuthorEl = document.getElementById('detailBookCardAuthor');
    const bookCardPublisherEl = document.getElementById('detailBookCardPublisher');
    const bookLinkEl = document.getElementById('detailBookLink');
    if (quoteEl) {
        quoteEl.textContent = `"${item.quote}"`;
        quoteEl.setAttribute('data-sentence-id', String(item.id));
    }
    if (authorNameEl)
        authorNameEl.textContent = `— ${item.book.author || '-'}`;
    if (bookTitleEl)
        bookTitleEl.textContent = item.book.title || '-';
    if (avatarEl) {
        const avatar = item.author.avatar || DEFAULT_IMAGE;
        avatarEl.innerHTML = `<img src="${escapeHtml(avatar)}" alt="${escapeHtml(item.author.name || '@user')}">`;
        const avatarImg = avatarEl.querySelector('img');
        if (avatarImg) {
            avatarImg.onerror = () => {
                avatarImg.src = DEFAULT_IMAGE;
            };
        }
    }
    if (usernameEl)
        usernameEl.textContent = item.author.name || '@user';
    if (postTimeEl)
        postTimeEl.textContent = formatDateText(item.created_at, item.date_text);
    if (thoughtsEl)
        thoughtsEl.textContent = item.thoughts && item.thoughts.trim() ? item.thoughts : '작성된 감상이 없습니다.';
    if (tagsEl) {
        if (!item.tags.length) {
            tagsEl.innerHTML = '<span class="tag">#문장</span>';
        }
        else {
            tagsEl.innerHTML = item.tags
                .map((tag) => `<span class="tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</span>`)
                .join('');
            tagsEl.querySelectorAll('.tag').forEach((tagEl) => {
                tagEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const tag = tagEl.getAttribute('data-tag');
                    if (!tag)
                        return;
                    window.location.href = `/sentence-sns.html?tag=${encodeURIComponent(tag)}`;
                });
            });
        }
    }
    if (postImageWrap && postImageEl) {
        if (item.image_url) {
            postImageWrap.style.display = 'block';
            userReflectionEl === null || userReflectionEl === void 0 ? void 0 : userReflectionEl.classList.add('has-image');
            postImageEl.src = item.image_url;
            postImageEl.onerror = () => {
                postImageWrap.style.display = 'none';
                userReflectionEl === null || userReflectionEl === void 0 ? void 0 : userReflectionEl.classList.remove('has-image');
            };
        }
        else {
            postImageWrap.style.display = 'none';
            userReflectionEl === null || userReflectionEl === void 0 ? void 0 : userReflectionEl.classList.remove('has-image');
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
    if (bookCardTitleEl)
        bookCardTitleEl.textContent = item.book.title;
    if (bookCardAuthorEl)
        bookCardAuthorEl.textContent = item.book.author;
    if (bookCardPublisherEl)
        bookCardPublisherEl.textContent = item.book.publisher || '-';
    if (bookLinkEl)
        bookLinkEl.href = `/book-detail.html?id=${item.book.id}`;
    renderAiInsight(item);
    bindLikeBookmarkButtons(item);
    bindShareButton(item.id);
}
function fetchSentenceDetail(sentenceId) {
    return __awaiter(this, void 0, void 0, function* () {
        const response = yield fetch(`${API_BASE_URL}/sentences/${sentenceId}`, {
            headers: authHeaders(false),
        });
        const result = yield response.json();
        if (!response.ok || !result.success) {
            throw new Error('문장 상세 조회 실패');
        }
        return result.data;
    });
}
function initSentenceDetail() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!requireLoginRedirect('게시글 보기는 로그인 후 이용할 수 있습니다.'))
            return;
        initSearch();
        bindCommentForm();
        const sentenceId = getSentenceIdFromQuery();
        if (!sentenceId) {
            alert('잘못된 접근입니다.');
            window.location.href = '/sentence-sns.html';
            return;
        }
        try {
            const data = yield fetchSentenceDetail(sentenceId);
            renderDetail(data.item);
            renderRelated(data.related || []);
            const resolvedIsMine = Boolean(data.is_mine) || isMineByLocalUserInfo(data.item);
            yield bindEditButton(resolvedIsMine);
            yield bindDeleteButton(resolvedIsMine);
            yield applyFollowStatus();
            commentOffset = 0;
            yield loadComments(false);
        }
        catch (error) {
            console.error(error);
            alert('게시글을 불러오지 못했습니다.');
            window.location.href = '/sentence-sns.html';
        }
    });
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initSentenceDetail();
    });
}
else {
    initSentenceDetail();
}
export {};
