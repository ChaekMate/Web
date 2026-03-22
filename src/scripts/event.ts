/**
 * ChaekMate Event TypeScript
 * 이벤트 페이지 기능 관리
 */

console.log('🎉 ChaekMate Event 로드 완료!');

type EventStatus = 'ongoing' | 'upcoming' | 'ended';

interface EventItem {
    id: number;
    title: string;
    content: string;
    period: string;
    status: EventStatus;
}

const BETA_TEST_EVENT: EventItem = {
    id: 313,
    title: '베타테스트 혜택',
    content: '베타테스트 기간인 3.13~별도 안내까지 AI 기능 무제한 무료 제공',
    period: '3.13 ~ 별도 안내까지',
    status: 'ongoing',
};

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
    searchInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter') handleSearch();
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

function extractSummary(content: string): string {
    const summary = content.trim() || '이벤트 상세 내용을 확인하세요.';
    return summary.length > 90 ? `${summary.slice(0, 87)}...` : summary;
}

function getStatusLabel(status: EventStatus): string {
    if (status === 'ended') return '종료';
    if (status === 'upcoming') return '예정';
    return '진행중';
}

function buildEventImage(title: string, status: EventStatus): string {
    const palette =
        status === 'ended'
            ? { start: '#6b7280', end: '#374151' }
            : status === 'upcoming'
                ? { start: '#1d4ed8', end: '#1e3a8a' }
                : { start: '#111827', end: '#065f46' };

    const safeTitle = escapeHtml(title);
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750" viewBox="0 0 1200 750">
            <defs>
                <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${palette.start}" />
                    <stop offset="100%" stop-color="${palette.end}" />
                </linearGradient>
            </defs>
            <rect width="1200" height="750" fill="url(#bg)" />
            <text x="80" y="610" fill="#ffffff" font-size="72" font-weight="800" font-family="Pretendard, sans-serif">${safeTitle}</text>
        </svg>
    `;

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function renderEmptyState(message: string): void {
    const eventsGrid = document.querySelector('.events-grid');
    if (!eventsGrid) return;

    eventsGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1; text-align: center; padding: 72px 24px; border: 2px solid #000;">
            <p style="font-size: 16px; color: #555;">${escapeHtml(message)}</p>
        </div>
    `;
}

function renderEvents(events: EventItem[]): void {
    const eventsGrid = document.querySelector('.events-grid');
    if (!eventsGrid) return;

    if (!events.length) {
        renderEmptyState('현재 공개된 이벤트가 없습니다.');
        return;
    }

    eventsGrid.innerHTML = events.map(event => {
        const summary = extractSummary(event.content);
        const image = buildEventImage(event.title, event.status);

        return `
            <article class="event-card" data-status="${event.status}" data-id="${event.id}" tabindex="0" role="link" aria-label="${escapeHtml(event.title)} 상세 보기">
                <div class="event-badge ${event.status}">${getStatusLabel(event.status)}</div>
                <div class="event-image">
                    <img src="${image}" alt="${escapeHtml(event.title)}">
                </div>
                <div class="event-info">
                    <h3 class="event-title">${escapeHtml(event.title)}</h3>
                    <p class="event-period">${escapeHtml(event.period)}</p>
                    <p class="event-desc">${escapeHtml(summary)}</p>
                </div>
            </article>
        `;
    }).join('');

    const pageTitle = document.querySelector('.page-title');
    const pageDescription = document.querySelector('.page-description');
    if (pageTitle) pageTitle.textContent = '이벤트';
    if (pageDescription) {
        pageDescription.textContent = '진행 중인 베타테스트 혜택을 확인하세요.';
    }
}

function applyTabFilter(tab: string): void {
    const eventCards = document.querySelectorAll('.event-card');
    eventCards.forEach(card => {
        const status = card.getAttribute('data-status');
        (card as HTMLElement).style.display = tab === 'all' || tab === status ? 'block' : 'none';
    });
}

function initTabs(): void {
    const tabBtns = document.querySelectorAll('.tab-btn');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.getAttribute('data-tab') || 'all';

            tabBtns.forEach(tabBtn => tabBtn.classList.remove('active'));
            btn.classList.add('active');
            applyTabFilter(tab);
            console.log('탭 변경:', tab);
        });
    });
}

function initEventClick(): void {
    const eventsGrid = document.querySelector('.events-grid');
    if (!eventsGrid) return;

    const handleCardOpen = (target: HTMLElement | null): void => {
        const card = target?.closest('.event-card') as HTMLElement | null;
        const eventId = card?.dataset.id;
        if (eventId) {
            window.location.href = `/event-detail.html?id=${eventId}`;
        }
    };

    eventsGrid.addEventListener('click', (event) => {
        handleCardOpen(event.target as HTMLElement | null);
    });

    eventsGrid.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        handleCardOpen(event.target as HTMLElement | null);
    });
}

async function loadEvents(): Promise<void> {
    renderEmptyState('이벤트를 불러오는 중입니다...');
    renderEvents([BETA_TEST_EVENT]);

    const activeTab = document.querySelector('.tab-btn.active')?.getAttribute('data-tab') || 'all';
    applyTabFilter(activeTab);
}

function initEvent(): void {
    console.log('🎬 ChaekMate Event 초기화 시작...');
    initSearch();
    initTabs();
    initEventClick();
    void loadEvents();
    console.log('✨ ChaekMate Event 초기화 완료!');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEvent);
} else {
    initEvent();
}

export { initEvent };
