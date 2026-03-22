import { API_BASE_URL as HISTORY_API_BASE_URL } from './runtime-config.js';

export {};

console.log('AI Recommend History Start');

const ACCESS_TOKEN_KEY = 'access_token';
const TOKEN_FALLBACK_KEY = 'token';
const AI_RECOMMEND_RESTORE_HISTORY_KEY = 'ai_recommend_restore_history';

interface RecommendationHistoryItem {
  id: number;
  user_message: string;
  ai_response: string;
  theme?: string;
  created_at?: string;
}

interface RecommendationHistoryListResponse {
  success: boolean;
  total: number;
  data: RecommendationHistoryItem[];
}

interface RecommendationHistoryBook {
  id: number;
  title: string;
  author: string;
  cover_image?: string;
  price?: number;
  rating?: number;
}

interface RecommendationHistoryDetailResponse {
  success: boolean;
  data: {
    id: number;
    user_message: string;
    ai_response: string;
    theme?: string;
    created_at?: string;
    books: RecommendationHistoryBook[];
  };
}

interface RestorableHistoryPayload {
  id: number;
  user_message: string;
  ai_response: string;
  theme?: string;
  created_at?: string;
  books: RecommendationHistoryBook[];
}

const historyDetailCache = new Map<number, RecommendationHistoryBook[]>();
let historyItems: RecommendationHistoryItem[] = [];

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function truncateText(value: string, maxLength = 260): string {
  if (!value) return '';
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength)}...`;
}

function formatDate(value?: string): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';

  const year = date.getFullYear();
  const month = (`0${date.getMonth() + 1}`).slice(-2);
  const day = (`0${date.getDate()}`).slice(-2);
  const hours = (`0${date.getHours()}`).slice(-2);
  const minutes = (`0${date.getMinutes()}`).slice(-2);
  return `${year}.${month}.${day} ${hours}:${minutes}`;
}

function getCurrentPathWithQuery(): string {
  return `${window.location.pathname}${window.location.search}`;
}

function getLoginRedirectUrl(): string {
  return `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
}

function getAccessToken(): string | null {
  const raw = localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(TOKEN_FALLBACK_KEY);
  if (!raw) return null;
  const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
  return token || null;
}

function getHistoryFeedElement(): HTMLElement | null {
  return document.getElementById('historyFeed');
}

function setSummary(total: number, latestAt?: string): void {
  const countEl = document.getElementById('historyCount');
  const latestEl = document.getElementById('latestHistoryAt');
  if (countEl) countEl.textContent = String(total);
  if (latestEl) latestEl.textContent = latestAt ? formatDate(latestAt) : '-';
}

function renderLoadingState(message: string): void {
  const feedEl = getHistoryFeedElement();
  if (!feedEl) return;
  feedEl.innerHTML = `<article class="history-loading">${escapeHtml(message)}</article>`;
}

function renderEmptyState(message: string): void {
  const feedEl = getHistoryFeedElement();
  if (!feedEl) return;
  feedEl.innerHTML = `<article class="history-empty">${escapeHtml(message)}</article>`;
}

function renderHistoryBooksPanel(historyId: number, books: RecommendationHistoryBook[]): void {
  const panel = document.querySelector(`.history-books-panel[data-history-id="${historyId}"]`) as HTMLElement | null;
  if (!panel) return;

  if (!books.length) {
    panel.innerHTML = '<p class="history-book-empty">추천 도서 정보가 없습니다.</p>';
    return;
  }

  panel.innerHTML = `
    <div class="history-books-grid">
      ${books
        .map((book) => {
          const cover = escapeHtml(book.cover_image || '');
          return `
            <a class="history-book-card" href="/book-detail.html?id=${book.id}" aria-label="${escapeHtml(book.title)} 상세 페이지로 이동">
              <img class="history-book-cover" src="${cover}" alt="${escapeHtml(book.title)}" loading="lazy">
              <p class="history-book-title">${escapeHtml(book.title || '-')}</p>
              <p class="history-book-author">${escapeHtml(book.author || '저자 미상')}</p>
            </a>
          `;
        })
        .join('')}
    </div>
  `;
}

async function fetchHistoryList(token: string): Promise<RecommendationHistoryItem[]> {
  const response = await fetch(`${HISTORY_API_BASE_URL}/recommendations/history?limit=60&offset=0`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401) {
    throw new Error('LOGIN_REQUIRED');
  }

  if (!response.ok) {
    throw new Error('HISTORY_LIST_FAILED');
  }

  const payload = (await response.json()) as RecommendationHistoryListResponse;
  if (!payload?.success || !Array.isArray(payload.data)) {
    throw new Error('HISTORY_LIST_INVALID');
  }

  return payload.data;
}

async function fetchHistoryDetail(token: string, historyId: number): Promise<RecommendationHistoryBook[]> {
  const response = await fetch(`${HISTORY_API_BASE_URL}/recommendations/history/${historyId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    return [];
  }

  const payload = (await response.json()) as RecommendationHistoryDetailResponse;
  if (!payload?.success || !payload?.data || !Array.isArray(payload.data.books)) {
    return [];
  }

  return payload.data.books;
}

async function deleteHistoryItem(token: string, historyId: number): Promise<boolean> {
  const response = await fetch(`${HISTORY_API_BASE_URL}/recommendations/history/${historyId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401) {
    throw new Error('LOGIN_REQUIRED');
  }

  if (response.status === 404) {
    return false;
  }

  if (!response.ok) {
    throw new Error('HISTORY_DELETE_FAILED');
  }

  return true;
}

function saveRestorePayloadAndMove(payload: RestorableHistoryPayload): void {
  sessionStorage.setItem(AI_RECOMMEND_RESTORE_HISTORY_KEY, JSON.stringify(payload));
  window.location.href = '/ai-recommend.html';
}

async function openHistoryInRecommend(item: RecommendationHistoryItem): Promise<void> {
  const token = getAccessToken();
  const historyId = Number(item.id || 0);
  if (!token || !historyId) return;

  let books = historyDetailCache.get(historyId) || [];
  if (!books.length) {
    books = await fetchHistoryDetail(token, historyId);
    historyDetailCache.set(historyId, books);
  }

  saveRestorePayloadAndMove({
    id: historyId,
    user_message: item.user_message || '',
    ai_response: item.ai_response || '',
    theme: item.theme,
    created_at: item.created_at,
    books,
  });
}

async function onClickDeleteHistory(historyId: number, button: HTMLButtonElement): Promise<void> {
  const token = getAccessToken();
  if (!token) return;

  const shouldDelete = window.confirm('이 대화 기록을 삭제할까요?');
  if (!shouldDelete) return;

  const originalText = button.textContent || '삭제';
  button.disabled = true;
  button.textContent = '삭제 중...';

  try {
    const deleted = await deleteHistoryItem(token, historyId);
    if (!deleted) {
      window.alert('이미 삭제되었거나 존재하지 않는 기록입니다.');
      return;
    }

    historyDetailCache.delete(historyId);
    historyItems = historyItems.filter((item) => item.id !== historyId);
    setSummary(historyItems.length, historyItems[0]?.created_at);
    renderHistoryFeed(historyItems);
  } catch (error) {
    console.error('대화 기록 삭제 실패:', error);
    if (error instanceof Error && error.message === 'LOGIN_REQUIRED') {
      window.alert('로그인 세션이 만료되었습니다. 다시 로그인해주세요.');
      window.location.href = getLoginRedirectUrl();
      return;
    }
    window.alert('삭제에 실패했습니다. 잠시 후 다시 시도해주세요.');
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function toggleHistoryBooks(historyId: number, button: HTMLButtonElement): Promise<void> {
  const token = getAccessToken();
  if (!token) return;

  const card = button.closest('.history-record') as HTMLElement | null;
  if (!card) return;

  const alreadyExpanded = card.classList.contains('expanded');
  if (alreadyExpanded) {
    card.classList.remove('expanded');
    button.textContent = '추천 도서 보기';
    return;
  }

  card.classList.add('expanded');
  button.textContent = '접기';

  if (historyDetailCache.has(historyId)) {
    renderHistoryBooksPanel(historyId, historyDetailCache.get(historyId) || []);
    return;
  }

  const panel = card.querySelector('.history-books-panel') as HTMLElement | null;
  if (panel) {
    panel.innerHTML = '<p class="history-book-empty">추천 도서를 불러오는 중입니다...</p>';
  }

  const books = await fetchHistoryDetail(token, historyId);
  historyDetailCache.set(historyId, books);
  renderHistoryBooksPanel(historyId, books);
}

function renderHistoryFeed(items: RecommendationHistoryItem[]): void {
  const feedEl = getHistoryFeedElement();
  if (!feedEl) return;

  if (!items.length) {
    renderEmptyState('저장된 AI 추천 대화 기록이 없습니다.');
    return;
  }

  feedEl.innerHTML = items
    .map((item) => {
      return `
        <article class="history-record" data-history-id="${item.id}">
          <div class="history-record-head">
            <div class="history-record-meta">
              <span class="history-chip">${escapeHtml(formatDate(item.created_at))}</span>
            </div>
            <div class="history-record-actions">
              <button class="history-expand-btn" data-history-id="${item.id}" type="button">추천 도서 보기</button>
              <button class="history-delete-btn" data-history-id="${item.id}" type="button">삭제</button>
            </div>
          </div>

          <div>
            <p class="history-question-label">질문</p>
            <p class="history-question-text">${escapeHtml(item.user_message || '질문 없음')}</p>
          </div>

          <div>
            <p class="history-answer-label">AI 답변</p>
            <p class="history-answer-text">${escapeHtml(truncateText(item.ai_response || '응답 없음'))}</p>
          </div>

          <div class="history-books-panel" data-history-id="${item.id}">
            <p class="history-book-empty">버튼을 눌러 추천 도서를 확인하세요.</p>
          </div>
        </article>
      `;
    })
    .join('');

  const buttons = feedEl.querySelectorAll('.history-expand-btn');
  buttons.forEach((node) => {
    const button = node as HTMLButtonElement;
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const historyId = Number(button.dataset.historyId || 0);
      if (!historyId) return;
      void toggleHistoryBooks(historyId, button);
    });
  });

  const deleteButtons = feedEl.querySelectorAll('.history-delete-btn');
  deleteButtons.forEach((node) => {
    const button = node as HTMLButtonElement;
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const historyId = Number(button.dataset.historyId || 0);
      if (!historyId) return;
      void onClickDeleteHistory(historyId, button);
    });
  });

  const cards = feedEl.querySelectorAll('.history-record');
  cards.forEach((node) => {
    const card = node as HTMLElement;
    card.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('button, a')) return;

      const historyId = Number(card.dataset.historyId || 0);
      if (!historyId) return;

      const selected = historyItems.find((item) => item.id === historyId);
      if (!selected) return;
      void openHistoryInRecommend(selected);
    });
  });
}

async function loadHistoryRecords(): Promise<void> {
  const token = getAccessToken();
  if (!token) {
    renderEmptyState('로그인 후 AI 추천 대화 기록을 확인할 수 있습니다.');
    const shouldMove = window.confirm('로그인 페이지로 이동할까요?');
    if (shouldMove) {
      window.location.href = getLoginRedirectUrl();
    }
    return;
  }

  historyDetailCache.clear();
  renderLoadingState('대화 기록을 불러오는 중입니다...');

  try {
    historyItems = await fetchHistoryList(token);
    setSummary(historyItems.length, historyItems[0]?.created_at);
    renderHistoryFeed(historyItems);
  } catch (error) {
    console.error('대화 기록 로딩 실패:', error);
    if (error instanceof Error && error.message === 'LOGIN_REQUIRED') {
      renderEmptyState('로그인 세션이 만료되었습니다. 다시 로그인해주세요.');
      return;
    }
    renderEmptyState('대화 기록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
  }
}

function initSearch(): void {
  const searchBtn = document.getElementById('searchBtn');
  const searchInput = document.getElementById('searchInput') as HTMLInputElement | null;

  const handleSearch = (): void => {
    const keyword = searchInput?.value.trim();
    if (keyword) {
      window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
    }
  };

  searchBtn?.addEventListener('click', handleSearch);
  searchInput?.addEventListener('keypress', (event: KeyboardEvent) => {
    if (event.key === 'Enter') handleSearch();
  });
}

function initActionButtons(): void {
  const refreshBtn = document.getElementById('btnRefreshHistory');
  const goRecommendBtn = document.getElementById('btnGoRecommend');

  refreshBtn?.addEventListener('click', () => {
    void loadHistoryRecords();
  });

  goRecommendBtn?.addEventListener('click', () => {
    window.location.href = '/ai-recommend.html';
  });
}

function initPage(): void {
  initSearch();
  initActionButtons();
  void loadHistoryRecords();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPage);
} else {
  initPage();
}

console.log('AI Recommend History End');
