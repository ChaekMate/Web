const MANAGER_API_BASE_URL = 'http://localhost:8000';
const MANAGER_PAGE_SIZE = 10;
const MANAGER_PAGE_GROUP_SIZE = 5;
const MANAGER_EVENT_KEY = 'manager_inquiry_events';
const managerState = {
    mode: 'inquiries',
    page: 1,
    status: 'all',
    search: '',
    total: 0,
    inquiries: [],
    betaSurveys: [],
    selectedId: null,
};
function getAccessToken() {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw)
        return null;
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}
function getAuthHeaders() {
    const token = getAccessToken();
    if (!token)
        return { 'Content-Type': 'application/json' };
    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
    };
}
function showToast(message, isError = false) {
    const toast = document.createElement('div');
    toast.className = `toast${isError ? ' error' : ''}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 200);
    }, 2200);
}
function formatDate(isoString) {
    if (!isoString)
        return '-';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime()))
        return isoString;
    return date.toLocaleString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}
function escapeHtml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function getCategoryLabel(category) {
    const map = {
        ai: 'AI 기능',
        purchase: '도서 구매',
        sns: '문장 SNS',
        account: '계정',
        bug: '오류 신고',
        suggestion: '제안/제휴',
        etc: '기타',
    };
    return map[category] || category;
}
function getUsageLevelLabel(level) {
    const map = {
        daily: '매일 사용',
        weekly: '주간 3회 이상',
        first: '처음 사용',
    };
    return map[level] || level;
}
function setStatusMessage(message, isError = false) {
    const el = document.getElementById('managerStatusMessage');
    if (!el)
        return;
    el.textContent = message;
    el.style.color = isError ? '#bd1f2d' : '#444';
}
async function fetchCurrentUser() {
    const token = getAccessToken();
    if (!token)
        return null;
    const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/auth/me`, {
        headers: getAuthHeaders(),
    });
    if (!response.ok)
        return null;
    return response.json();
}
function renderAuthRequired(message) {
    const managerContent = document.getElementById('managerContent');
    if (!managerContent)
        return;
    managerContent.innerHTML = `
    <div class="manager-list-panel" style="grid-column: 1 / -1;">
      <h2>접근 제한</h2>
      <p style="margin-top: 8px; color: #555; line-height: 1.6;">${message}</p>
      <div style="margin-top: 16px;">
        <a href="/login.html?redirect=${encodeURIComponent(window.location.pathname)}" class="primary-btn" style="display: inline-flex; align-items: center; text-decoration: none;">로그인 페이지로 이동</a>
      </div>
    </div>
  `;
}
function syncManagerLabels() {
    const pageTitle = document.getElementById('managerPageTitle');
    const pageDescription = document.getElementById('managerPageDescription');
    const listTitle = document.getElementById('managerListTitle');
    const detailTitle = document.getElementById('managerDetailTitle');
    const statLabelTotal = document.getElementById('statLabelTotal');
    const statLabelSecondary = document.getElementById('statLabelSecondary');
    const statLabelTertiary = document.getElementById('statLabelTertiary');
    const statLabelQuaternary = document.getElementById('statLabelQuaternary');
    const statusFilter = document.getElementById('statusFilter');
    const searchInput = document.getElementById('managerSearchInput');
    if (managerState.mode === 'inquiries') {
        if (pageTitle)
            pageTitle.textContent = '운영 관리자 페이지';
        if (pageDescription)
            pageDescription.textContent = '문의와 베타 설문 응답을 확인하고 운영 상태를 점검합니다.';
        if (listTitle)
            listTitle.textContent = '문의 목록';
        if (detailTitle)
            detailTitle.textContent = '문의 상세';
        if (statLabelTotal)
            statLabelTotal.textContent = '전체 문의';
        if (statLabelSecondary)
            statLabelSecondary.textContent = '답변 대기';
        if (statLabelTertiary)
            statLabelTertiary.textContent = '답변 완료';
        if (statLabelQuaternary)
            statLabelQuaternary.textContent = '로컬 알림 큐';
        if (statusFilter)
            statusFilter.disabled = false;
        if (searchInput)
            searchInput.placeholder = '제목/내용/이메일 검색';
        return;
    }
    if (pageTitle)
        pageTitle.textContent = '베타 설문 관리자 페이지';
    if (pageDescription)
        pageDescription.textContent = '제출된 베타 설문 응답을 확인하고 참여 패턴을 점검합니다.';
    if (listTitle)
        listTitle.textContent = '베타 설문 목록';
    if (detailTitle)
        detailTitle.textContent = '베타 설문 상세';
    if (statLabelTotal)
        statLabelTotal.textContent = '전체 설문';
    if (statLabelSecondary)
        statLabelSecondary.textContent = '매일 사용';
    if (statLabelTertiary)
        statLabelTertiary.textContent = '주간 3회 이상';
    if (statLabelQuaternary)
        statLabelQuaternary.textContent = '처음 사용';
    if (statusFilter)
        statusFilter.disabled = true;
    if (searchInput)
        searchInput.placeholder = '닉네임/의견/이메일 검색';
}
async function loadStats() {
    try {
        const totalEl = document.getElementById('statTotal');
        const pendingEl = document.getElementById('statPending');
        const completedEl = document.getElementById('statCompleted');
        const queueEl = document.getElementById('statQueue');
        if (managerState.mode === 'beta-surveys') {
            const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/beta-surveys/admin/stats/summary`, {
                headers: getAuthHeaders(),
            });
            if (!response.ok)
                return;
            const stats = await response.json();
            if (totalEl)
                totalEl.textContent = String(stats.total || 0);
            if (pendingEl)
                pendingEl.textContent = String(stats.daily || 0);
            if (completedEl)
                completedEl.textContent = String(stats.weekly || 0);
            if (queueEl)
                queueEl.textContent = String(stats.first || 0);
            return;
        }
        const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/inquiries/admin/stats/summary`, {
            headers: getAuthHeaders(),
        });
        if (!response.ok)
            return;
        const stats = await response.json();
        if (totalEl)
            totalEl.textContent = String(stats.total || 0);
        if (pendingEl)
            pendingEl.textContent = String(stats.pending || 0);
        if (completedEl)
            completedEl.textContent = String(stats.completed || 0);
        loadLocalQueueStat();
    }
    catch (error) {
        console.error('통계 조회 실패:', error);
    }
}
function loadLocalQueueStat() {
    const queueEl = document.getElementById('statQueue');
    try {
        const raw = localStorage.getItem(MANAGER_EVENT_KEY);
        const list = raw ? JSON.parse(raw) : [];
        if (queueEl)
            queueEl.textContent = String(list.length);
    }
    catch {
        if (queueEl)
            queueEl.textContent = '0';
    }
}
async function fetchInquiriesFromApi(limit, skip) {
    const query = new URLSearchParams();
    query.set('skip', String(skip));
    query.set('limit', String(limit));
    if (managerState.status !== 'all')
        query.set('status_filter', managerState.status);
    const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/inquiries/admin?${query.toString()}`, {
        headers: getAuthHeaders(),
    });
    if (!response.ok) {
        const errorPayload = await response.json().catch(() => null);
        throw new Error((errorPayload === null || errorPayload === void 0 ? void 0 : errorPayload.detail) || '문의 목록 조회 실패');
    }
    return response.json();
}
async function fetchBetaSurveysFromApi(limit, skip) {
    const query = new URLSearchParams();
    query.set('skip', String(skip));
    query.set('limit', String(limit));
    const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/beta-surveys/admin?${query.toString()}`, {
        headers: getAuthHeaders(),
    });
    if (!response.ok) {
        const errorPayload = await response.json().catch(() => null);
        throw new Error((errorPayload === null || errorPayload === void 0 ? void 0 : errorPayload.detail) || '베타 설문 목록 조회 실패');
    }
    return response.json();
}
function applyClientFilterToInquiries(inquiries) {
    if (!managerState.search)
        return inquiries;
    const keyword = managerState.search.toLowerCase();
    return inquiries.filter((item) => {
        var _a, _b, _c;
        return ((_a = item.title) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes(keyword)) ||
            ((_b = item.content) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes(keyword)) ||
            ((_c = item.user_email) === null || _c === void 0 ? void 0 : _c.toLowerCase().includes(keyword));
    });
}
function applyClientFilterToSurveys(surveys) {
    if (!managerState.search)
        return surveys;
    const keyword = managerState.search.toLowerCase();
    return surveys.filter((item) => {
        var _a, _b, _c;
        return ((_a = item.nickname) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes(keyword)) ||
            ((_b = item.opinion) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes(keyword)) ||
            ((_c = item.user_email) === null || _c === void 0 ? void 0 : _c.toLowerCase().includes(keyword));
    });
}
async function loadEntries() {
    const statusMessage = managerState.mode === 'beta-surveys' ? '베타 설문 목록을 불러오는 중입니다...' : '문의 목록을 불러오는 중입니다...';
    setStatusMessage(statusMessage);
    try {
        let total = 0;
        if (managerState.mode === 'beta-surveys') {
            let surveys = [];
            if (managerState.search) {
                const data = await fetchBetaSurveysFromApi(100, 0);
                const filtered = applyClientFilterToSurveys(data.surveys || []);
                total = filtered.length;
                const start = (managerState.page - 1) * MANAGER_PAGE_SIZE;
                surveys = filtered.slice(start, start + MANAGER_PAGE_SIZE);
            }
            else {
                const skip = (managerState.page - 1) * MANAGER_PAGE_SIZE;
                const data = await fetchBetaSurveysFromApi(MANAGER_PAGE_SIZE, skip);
                surveys = data.surveys || [];
                total = data.total || 0;
            }
            managerState.betaSurveys = surveys;
            managerState.inquiries = [];
            managerState.total = total;
            if (!surveys.length) {
                managerState.selectedId = null;
            }
            else if (!managerState.selectedId || !surveys.some((item) => item.id === managerState.selectedId)) {
                managerState.selectedId = surveys[0].id;
            }
            renderSurveyList();
            renderSurveyDetail();
            renderPagination();
            setStatusMessage(`총 ${total}건의 베타 설문을 확인했습니다.`);
            return;
        }
        let inquiries = [];
        if (managerState.search) {
            const data = await fetchInquiriesFromApi(100, 0);
            const filtered = applyClientFilterToInquiries(data.inquiries || []);
            total = filtered.length;
            const start = (managerState.page - 1) * MANAGER_PAGE_SIZE;
            inquiries = filtered.slice(start, start + MANAGER_PAGE_SIZE);
        }
        else {
            const skip = (managerState.page - 1) * MANAGER_PAGE_SIZE;
            const data = await fetchInquiriesFromApi(MANAGER_PAGE_SIZE, skip);
            inquiries = data.inquiries || [];
            total = data.total || 0;
        }
        managerState.inquiries = inquiries;
        managerState.betaSurveys = [];
        managerState.total = total;
        if (!inquiries.length) {
            managerState.selectedId = null;
        }
        else if (!managerState.selectedId || !inquiries.some((item) => item.id === managerState.selectedId)) {
            managerState.selectedId = inquiries[0].id;
        }
        renderInquiryList();
        renderInquiryDetail();
        renderPagination();
        setStatusMessage(`총 ${total}건의 문의를 확인했습니다.`);
    }
    catch (error) {
        console.error(error);
        setStatusMessage(managerState.mode === 'beta-surveys' ? '베타 설문 목록 조회에 실패했습니다.' : '문의 목록 조회에 실패했습니다.', true);
    }
}
function renderInquiryList() {
    const listEl = document.getElementById('managerInquiryList');
    if (!listEl)
        return;
    if (!managerState.inquiries.length) {
        listEl.innerHTML = '<p style="padding: 24px 8px; color: #666;">조건에 맞는 문의가 없습니다.</p>';
        return;
    }
    listEl.innerHTML = managerState.inquiries.map((inquiry) => `
    <article class="manager-inquiry-item ${managerState.selectedId === inquiry.id ? 'active' : ''}" data-entry-id="${inquiry.id}">
      <div class="manager-inquiry-head">
        <span class="inquiry-badge ${inquiry.status}">${inquiry.status === 'completed' ? '답변완료' : '답변대기'}</span>
        <small>${formatDate(inquiry.created_at)}</small>
      </div>
      <p class="manager-inquiry-title">${escapeHtml(inquiry.title)}</p>
      <p class="manager-inquiry-meta">카테고리: ${getCategoryLabel(inquiry.category)} | 이메일: ${escapeHtml(inquiry.user_email || '-')}</p>
    </article>
  `).join('');
    bindListSelection();
}
function renderSurveyList() {
    const listEl = document.getElementById('managerInquiryList');
    if (!listEl)
        return;
    if (!managerState.betaSurveys.length) {
        listEl.innerHTML = '<p style="padding: 24px 8px; color: #666;">제출된 베타 설문이 없습니다.</p>';
        return;
    }
    listEl.innerHTML = managerState.betaSurveys.map((survey) => `
    <article class="manager-inquiry-item ${managerState.selectedId === survey.id ? 'active' : ''}" data-entry-id="${survey.id}">
      <div class="manager-inquiry-head">
        <span class="inquiry-badge completed">만족도 ${survey.satisfaction}/5</span>
        <small>${formatDate(survey.created_at)}</small>
      </div>
      <p class="manager-inquiry-title">${escapeHtml(survey.nickname)}</p>
      <p class="manager-inquiry-meta">사용 빈도: ${getUsageLevelLabel(survey.usage_level)} | 이메일: ${escapeHtml(survey.user_email || '-')}</p>
    </article>
  `).join('');
    bindListSelection();
}
function bindListSelection() {
    const listEl = document.getElementById('managerInquiryList');
    if (!listEl)
        return;
    listEl.querySelectorAll('.manager-inquiry-item').forEach((item) => {
        item.addEventListener('click', () => {
            const id = Number(item.getAttribute('data-entry-id'));
            managerState.selectedId = id;
            if (managerState.mode === 'beta-surveys') {
                renderSurveyList();
                renderSurveyDetail();
                return;
            }
            renderInquiryList();
            renderInquiryDetail();
        });
    });
}
function renderInquiryDetail() {
    const detailEl = document.getElementById('managerDetail');
    if (!detailEl)
        return;
    const inquiry = managerState.inquiries.find((item) => item.id === managerState.selectedId);
    if (!inquiry) {
        detailEl.className = 'manager-detail-empty';
        detailEl.textContent = '왼쪽 목록에서 항목을 선택하세요.';
        return;
    }
    detailEl.className = '';
    detailEl.innerHTML = `
    <h3 class="manager-detail-title">${escapeHtml(inquiry.title)}</h3>
    <div class="manager-detail-meta">
      <span>문의번호: #${inquiry.id}</span>
      <span>문의자 이메일: ${escapeHtml(inquiry.user_email || '-')}</span>
      <span>카테고리: ${getCategoryLabel(inquiry.category)}</span>
      <span>상태: ${inquiry.status === 'completed' ? '답변완료' : '답변대기'}</span>
      <span>접수시각: ${formatDate(inquiry.created_at)}</span>
      <span>최종수정: ${formatDate(inquiry.updated_at)}</span>
    </div>
    <div class="manager-detail-box">${escapeHtml(inquiry.content)}</div>
    ${inquiry.admin_reply ? `
      <h4 style="margin-bottom: 8px;">관리자 답변</h4>
      <div class="manager-detail-box">${escapeHtml(inquiry.admin_reply)}</div>
    ` : ''}
    ${inquiry.status === 'pending' ? `
      <div class="manager-reply-box">
        <h4 style="margin-bottom: 8px;">답변 작성</h4>
        <textarea id="managerReplyText" placeholder="문의에 대한 답변을 입력하세요"></textarea>
        <div class="manager-reply-actions">
          <button id="managerReplySubmitBtn" class="primary-btn" data-inquiry-id="${inquiry.id}">답변 등록</button>
        </div>
      </div>
    ` : ''}
  `;
    const replyBtn = detailEl.querySelector('#managerReplySubmitBtn');
    replyBtn === null || replyBtn === void 0 ? void 0 : replyBtn.addEventListener('click', async () => {
        const replyTextEl = detailEl.querySelector('#managerReplyText');
        const replyText = (replyTextEl === null || replyTextEl === void 0 ? void 0 : replyTextEl.value.trim()) || '';
        if (!replyText) {
            showToast('답변 내용을 입력해주세요.', true);
            return;
        }
        await submitReply(inquiry.id, replyText);
    });
}
function renderSurveyDetail() {
    const detailEl = document.getElementById('managerDetail');
    if (!detailEl)
        return;
    const survey = managerState.betaSurveys.find((item) => item.id === managerState.selectedId);
    if (!survey) {
        detailEl.className = 'manager-detail-empty';
        detailEl.textContent = '왼쪽 목록에서 항목을 선택하세요.';
        return;
    }
    detailEl.className = '';
    detailEl.innerHTML = `
    <h3 class="manager-detail-title">${escapeHtml(survey.nickname)}님의 베타 설문</h3>
    <div class="manager-detail-meta">
      <span>설문번호: #${survey.id}</span>
      <span>이메일: ${escapeHtml(survey.user_email || '-')}</span>
      <span>사용 빈도: ${getUsageLevelLabel(survey.usage_level)}</span>
      <span>만족도: ${survey.satisfaction}/5</span>
      <span>제출시각: ${formatDate(survey.created_at)}</span>
      <span>최종수정: ${formatDate(survey.updated_at)}</span>
    </div>
    <h4 style="margin-bottom: 8px;">자유 의견</h4>
    <div class="manager-detail-box">${escapeHtml(survey.opinion)}</div>
  `;
}
function renderPagination() {
    const paginationEl = document.getElementById('managerPagination');
    if (!paginationEl)
        return;
    const totalPages = Math.ceil(managerState.total / MANAGER_PAGE_SIZE);
    if (totalPages <= 1) {
        paginationEl.innerHTML = '';
        return;
    }
    const startPage = Math.floor((managerState.page - 1) / MANAGER_PAGE_GROUP_SIZE) * MANAGER_PAGE_GROUP_SIZE + 1;
    const endPage = Math.min(totalPages, startPage + MANAGER_PAGE_GROUP_SIZE - 1);
    const prevGroupPage = Math.max(1, startPage - MANAGER_PAGE_GROUP_SIZE);
    const nextGroupPage = startPage + MANAGER_PAGE_GROUP_SIZE;
    let html = `<button class="manager-page-btn" data-page="${prevGroupPage}" ${startPage === 1 ? 'disabled' : ''}>이전</button>`;
    for (let page = startPage; page <= endPage; page += 1) {
        html += `<button class="manager-page-btn ${page === managerState.page ? 'active' : ''}" data-page="${page}">${page}</button>`;
    }
    html += `<button class="manager-page-btn" data-page="${nextGroupPage}" ${nextGroupPage > totalPages ? 'disabled' : ''}>다음</button>`;
    paginationEl.innerHTML = html;
    paginationEl.querySelectorAll('.manager-page-btn[data-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const page = Number(btn.getAttribute('data-page'));
            if (!page || page === managerState.page)
                return;
            managerState.page = page;
            void loadEntries();
        });
    });
}
async function submitReply(inquiryId, adminReply) {
    try {
        const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/inquiries/admin/${inquiryId}/reply`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ admin_reply: adminReply }),
        });
        if (!response.ok) {
            const payload = await response.json().catch(() => null);
            showToast((payload === null || payload === void 0 ? void 0 : payload.detail) || '답변 등록에 실패했습니다.', true);
            return;
        }
        showToast('답변이 등록되었습니다.');
        await loadStats();
        await loadEntries();
    }
    catch (error) {
        console.error(error);
        showToast('답변 등록 중 오류가 발생했습니다.', true);
    }
}
function initControlEvents() {
    const modeSelect = document.getElementById('managerModeSelect');
    const statusFilter = document.getElementById('statusFilter');
    const searchInput = document.getElementById('managerSearchInput');
    const searchBtn = document.getElementById('managerSearchBtn');
    const refreshBtn = document.getElementById('managerRefreshBtn');
    modeSelect === null || modeSelect === void 0 ? void 0 : modeSelect.addEventListener('change', () => {
        managerState.mode = modeSelect.value;
        managerState.page = 1;
        managerState.status = 'all';
        managerState.search = '';
        managerState.selectedId = null;
        if (statusFilter)
            statusFilter.value = 'all';
        if (searchInput)
            searchInput.value = '';
        syncManagerLabels();
        void loadStats();
        void loadEntries();
    });
    statusFilter === null || statusFilter === void 0 ? void 0 : statusFilter.addEventListener('change', () => {
        managerState.status = statusFilter.value;
        managerState.page = 1;
        void loadEntries();
    });
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', () => {
        managerState.search = (searchInput === null || searchInput === void 0 ? void 0 : searchInput.value.trim()) || '';
        managerState.page = 1;
        void loadEntries();
    });
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') {
            searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.dispatchEvent(new Event('click'));
        }
    });
    refreshBtn === null || refreshBtn === void 0 ? void 0 : refreshBtn.addEventListener('click', () => {
        void loadStats();
        void loadEntries();
    });
}
async function initManagerPage() {
    const user = await fetchCurrentUser();
    if (!user) {
        renderAuthRequired('로그인이 필요합니다.');
        return;
    }
    if (!user.is_admin) {
        renderAuthRequired('관리자 권한이 필요한 페이지입니다.');
        return;
    }
    initControlEvents();
    syncManagerLabels();
    await loadStats();
    await loadEntries();
}
document.addEventListener('DOMContentLoaded', () => {
    void initManagerPage();
});
export {};
