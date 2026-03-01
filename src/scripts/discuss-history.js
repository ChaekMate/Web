const DISCUSS_HISTORY_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const ACCESS_TOKEN_KEY = 'access_token';
const TOKEN_FALLBACK_KEY = 'token';
const DISCUSS_HISTORY_DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const detailCache = new Map();
let historyItems = [];
let selectedDiscussionId = null;
function escapeHtml(value) {
    return String(value !== null && value !== void 0 ? value : '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function truncateText(value, maxLength = 100) {
    if (!value)
        return '';
    if (value.length <= maxLength)
        return value;
    return `${value.slice(0, maxLength)}...`;
}
function formatDate(value) {
    if (!value)
        return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
        return '-';
    const year = date.getFullYear();
    const month = (`0${date.getMonth() + 1}`).slice(-2);
    const day = (`0${date.getDate()}`).slice(-2);
    const hour = (`0${date.getHours()}`).slice(-2);
    const minute = (`0${date.getMinutes()}`).slice(-2);
    return `${year}.${month}.${day} ${hour}:${minute}`;
}
function getCurrentPathWithQuery() {
    return `${window.location.pathname}${window.location.search}`;
}
function getLoginRedirectUrl() {
    return `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
}
function getAccessToken() {
    const raw = localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(TOKEN_FALLBACK_KEY);
    if (!raw)
        return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return token || null;
}
function getUserProfileImageUrl() {
    try {
        const raw = localStorage.getItem('userInfo');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed.profileImage && parsed.profileImage.trim()) {
                return parsed.profileImage.trim();
            }
        }
    }
    catch (_a) {
        // no-op
    }
    const headerProfileImage = document.querySelector('#user-profile-area .profile-image-wrapper img');
    if (headerProfileImage === null || headerProfileImage === void 0 ? void 0 : headerProfileImage.src) {
        return headerProfileImage.src;
    }
    return DISCUSS_HISTORY_DEFAULT_PROFILE_IMAGE;
}
function setHistoryCount(count) {
    const el = document.getElementById('historyCount');
    if (!el)
        return;
    el.textContent = `${count}건`;
}
function getDiscussionListEl() {
    return document.getElementById('discussionHistoryList');
}
function renderListLoading(message) {
    const listEl = getDiscussionListEl();
    if (!listEl)
        return;
    listEl.innerHTML = `<article class="history-empty">${escapeHtml(message)}</article>`;
}
function renderListEmpty(message) {
    const listEl = getDiscussionListEl();
    if (!listEl)
        return;
    listEl.innerHTML = `<article class="history-empty">${escapeHtml(message)}</article>`;
}
async function fetchDiscussionHistoryList(token) {
    const response = await fetch(`${DISCUSS_HISTORY_API_BASE_URL}/recommendations/discuss/history?limit=100&offset=0`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });
    if (response.status === 401)
        throw new Error('LOGIN_REQUIRED');
    if (!response.ok)
        throw new Error('HISTORY_LIST_FAILED');
    const payload = (await response.json());
    if (!(payload === null || payload === void 0 ? void 0 : payload.success) || !Array.isArray(payload.data)) {
        throw new Error('HISTORY_LIST_INVALID');
    }
    return payload.data;
}
async function fetchDiscussionHistoryDetail(token, discussionId) {
    const response = await fetch(`${DISCUSS_HISTORY_API_BASE_URL}/recommendations/discuss/history/${encodeURIComponent(discussionId)}`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });
    if (response.status === 401)
        throw new Error('LOGIN_REQUIRED');
    if (response.status === 404)
        throw new Error('DISCUSSION_NOT_FOUND');
    if (!response.ok)
        throw new Error('HISTORY_DETAIL_FAILED');
    const payload = (await response.json());
    if (!(payload === null || payload === void 0 ? void 0 : payload.success) || !(payload === null || payload === void 0 ? void 0 : payload.data))
        throw new Error('HISTORY_DETAIL_INVALID');
    return payload;
}
async function deleteDiscussionHistory(token, discussionId) {
    const response = await fetch(`${DISCUSS_HISTORY_API_BASE_URL}/recommendations/discuss/history/${encodeURIComponent(discussionId)}`, {
        method: 'DELETE',
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });
    if (response.status === 401)
        throw new Error('LOGIN_REQUIRED');
    if (response.status === 404)
        return false;
    if (!response.ok)
        throw new Error('DISCUSSION_DELETE_FAILED');
    return true;
}
function renderDiscussionHistoryList(items) {
    const listEl = getDiscussionListEl();
    if (!listEl)
        return;
    if (!items.length) {
        renderListEmpty('저장된 토론 기록이 없습니다.');
        return;
    }
    listEl.innerHTML = items.map((item) => {
        var _a;
        const title = ((_a = item.book) === null || _a === void 0 ? void 0 : _a.title) || `토론 #${item.discussion_id.slice(0, 8)}`;
        const preview = item.last_user_message || item.last_assistant_message || '대화 내용 없음';
        const activeClass = selectedDiscussionId === item.discussion_id ? ' active' : '';
        return `
      <article class="discussion-record-card${activeClass}" data-discussion-id="${escapeHtml(item.discussion_id)}">
        <button class="record-delete-btn" data-discussion-id="${escapeHtml(item.discussion_id)}" type="button">삭제</button>
        <p class="record-title">${escapeHtml(title)}</p>
        <p class="record-topic">${escapeHtml(item.topic || '주제 없음')}</p>
        <p class="record-preview">${escapeHtml(truncateText(preview))}</p>
        <p class="record-meta">${escapeHtml(formatDate(item.updated_at || item.created_at))}</p>
      </article>
    `;
    }).join('');
    const cards = listEl.querySelectorAll('.discussion-record-card');
    cards.forEach((node) => {
        const card = node;
        card.addEventListener('click', (event) => {
            const target = event.target;
            if (!target)
                return;
            if (target.closest('button'))
                return;
            const discussionId = card.dataset.discussionId || '';
            if (!discussionId)
                return;
            void selectDiscussion(discussionId);
        });
    });
    const deleteBtns = listEl.querySelectorAll('.record-delete-btn');
    deleteBtns.forEach((node) => {
        const btn = node;
        btn.addEventListener('click', (event) => {
            event.stopPropagation();
            const discussionId = btn.dataset.discussionId || '';
            if (!discussionId)
                return;
            void onDeleteDiscussion(discussionId);
        });
    });
}
function setDetailVisible(hasDetail) {
    const emptyEl = document.getElementById('historyDetailEmpty');
    const contentEl = document.getElementById('historyDetailContent');
    const continueBtn = document.getElementById('continueDiscussBtn');
    const deleteBtn = document.getElementById('deleteDiscussionBtn');
    if (emptyEl)
        emptyEl.hidden = hasDetail;
    if (contentEl)
        contentEl.hidden = !hasDetail;
    if (continueBtn)
        continueBtn.disabled = !hasDetail;
    if (deleteBtn)
        deleteBtn.disabled = !hasDetail;
}
function resetDetailState(message = '좌측에서 토론 기록을 선택하면 대화 내용이 표시됩니다.') {
    const detailEmptyText = document.querySelector('#historyDetailEmpty p');
    if (detailEmptyText)
        detailEmptyText.textContent = message;
    const coverEl = document.getElementById('detailBookCover');
    const titleEl = document.getElementById('detailBookTitle');
    const authorEl = document.getElementById('detailBookAuthor');
    const topicEl = document.getElementById('detailTopic');
    const updatedEl = document.getElementById('detailUpdatedAt');
    const chatBox = document.getElementById('historyChatMessages');
    if (coverEl)
        coverEl.src = DISCUSS_HISTORY_DEFAULT_PROFILE_IMAGE;
    if (titleEl)
        titleEl.textContent = '-';
    if (authorEl)
        authorEl.textContent = '-';
    if (topicEl)
        topicEl.textContent = '-';
    if (updatedEl)
        updatedEl.textContent = '-';
    if (chatBox)
        chatBox.innerHTML = '';
    setDetailVisible(false);
}
function renderHistoryMessages(turns) {
    const box = document.getElementById('historyChatMessages');
    if (!box)
        return;
    if (!Array.isArray(turns) || turns.length === 0) {
        box.innerHTML = '<article class="history-chat-empty">저장된 토론 메시지가 없습니다.</article>';
        return;
    }
    const userProfileImage = getUserProfileImageUrl();
    box.innerHTML = turns.map((turn) => {
        const user = String(turn.user || '').trim();
        const assistant = String(turn.assistant || '').trim();
        return `
      ${user ? `
        <article class="history-message user">
          <div class="history-avatar user">
            <img src="${escapeHtml(userProfileImage)}" alt="내 프로필 이미지" onerror="this.src='${DISCUSS_HISTORY_DEFAULT_PROFILE_IMAGE}'">
          </div>
          <p class="history-bubble">${escapeHtml(user)}</p>
        </article>
      ` : ''}
      ${assistant ? `
        <article class="history-message ai">
          <div class="history-avatar ai">🤖</div>
          <p class="history-bubble">${escapeHtml(assistant)}</p>
        </article>
      ` : ''}
    `;
    }).join('');
}
function renderDiscussionDetail(detail) {
    const item = detail.data;
    const book = item.book;
    const coverEl = document.getElementById('detailBookCover');
    const titleEl = document.getElementById('detailBookTitle');
    const authorEl = document.getElementById('detailBookAuthor');
    const topicEl = document.getElementById('detailTopic');
    const updatedEl = document.getElementById('detailUpdatedAt');
    if (coverEl) {
        coverEl.src = ((book === null || book === void 0 ? void 0 : book.cover_image) || '').trim() || DISCUSS_HISTORY_DEFAULT_PROFILE_IMAGE;
        coverEl.onerror = () => {
            coverEl.src = DISCUSS_HISTORY_DEFAULT_PROFILE_IMAGE;
        };
    }
    if (titleEl)
        titleEl.textContent = (book === null || book === void 0 ? void 0 : book.title) || `도서 #${item.book_id}`;
    if (authorEl)
        authorEl.textContent = (book === null || book === void 0 ? void 0 : book.author) || '저자 미상';
    if (topicEl)
        topicEl.textContent = item.topic || '토론 주제 없음';
    if (updatedEl)
        updatedEl.textContent = `최근 업데이트: ${formatDate(item.updated_at || item.created_at)}`;
    renderHistoryMessages(detail.conversation_history || []);
    setDetailVisible(true);
}
async function selectDiscussion(discussionId) {
    var _a;
    const token = getAccessToken();
    if (!token)
        return;
    selectedDiscussionId = discussionId;
    renderDiscussionHistoryList(historyItems);
    try {
        let detail = detailCache.get(discussionId);
        if (!detail) {
            detail = await fetchDiscussionHistoryDetail(token, discussionId);
            detailCache.set(discussionId, detail);
        }
        renderDiscussionDetail(detail);
    }
    catch (error) {
        console.error('토론 기록 상세 조회 실패:', error);
        if (error instanceof Error && error.message === 'DISCUSSION_NOT_FOUND') {
            historyItems = historyItems.filter((item) => item.discussion_id !== discussionId);
            selectedDiscussionId = ((_a = historyItems[0]) === null || _a === void 0 ? void 0 : _a.discussion_id) || null;
            setHistoryCount(historyItems.length);
            renderDiscussionHistoryList(historyItems);
            if (selectedDiscussionId) {
                await selectDiscussion(selectedDiscussionId);
            }
            else {
                setDetailVisible(false);
            }
            return;
        }
        window.alert('토론 기록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
    }
}
async function onDeleteDiscussion(discussionId) {
    var _a;
    const token = getAccessToken();
    if (!token)
        return;
    try {
        // 확인 팝업 없이 즉시 삭제 시도
        await deleteDiscussionHistory(token, discussionId);
        detailCache.delete(discussionId);
        historyItems = historyItems.filter((item) => item.discussion_id !== discussionId);
        if (selectedDiscussionId === discussionId) {
            selectedDiscussionId = ((_a = historyItems[0]) === null || _a === void 0 ? void 0 : _a.discussion_id) || null;
        }
        setHistoryCount(historyItems.length);
        renderDiscussionHistoryList(historyItems);
        if (selectedDiscussionId) {
            await selectDiscussion(selectedDiscussionId);
        }
        else {
            resetDetailState('저장된 토론 기록이 없습니다.');
            renderListEmpty('저장된 토론 기록이 없습니다.');
        }
    }
    catch (error) {
        console.error('토론 기록 삭제 실패:', error);
        if (error instanceof Error && error.message === 'LOGIN_REQUIRED') {
            window.location.href = getLoginRedirectUrl();
            return;
        }
    }
}
async function loadDiscussionHistories() {
    var _a;
    const token = getAccessToken();
    if (!token) {
        selectedDiscussionId = null;
        resetDetailState('로그인 후 토론 기록을 확인할 수 있습니다.');
        renderListEmpty('로그인 후 토론 기록을 확인할 수 있습니다.');
        const shouldMove = window.confirm('로그인 페이지로 이동할까요?');
        if (shouldMove) {
            window.location.href = getLoginRedirectUrl();
        }
        return;
    }
    detailCache.clear();
    renderListLoading('토론 기록을 불러오는 중입니다...');
    try {
        historyItems = await fetchDiscussionHistoryList(token);
        setHistoryCount(historyItems.length);
        selectedDiscussionId = ((_a = historyItems[0]) === null || _a === void 0 ? void 0 : _a.discussion_id) || null;
        renderDiscussionHistoryList(historyItems);
        if (selectedDiscussionId) {
            await selectDiscussion(selectedDiscussionId);
        }
        else {
            resetDetailState('저장된 토론 기록이 없습니다.');
            renderListEmpty('저장된 토론 기록이 없습니다.');
        }
    }
    catch (error) {
        console.error('토론 기록 조회 실패:', error);
        if (error instanceof Error && error.message === 'LOGIN_REQUIRED') {
            selectedDiscussionId = null;
            resetDetailState('로그인 세션이 만료되었습니다. 다시 로그인해주세요.');
            renderListEmpty('로그인 세션이 만료되었습니다. 다시 로그인해주세요.');
            return;
        }
        selectedDiscussionId = null;
        resetDetailState('토론 기록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
        renderListEmpty('토론 기록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
    }
}
function openSelectedDiscussion() {
    var _a, _b;
    if (!selectedDiscussionId)
        return;
    const detail = detailCache.get(selectedDiscussionId);
    const bookId = (_a = detail === null || detail === void 0 ? void 0 : detail.data) === null || _a === void 0 ? void 0 : _a.book_id;
    const topic = ((_b = detail === null || detail === void 0 ? void 0 : detail.data) === null || _b === void 0 ? void 0 : _b.topic) || '';
    const params = new URLSearchParams();
    params.set('discussion_id', selectedDiscussionId);
    if (bookId)
        params.set('book_id', String(bookId));
    if (topic)
        params.set('topic', topic);
    window.location.href = `/discuss.html?${params.toString()}`;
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
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter')
            handleSearch();
    });
}
function initToolbarActions() {
    const refreshBtn = document.getElementById('refreshHistoryBtn');
    const continueBtn = document.getElementById('continueDiscussBtn');
    const deleteBtn = document.getElementById('deleteDiscussionBtn');
    refreshBtn === null || refreshBtn === void 0 ? void 0 : refreshBtn.addEventListener('click', () => {
        void loadDiscussionHistories();
    });
    continueBtn === null || continueBtn === void 0 ? void 0 : continueBtn.addEventListener('click', () => {
        openSelectedDiscussion();
    });
    deleteBtn === null || deleteBtn === void 0 ? void 0 : deleteBtn.addEventListener('click', () => {
        if (!selectedDiscussionId)
            return;
        void onDeleteDiscussion(selectedDiscussionId);
    });
}
async function initDiscussHistoryPage() {
    initSearch();
    initToolbarActions();
    resetDetailState();
    await loadDiscussionHistories();
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        void initDiscussHistoryPage();
    });
}
else {
    void initDiscussHistoryPage();
}
export {};
