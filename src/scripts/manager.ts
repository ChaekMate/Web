const MANAGER_API_BASE_URL = 'http://localhost:8000';
const MANAGER_PAGE_SIZE = 10;
const MANAGER_PAGE_GROUP_SIZE = 5;
const MANAGER_EVENT_KEY = 'manager_inquiry_events';

type Inquiry = {
    id: number;
    category: string;
    title: string;
    content: string;
    status: 'pending' | 'completed';
    admin_reply?: string;
    created_at: string;
    updated_at: string;
    user_email?: string;
};

type InquiryListResponse = {
    total: number;
    inquiries: Inquiry[];
};

type ManagerState = {
    page: number;
    status: string;
    search: string;
    total: number;
    inquiries: Inquiry[];
    selectedId: number | null;
};

const managerState: ManagerState = {
    page: 1,
    status: 'all',
    search: '',
    total: 0,
    inquiries: [],
    selectedId: null,
};

function getAccessToken(): string | null {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw) return null;
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}

function getAuthHeaders(): Record<string, string> {
    const token = getAccessToken();
    if (!token) return { 'Content-Type': 'application/json' };

    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
    };
}

function showToast(message: string, isError = false): void {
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

function formatDate(isoString?: string): string {
    if (!isoString) return '-';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getCategoryLabel(category: string): string {
    const map: Record<string, string> = {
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

function setStatusMessage(message: string, isError = false): void {
    const el = document.getElementById('managerStatusMessage');
    if (!el) return;

    el.textContent = message;
    (el as HTMLElement).style.color = isError ? '#bd1f2d' : '#444';
}

async function fetchCurrentUser(): Promise<{ is_admin: boolean } | null> {
    const token = getAccessToken();
    if (!token) return null;

    const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/auth/me`, {
        headers: getAuthHeaders(),
    });
    if (!response.ok) return null;
    return response.json();
}

function renderAuthRequired(message: string): void {
    const managerContent = document.getElementById('managerContent');
    if (!managerContent) return;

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

async function loadStats(): Promise<void> {
    try {
        const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/inquiries/admin/stats/summary`, {
            headers: getAuthHeaders(),
        });
        if (!response.ok) return;

        const stats = await response.json();
        const totalEl = document.getElementById('statTotal');
        const pendingEl = document.getElementById('statPending');
        const completedEl = document.getElementById('statCompleted');

        if (totalEl) totalEl.textContent = String(stats.total || 0);
        if (pendingEl) pendingEl.textContent = String(stats.pending || 0);
        if (completedEl) completedEl.textContent = String(stats.completed || 0);
    } catch (error) {
        console.error('통계 조회 실패:', error);
    }
}

function loadLocalQueueStat(): void {
    const queueEl = document.getElementById('statQueue');
    try {
        const raw = localStorage.getItem(MANAGER_EVENT_KEY);
        const list = raw ? JSON.parse(raw) : [];
        if (queueEl) queueEl.textContent = String(list.length);
    } catch {
        if (queueEl) queueEl.textContent = '0';
    }
}

async function fetchInquiriesFromApi(limit: number, skip: number): Promise<InquiryListResponse> {
    const query = new URLSearchParams();
    query.set('skip', String(skip));
    query.set('limit', String(limit));
    if (managerState.status !== 'all') {
        query.set('status_filter', managerState.status);
    }

    const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/inquiries/admin?${query.toString()}`, {
        headers: getAuthHeaders(),
    });

    if (!response.ok) {
        const errorPayload = await response.json().catch(() => null);
        throw new Error(errorPayload?.detail || '문의 목록 조회 실패');
    }

    return response.json();
}

function applyClientFilter(inquiries: Inquiry[]): Inquiry[] {
    if (!managerState.search) return inquiries;
    const keyword = managerState.search.toLowerCase();
    return inquiries.filter((item) =>
        item.title?.toLowerCase().includes(keyword) ||
        item.content?.toLowerCase().includes(keyword) ||
        item.user_email?.toLowerCase().includes(keyword)
    );
}

async function loadInquiries(): Promise<void> {
    setStatusMessage('문의 목록을 불러오는 중입니다...');
    try {
        let inquiries: Inquiry[] = [];
        let total = 0;

        if (managerState.search) {
            const data = await fetchInquiriesFromApi(100, 0);
            const filtered = applyClientFilter(data.inquiries || []);
            total = filtered.length;
            const start = (managerState.page - 1) * MANAGER_PAGE_SIZE;
            inquiries = filtered.slice(start, start + MANAGER_PAGE_SIZE);
        } else {
            const skip = (managerState.page - 1) * MANAGER_PAGE_SIZE;
            const data = await fetchInquiriesFromApi(MANAGER_PAGE_SIZE, skip);
            inquiries = data.inquiries || [];
            total = data.total || 0;
        }

        managerState.inquiries = inquiries;
        managerState.total = total;

        if (!inquiries.length) {
            managerState.selectedId = null;
        } else if (!managerState.selectedId || !inquiries.some((q) => q.id === managerState.selectedId)) {
            managerState.selectedId = inquiries[0].id;
        }

        renderInquiryList();
        renderInquiryDetail();
        renderPagination();
        setStatusMessage(`총 ${total}건의 문의를 확인했습니다.`);
    } catch (error) {
        console.error(error);
        setStatusMessage('문의 목록 조회에 실패했습니다.', true);
    }
}

function renderInquiryList(): void {
    const listEl = document.getElementById('managerInquiryList');
    if (!listEl) return;

    if (!managerState.inquiries.length) {
        listEl.innerHTML = '<p style="padding: 24px 8px; color: #666;">조건에 맞는 문의가 없습니다.</p>';
        return;
    }

    listEl.innerHTML = managerState.inquiries.map((inquiry) => `
        <article class="manager-inquiry-item ${managerState.selectedId === inquiry.id ? 'active' : ''}" data-inquiry-id="${inquiry.id}">
            <div class="manager-inquiry-head">
                <span class="inquiry-badge ${inquiry.status}">${inquiry.status === 'completed' ? '답변완료' : '답변대기'}</span>
                <small>${formatDate(inquiry.created_at)}</small>
            </div>
            <p class="manager-inquiry-title">${escapeHtml(inquiry.title)}</p>
            <p class="manager-inquiry-meta">카테고리: ${getCategoryLabel(inquiry.category)} | 이메일: ${escapeHtml(inquiry.user_email || '-')}</p>
        </article>
    `).join('');

    listEl.querySelectorAll('.manager-inquiry-item').forEach((item) => {
        item.addEventListener('click', () => {
            const id = Number(item.getAttribute('data-inquiry-id'));
            managerState.selectedId = id;
            renderInquiryList();
            renderInquiryDetail();
        });
    });
}

function renderInquiryDetail(): void {
    const detailEl = document.getElementById('managerDetail');
    if (!detailEl) return;

    const inquiry = managerState.inquiries.find((item) => item.id === managerState.selectedId);
    if (!inquiry) {
        detailEl.className = 'manager-detail-empty';
        detailEl.textContent = '왼쪽 목록에서 문의를 선택하세요.';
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
    replyBtn?.addEventListener('click', async () => {
        const replyTextEl = detailEl.querySelector('#managerReplyText') as HTMLTextAreaElement | null;
        const replyText = replyTextEl?.value.trim() || '';

        if (!replyText) {
            showToast('답변 내용을 입력해주세요.', true);
            return;
        }

        await submitReply(inquiry.id, replyText);
    });
}

function renderPagination(): void {
    const paginationEl = document.getElementById('managerPagination');
    if (!paginationEl) return;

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

    for (let page = startPage; page <= endPage; page++) {
        html += `<button class="manager-page-btn ${page === managerState.page ? 'active' : ''}" data-page="${page}">${page}</button>`;
    }

    html += `<button class="manager-page-btn" data-page="${nextGroupPage}" ${nextGroupPage > totalPages ? 'disabled' : ''}>다음</button>`;
    paginationEl.innerHTML = html;

    paginationEl.querySelectorAll('.manager-page-btn[data-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const page = Number(btn.getAttribute('data-page'));
            if (!page || page === managerState.page) return;
            managerState.page = page;
            loadInquiries();
        });
    });
}

async function submitReply(inquiryId: number, adminReply: string): Promise<void> {
    try {
        const response = await fetch(`${MANAGER_API_BASE_URL}/api/v1/inquiries/admin/${inquiryId}/reply`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ admin_reply: adminReply }),
        });

        if (!response.ok) {
            const payload = await response.json().catch(() => null);
            showToast(payload?.detail || '답변 등록에 실패했습니다.', true);
            return;
        }

        showToast('답변이 등록되었습니다.');
        await loadStats();
        await loadInquiries();
    } catch (error) {
        console.error(error);
        showToast('답변 등록 중 오류가 발생했습니다.', true);
    }
}

function initControlEvents(): void {
    const statusFilter = document.getElementById('statusFilter') as HTMLSelectElement | null;
    const searchInput = document.getElementById('managerSearchInput') as HTMLInputElement | null;
    const searchBtn = document.getElementById('managerSearchBtn');
    const refreshBtn = document.getElementById('managerRefreshBtn');

    statusFilter?.addEventListener('change', () => {
        managerState.status = statusFilter.value;
        managerState.page = 1;
        loadInquiries();
    });

    searchBtn?.addEventListener('click', () => {
        managerState.search = searchInput?.value.trim() || '';
        managerState.page = 1;
        loadInquiries();
    });

    searchInput?.addEventListener('keypress', (event: KeyboardEvent) => {
        if (event.key === 'Enter') {
            searchBtn?.dispatchEvent(new Event('click'));
        }
    });

    refreshBtn?.addEventListener('click', () => {
        loadStats();
        loadLocalQueueStat();
        loadInquiries();
    });
}

async function initManagerPage(): Promise<void> {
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
    loadLocalQueueStat();
    await loadStats();
    await loadInquiries();
}

document.addEventListener('DOMContentLoaded', initManagerPage);

export {};
