/**
 * ChaekMate Event Detail TypeScript
 * 이벤트 상세 페이지 기능 관리
 */

console.log('🎉 ChaekMate Event Detail 로드 완료!');

type EventStatus = 'ongoing' | 'upcoming' | 'ended';

interface EventDetailItem {
    id: number;
    title: string;
    period: string;
    status: EventStatus;
    description: string[];
    howTo: string[];
    notice: string[];
}

const BETA_TEST_EVENT: EventDetailItem = {
    id: 313,
    title: '베타테스트 혜택',
    period: '3.13 ~ 별도 안내까지',
    status: 'ongoing',
    description: ['베타테스트 기간인 3.13~별도 안내까지 AI 기능 무제한 무료 제공'],
    howTo: [],
    notice: [],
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

function toggleSection(contentId: string, shouldShow: boolean): void {
    const content = document.getElementById(contentId);
    const section = content?.closest('.content-section') as HTMLElement | null;
    if (section) {
        section.style.display = shouldShow ? '' : 'none';
    }
}

function renderParagraphSection(elementId: string, items: string[]): void {
    const element = document.getElementById(elementId);
    if (!element) return;

    const filteredItems = items.filter(Boolean);
    toggleSection(elementId, filteredItems.length > 0);
    element.innerHTML = filteredItems.map(item => `<p>${escapeHtml(item)}</p>`).join('');
}

function renderListSection(elementId: string, items: string[]): void {
    const element = document.getElementById(elementId);
    if (!element) return;

    const filteredItems = items.filter(Boolean);
    toggleSection(elementId, filteredItems.length > 0);
    element.innerHTML = filteredItems.length
        ? `<ul>${filteredItems.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
        : '';
}

function renderEventDetail(event: EventDetailItem): void {
    const titleEl = document.getElementById('eventTitle');
    const periodEl = document.getElementById('eventPeriod');
    const breadcrumbTitleEl = document.getElementById('breadcrumbTitle');
    const badgeEl = document.getElementById('eventBadge');
    const imageEl = document.getElementById('eventImage') as HTMLImageElement | null;

    if (titleEl) titleEl.textContent = event.title;
    if (periodEl) periodEl.textContent = event.period;
    if (breadcrumbTitleEl) breadcrumbTitleEl.textContent = event.title;

    if (badgeEl) {
        badgeEl.className = `event-badge ${event.status}`;
        badgeEl.textContent = getStatusLabel(event.status);
    }

    if (imageEl) {
        imageEl.src = buildEventImage(event.title, event.status);
        imageEl.alt = event.title;
    }

    renderParagraphSection('eventDescription', event.description);
    renderListSection('eventHowTo', event.howTo);
    renderListSection('eventNotice', event.notice);

    console.log('이벤트 상세 로드:', event);
}

async function loadEventDetail(): Promise<void> {
    renderEventDetail(BETA_TEST_EVENT);
}

function initEventDetail(): void {
    console.log('🎬 ChaekMate Event Detail 초기화 시작...');
    initSearch();
    void loadEventDetail();
    console.log('✨ ChaekMate Event Detail 초기화 완료!');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEventDetail);
} else {
    initEventDetail();
}

export { initEventDetail };
