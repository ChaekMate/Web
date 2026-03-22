import { API_ORIGIN as ERP_API_BASE_URL } from './runtime-config.js';

const ERP_EXPLORER_PAGE_SIZE = 20;

type ExplorerResponse = {
  title: string;
  description: string;
  total: number;
  items: Array<{
    id: number;
    title: string;
    subtitle?: string | null;
    meta?: string | null;
    description?: string | null;
    badges?: string[];
    details?: Array<{
      title: string;
      items: string[];
    }>;
  }>;
};

const explorerState = {
  type: '',
  page: 1,
  total: 0,
  search: '',
  items: [] as ExplorerResponse['items'],
  selectedItemId: null as number | null,
};

function getAccessToken(): string | null {
  const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
  if (!raw) return null;
  return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}

function getAuthHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderFact(label: string, value: string): string {
  return `
    <span class="erp-fact">
      <span class="erp-fact-label">${escapeHtml(label)}</span>
      <span class="erp-fact-value">${escapeHtml(value || '-')}</span>
    </span>
  `;
}

function renderDetailLine(line: string): string {
  const text = String(line || '').trim();
  const dividerIndex = text.indexOf(':');
  if (dividerIndex > 0) {
    const label = text.slice(0, dividerIndex).trim();
    const value = text.slice(dividerIndex + 1).trim();
    if (label && value) {
      return `<div class="erp-fact-row">${renderFact(label, value)}</div>`;
    }
  }
  return `<p class="erp-detail-copy">${escapeHtml(text || '-')}</p>`;
}

async function fetchCurrentUser(): Promise<{ is_admin: boolean } | null> {
  const token = getAccessToken();
  if (!token) return null;
  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/auth/me`, { headers: getAuthHeaders() });
  if (!response.ok) return null;
  return response.json();
}

function renderAuthRequired(message: string): void {
  document.body.innerHTML = `
    <main class="erp-auth-box">
      <p class="erp-topbar-label">Access restricted</p>
      <h1>ERP 접근 제한</h1>
      <p>${escapeHtml(message)}</p>
      <a href="/login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}">로그인 페이지로 이동</a>
    </main>
  `;
}

function renderPagination(): void {
  const el = document.getElementById('erpExplorerPagination');
  if (!el) return;
  const totalPages = Math.ceil(explorerState.total / ERP_EXPLORER_PAGE_SIZE);
  if (totalPages <= 1) {
    el.innerHTML = '';
    return;
  }

  let html = '';
  for (let page = 1; page <= totalPages; page += 1) {
    html += `<button type="button" class="${page === explorerState.page ? 'active' : ''}" data-page="${page}">${page}</button>`;
  }
  el.innerHTML = html;

  el.querySelectorAll('button[data-page]').forEach((button) => {
    button.addEventListener('click', () => {
      const page = Number((button as HTMLElement).dataset.page);
      if (!page || page === explorerState.page) return;
      explorerState.page = page;
      void loadExplorer();
    });
  });
}

async function loadExplorer(): Promise<void> {
  const params = new URLSearchParams({
    type: explorerState.type,
    skip: String((explorerState.page - 1) * ERP_EXPLORER_PAGE_SIZE),
    limit: String(ERP_EXPLORER_PAGE_SIZE),
  });
  if (explorerState.search) params.set('search', explorerState.search);

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/explorer?${params.toString()}`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('상세 리스트를 불러오지 못했습니다.');

  const data = (await response.json()) as ExplorerResponse;
  explorerState.total = data.total;
  explorerState.items = data.items || [];
  if (!explorerState.selectedItemId || !explorerState.items.some((item) => item.id === explorerState.selectedItemId)) {
    explorerState.selectedItemId = explorerState.items[0]?.id ?? null;
  }

  const titleEl = document.getElementById('erpExplorerTitle');
  const descEl = document.getElementById('erpExplorerDescription');
  const countEl = document.getElementById('erpExplorerCount');
  const listEl = document.getElementById('erpExplorerList');

  if (titleEl) titleEl.textContent = data.title;
  if (descEl) descEl.textContent = data.description;
  if (countEl) countEl.textContent = `총 ${data.total.toLocaleString('ko-KR')}건`;
  if (listEl) {
    listEl.innerHTML = explorerState.items.length
      ? explorerState.items.map((item) => `
          <article class="erp-inquiry-item ${item.id === explorerState.selectedItemId ? 'active' : ''}" data-explorer-id="${item.id}">
            <div class="erp-item-top">
              <h5 class="erp-item-title">${escapeHtml(item.title)}</h5>
              <span class="erp-item-copy">#${item.id}</span>
            </div>
            <div class="erp-fact-row">
              ${renderFact('보조 정보', item.subtitle || '-')}
              ${renderFact('기준 시각', formatDate(item.meta))}
            </div>
            <div class="erp-fact-row" style="margin-top:10px;">
              ${renderFact('요약', item.description || '-')}
            </div>
            <div class="erp-chip-row" style="margin-top:10px;">
              ${(item.badges || []).map((badge) => `<span class="erp-chip">${escapeHtml(badge)}</span>`).join('')}
            </div>
            <div class="erp-chip-row" style="margin-top:10px;">
              <span class="erp-chip">상세 보기</span>
            </div>
            ${item.id === explorerState.selectedItemId ? `
              <div class="erp-detail-stack" style="margin-top:16px;">
                <section class="erp-detail-card">
                  <h5>기본 정보</h5>
                  <dl>
                    <div class="erp-key-value"><dt>번호</dt><dd>#${item.id}</dd></div>
                    <div class="erp-key-value"><dt>제목</dt><dd>${escapeHtml(item.title)}</dd></div>
                    <div class="erp-key-value"><dt>보조 정보</dt><dd>${escapeHtml(item.subtitle || '-')}</dd></div>
                    <div class="erp-key-value"><dt>기준 시각</dt><dd>${formatDate(item.meta)}</dd></div>
                  </dl>
                </section>
                <section class="erp-detail-card">
                  <h5>요약</h5>
                  <div class="erp-fact-row">
                    ${renderFact('요약', item.description || '-')}
                  </div>
                </section>
                ${(item.details || []).map((section) => `
                  <section class="erp-detail-card">
                    <h5>${escapeHtml(section.title)}</h5>
                    <div class="erp-note-comments">
                      ${section.items.map((line) => renderDetailLine(line)).join('')}
                    </div>
                  </section>
                `).join('')}
              </div>
            ` : ''}
          </article>
        `).join('')
      : '<div class="erp-empty-state">조회된 데이터가 없습니다.</div>';

    listEl.querySelectorAll('[data-explorer-id]').forEach((node) => {
      node.addEventListener('click', () => {
        const id = Number((node as HTMLElement).dataset.explorerId);
        if (!id) return;
        explorerState.selectedItemId = id;
        void loadExplorer();
      });
    });
  }

  renderPagination();
}

function bindEvents(): void {
  document.getElementById('erpExplorerSearchBtn')?.addEventListener('click', () => {
    const input = document.getElementById('erpExplorerSearchInput') as HTMLInputElement | null;
    explorerState.search = input?.value.trim() || '';
    explorerState.page = 1;
    void loadExplorer();
  });
}

async function initExplorer(): Promise<void> {
  const currentUser = await fetchCurrentUser();
  if (!currentUser) {
    renderAuthRequired('로그인이 필요합니다.');
    return;
  }
  if (!currentUser.is_admin) {
    renderAuthRequired('관리자 권한이 필요한 페이지입니다.');
    return;
  }

  const params = new URLSearchParams(window.location.search);
  explorerState.type = params.get('type') || 'users';
  bindEvents();
  await loadExplorer();
}

document.addEventListener('DOMContentLoaded', () => {
  void initExplorer();
});
