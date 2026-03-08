export {};
import { applyLoginBlurGuard } from './auth-guard.js';

const API_BASE_URL = 'http://localhost:8000/api/v1';
const PAGE_SIZE = 12;
const MASONRY_ROW_HEIGHT = 1;

interface SentenceFeedItem {
    id: number;
    quote: string;
    date_text: string;
    image_url?: string | null;
    book: {
        id: number;
        title: string;
        author: string;
        cover_image: string;
        category: string;
    };
    author: {
        name: string;
        avatar: string;
    };
    stats: {
        likes: number;
        comments: number;
        bookmarks: number;
    };
    tags: string[];
}

interface SentenceFeedResponse {
    success: boolean;
    data: {
        feature: SentenceFeedItem | null;
        items: SentenceFeedItem[];
        trending_tags: string[];
        categories: string[];
        total: number;
        sort: string;
        tag: string | null;
        category: string | null;
    };
}

let currentSort: 'latest' | 'popular' | 'saved' = 'latest';
let currentTag = '';
let currentCategory = '';
let currentOffset = 0;
let currentTotal = 0;
let isLoading = false;
let isMasonryResizeBound = false;
let isFeedEventsBound = false;
let isFeedScrollBound = false;
const LIKED_STORAGE_KEY = 'sentence_sns_liked_ids';
const BOOKMARKED_STORAGE_KEY = 'sentence_sns_bookmarked_ids';

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getFeedElements() {
    return {
        feedGrid: document.getElementById('feedGrid'),
        trendingTags: document.getElementById('trendingTags'),
        categoryTags: document.getElementById('categoryTags'),
        featureAvatars: document.getElementById('featureAvatars'),
        featureQuote: document.getElementById('featureQuote'),
        featureSource: document.getElementById('featureSource'),
        featureStats: document.getElementById('featureStats'),
    };
}

function getStoredIdSet(key: string): Set<number> {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return new Set<number>();
        const arr = JSON.parse(raw) as number[];
        if (!Array.isArray(arr)) return new Set<number>();
        return new Set<number>(arr.filter((id) => Number.isFinite(id)));
    } catch {
        return new Set<number>();
    }
}

function saveStoredIdSet(key: string, set: Set<number>): void {
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
}

function getToken(): string | null {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw) return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return token || null;
}

function requireLoginRedirect(message: string): boolean {
    if (getToken()) return true;
    if (confirm(`${message}\n로그인 페이지로 이동할까요?`)) {
        window.location.href = '/login.html';
    }
    return false;
}

function isLiked(sentenceId: number): boolean {
    return getStoredIdSet(LIKED_STORAGE_KEY).has(sentenceId);
}

function isBookmarked(sentenceId: number): boolean {
    return getStoredIdSet(BOOKMARKED_STORAGE_KEY).has(sentenceId);
}

function getCategoryLabel(category: string): string {
    const normalized = (category || '').trim().toLowerCase();
    const map: Record<string, string> = {
        fiction: '소설',
        novel: '소설',
        literature: '문학',
        poetry: '시',
        essay: '에세이',
        humanities: '인문',
        philosophy: '철학',
        history: '역사',
        science: '과학',
        technology: '기술',
        it: 'IT',
        computer: '컴퓨터',
        economics: '경제',
        economy: '경제',
        business: '경영',
        selfhelp: '자기계발',
        'self-help': '자기계발',
        psychology: '심리',
        art: '예술',
        music: '음악',
        travel: '여행',
        religion: '종교',
        politics: '정치',
        society: '사회',
        education: '교육',
        language: '외국어',
        foreignlanguage: '외국어',
        health: '건강',
        hobby: '취미',
        cooking: '요리',
        children: '어린이',
        kids: '어린이',
        youth: '청소년',
        teen: '청소년',
        comics: '만화',
        manga: '만화',
    };

    const compact = normalized.replace(/\s+/g, '').replace(/_/g, '').replace(/-/g, '');
    return map[normalized] || map[compact] || category;
}

function getCardBodyMarkup(item: SentenceFeedItem, liked: boolean, bookmarked: boolean): string {
    return `
        <div class="card-meta">
            <span class="card-date">${escapeHtml(item.date_text)}</span>
            <button class="btn-bookmark ${bookmarked ? 'active' : ''}" type="button" aria-label="북마크">
                <i class="fa-regular fa-bookmark"></i>
            </button>
        </div>
        <blockquote class="card-quote">"${escapeHtml(item.quote)}"</blockquote>
        <div class="card-book" data-book-id="${item.book.id}">
            <div class="book-cover">
                <img src="${escapeHtml(item.book.cover_image)}" alt="${escapeHtml(item.book.title)}" class="book-cover-image">
            </div>
            <div class="book-info">
                <p class="book-title">${escapeHtml(item.book.title)}</p>
                <p class="book-author">${escapeHtml(item.book.author)}</p>
            </div>
        </div>
        <div class="card-footer">
            <div class="author-info">
                <img src="${escapeHtml(item.author.avatar || '/src/images/default-profile.svg')}" alt="user" class="author-avatar">
                <span class="author-name">${escapeHtml(item.author.name)}</span>
            </div>
            <div class="card-actions">
                <button class="action-btn like-btn ${liked ? 'active' : ''}" type="button" aria-label="좋아요">
                    <i class="fa-regular fa-heart"></i>
                    <span>${item.stats.likes.toLocaleString()}</span>
                </button>
                <button class="action-btn comment-btn" type="button" aria-label="댓글">
                    <i class="fa-regular fa-comment"></i>
                    <span>${item.stats.comments.toLocaleString()}</span>
                </button>
                <button class="action-btn share-btn" type="button" aria-label="공유">
                    <i class="fa-solid fa-share-nodes"></i>
                </button>
            </div>
        </div>
    `;
}

function getCardMarkup(item: SentenceFeedItem): string {
    const liked = isLiked(item.id);
    const bookmarked = isBookmarked(item.id);
    const hasImage = Boolean((item.image_url || '').trim());
    const body = getCardBodyMarkup(item, liked, bookmarked);

    if (hasImage) {
        return `
            <article class="sentence-card card-image" data-sentence-id="${item.id}" data-book-id="${item.book.id}">
                <div class="card-image-container">
                    <img src="${escapeHtml(item.image_url || '')}" alt="문장 첨부 이미지" class="featured-image">
                </div>
                <div class="card-content">
                    ${body}
                </div>
            </article>
        `;
    }

    return `
        <article class="sentence-card no-image" data-sentence-id="${item.id}" data-book-id="${item.book.id}">
            ${body}
        </article>
    `;
}

async function postCountAction(
    sentenceId: number,
    action: 'like' | 'bookmark',
    delta: 1 | -1,
): Promise<number | null> {
    try {
        const response = await fetch(`${API_BASE_URL}/sentences/${sentenceId}/${action}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ delta }),
        });
        const result = await response.json();
        if (!response.ok || !result.success) return null;
        const value = action === 'like' ? result.data.likes : result.data.bookmarks;
        return Number(value);
    } catch (error) {
        console.error(error);
        return null;
    }
}

function bindFeedEvents(): void {
    const feedGrid = document.getElementById('feedGrid');
    if (!feedGrid || isFeedEventsBound) return;

    feedGrid.addEventListener('click', async (event) => {
        const target = event.target as HTMLElement;
        const card = target.closest('.sentence-card') as HTMLElement | null;
        if (!card) return;

        const sentenceIdRaw = card.getAttribute('data-sentence-id');
        const sentenceId = Number(sentenceIdRaw || '0');
        if (!Number.isFinite(sentenceId) || sentenceId <= 0) return;

        if (target.closest('.btn-bookmark')) {
            event.stopPropagation();
            if (!requireLoginRedirect('저장은 로그인 후 이용할 수 있습니다.')) return;
            const bookmarkedSet = getStoredIdSet(BOOKMARKED_STORAGE_KEY);
            const bookmarkBtn = target.closest('.btn-bookmark') as HTMLElement;
            const isActive = bookmarkBtn.classList.contains('active');
            const delta: 1 | -1 = isActive ? -1 : 1;

            const serverCount = await postCountAction(sentenceId, 'bookmark', delta);
            if (serverCount === null) return;

            bookmarkBtn.classList.toggle('active', !isActive);
            if (!isActive) bookmarkedSet.add(sentenceId);
            else bookmarkedSet.delete(sentenceId);
            saveStoredIdSet(BOOKMARKED_STORAGE_KEY, bookmarkedSet);
            return;
        }

        if (target.closest('.like-btn')) {
            event.stopPropagation();
            if (!requireLoginRedirect('좋아요는 로그인 후 이용할 수 있습니다.')) return;
            const likeBtn = target.closest('.like-btn') as HTMLElement;
            const countSpan = likeBtn.querySelector('span');
            const likedSet = getStoredIdSet(LIKED_STORAGE_KEY);
            const isActive = likeBtn.classList.contains('active');
            const delta: 1 | -1 = isActive ? -1 : 1;

            const serverCount = await postCountAction(sentenceId, 'like', delta);
            if (serverCount === null) return;

            likeBtn.classList.toggle('active', !isActive);
            if (!isActive) likedSet.add(sentenceId);
            else likedSet.delete(sentenceId);
            saveStoredIdSet(LIKED_STORAGE_KEY, likedSet);
            if (countSpan) countSpan.textContent = serverCount.toLocaleString();
            return;
        }

        if (target.closest('.comment-btn')) {
            event.stopPropagation();
            if (!requireLoginRedirect('게시글 보기는 로그인 후 이용할 수 있습니다.')) return;
            window.location.href = `/sentence-detail.html?id=${sentenceId}`;
            return;
        }

        if (target.closest('.share-btn')) {
            event.stopPropagation();
            if (!requireLoginRedirect('공유는 로그인 후 이용할 수 있습니다.')) return;
            const shareUrl = `${window.location.origin}/sentence-detail.html?id=${sentenceId}`;
            try {
                await fetch(`${API_BASE_URL}/sentences/${sentenceId}/share`, { method: 'POST' });
                if (navigator.share) {
                    await navigator.share({ title: '문장 SNS', url: shareUrl });
                } else if (navigator.clipboard) {
                    await navigator.clipboard.writeText(shareUrl);
                }
                alert('공유 링크가 준비되었습니다.');
            } catch (error) {
                console.error(error);
            }
            return;
        }

        if (target.closest('.card-book')) {
            event.stopPropagation();
            const bookEl = target.closest('.card-book') as HTMLElement;
            const bookId = bookEl.getAttribute('data-book-id');
            if (!bookId) return;
            window.location.href = `/book-detail.html?id=${bookId}`;
            return;
        }

        if (!requireLoginRedirect('게시글 보기는 로그인 후 이용할 수 있습니다.')) return;
        window.location.href = `/sentence-detail.html?id=${sentenceId}`;
    });

    isFeedEventsBound = true;
}

function applyMasonryLayout(): void {
    const feedGrid = document.getElementById('feedGrid');
    if (!feedGrid) return;

    const columns = window
        .getComputedStyle(feedGrid)
        .gridTemplateColumns.split(' ')
        .filter((v) => v && v !== '/').length || 1;
    const columnHeights = new Array<number>(columns).fill(1);

    const cards = feedGrid.querySelectorAll('.sentence-card');
    cards.forEach((card) => {
        const cardEl = card as HTMLElement;
        cardEl.style.gridColumn = 'auto';
        cardEl.style.gridRowStart = 'auto';
        cardEl.style.gridRowEnd = 'auto';

        const height = cardEl.getBoundingClientRect().height;
        const span = Math.max(1, Math.ceil(height / MASONRY_ROW_HEIGHT));

        let targetColumn = 0;
        let minHeight = columnHeights[0];
        for (let i = 1; i < columnHeights.length; i += 1) {
            if (columnHeights[i] < minHeight) {
                minHeight = columnHeights[i];
                targetColumn = i;
            }
        }

        cardEl.style.gridColumn = String(targetColumn + 1);
        cardEl.style.gridRowStart = String(columnHeights[targetColumn]);
        cardEl.style.gridRowEnd = `span ${span}`;
        columnHeights[targetColumn] += span;
    });
}

function bindMasonryImageLoad(): void {
    const feedGrid = document.getElementById('feedGrid');
    if (!feedGrid) return;

    feedGrid.querySelectorAll('.featured-image').forEach((img) => {
        const imageEl = img as HTMLImageElement;
        if (imageEl.complete) return;
        imageEl.addEventListener(
            'load',
            () => {
                applyMasonryLayout();
            },
            { once: true },
        );
    });
}

function renderFeature(feature: SentenceFeedItem | null, items: SentenceFeedItem[]): void {
    const { featureQuote, featureSource, featureStats, featureAvatars } = getFeedElements();
    if (!featureQuote || !featureSource || !featureStats || !featureAvatars) return;

    if (!feature) {
        featureQuote.textContent = '표시할 문장이 없습니다.';
        featureSource.textContent = '—';
        featureStats.textContent = '데이터가 없습니다.';
        featureAvatars.innerHTML = '';
        return;
    }

    featureQuote.textContent = `"${feature.quote}"`;
    featureSource.textContent = `— ${feature.book.author}, ${feature.book.title}`;
    featureStats.textContent = `지난 7일간 좋아요 ${feature.stats.likes.toLocaleString()}개`;

    const seen = new Set<string>();
    const avatarUrls: string[] = [];
    const maxAvatars = Math.max(0, Math.min(3, Number(feature.stats.likes || 0)));
    for (const item of items || []) {
        if (avatarUrls.length >= maxAvatars) break;
        const avatar = item.author?.avatar || '/src/images/default-profile.svg';
        if (seen.has(avatar)) continue;
        seen.add(avatar);
        avatarUrls.push(avatar);
    }
    featureAvatars.innerHTML = avatarUrls.map((url) => `<img src="${escapeHtml(url)}" alt="user">`).join('');
}

function renderTrendingTags(tags: string[]): void {
    const { trendingTags } = getFeedElements();
    if (!trendingTags) return;

    if (!tags.length) {
        trendingTags.innerHTML = '<span class="tag">#문장</span>';
        return;
    }

    trendingTags.innerHTML = tags
        .map((tag) => `<span class="tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</span>`)
        .join('');

    trendingTags.querySelectorAll('.tag').forEach((tagEl) => {
        tagEl.addEventListener('click', () => {
            const tag = (tagEl as HTMLElement).getAttribute('data-tag') || '';
            currentTag = tag;
            currentOffset = 0;
            loadSentenceFeed(true);
        });
    });
}

function renderCategoryTags(categories: string[]): void {
    const { categoryTags } = getFeedElements();
    if (!categoryTags) return;

    const allCategories = ['전체', ...categories];
    categoryTags.innerHTML = allCategories
        .map((category) => {
            const isActive = (category === '전체' && !currentCategory) || category === currentCategory;
            const label = category === '전체' ? '전체' : getCategoryLabel(category);
            return `
                <button
                    type="button"
                    class="category-chip ${isActive ? 'active' : ''}"
                    data-category="${escapeHtml(category)}"
                >
                    ${escapeHtml(label)}
                </button>
            `;
        })
        .join('');

    categoryTags.querySelectorAll('.category-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            const selected = (chip as HTMLElement).getAttribute('data-category') || '';
            currentCategory = selected === '전체' ? '' : selected;
            currentOffset = 0;
            loadSentenceFeed(true);
        });
    });
}

function renderFeed(items: SentenceFeedItem[], replace: boolean): void {
    const { feedGrid } = getFeedElements();
    if (!feedGrid) return;

    if (replace) {
        feedGrid.innerHTML = '';
    }

    if (!items.length && replace) {
        feedGrid.innerHTML = '<p class="feed-empty">표시할 문장이 없습니다.</p>';
        return;
    }

    feedGrid.insertAdjacentHTML('beforeend', items.map(getCardMarkup).join(''));
    bindMasonryImageLoad();
    applyMasonryLayout();
}

function hasMoreFeedItems(): boolean {
    if (currentTotal <= 0) return false;
    return currentOffset < currentTotal;
}

function ensureFeedFilled(): void {
    const feedGrid = document.getElementById('feedGrid');
    if (!feedGrid || isLoading || !hasMoreFeedItems()) return;
    const rect = feedGrid.getBoundingClientRect();
    if (rect.bottom < window.innerHeight + 180) {
        void loadSentenceFeed(false);
    }
}

function initFeedInfiniteScroll(): void {
    if (isFeedScrollBound) return;

    window.addEventListener('scroll', () => {
        if (isLoading || !hasMoreFeedItems()) return;
        const nearBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 320;
        if (nearBottom) {
            void loadSentenceFeed(false);
        }
    });

    isFeedScrollBound = true;
}

async function loadSentenceFeed(replace: boolean): Promise<void> {
    if (isLoading) return;
    isLoading = true;

    try {
        const params = new URLSearchParams();
        params.set('sort', currentSort);
        params.set('limit', String(PAGE_SIZE));
        params.set('offset', String(currentOffset));
        if (currentTag) {
            params.set('tag', currentTag.replace(/^#/, ''));
        }
        if (currentCategory) {
            params.set('category', currentCategory);
        }

        const response = await fetch(`${API_BASE_URL}/sentences?${params.toString()}`);
        const result: SentenceFeedResponse = await response.json();

        if (!response.ok || !result.success) {
            throw new Error('문장 피드 조회 실패');
        }

        const nextItems = result.data.items || [];
        currentTotal = Number(result.data.total || 0);

        if (replace) {
            renderFeature(result.data.feature, result.data.items || []);
            renderTrendingTags(result.data.trending_tags || []);
            renderCategoryTags(result.data.categories || []);
            currentOffset = 0;
        }

        renderFeed(nextItems, replace);
        currentOffset += nextItems.length;
        ensureFeedFilled();
    } catch (error) {
        console.error(error);
        if (replace) {
            renderFeed([], true);
        }
    } finally {
        isLoading = false;
    }
}

function initSearch(): void {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput') as HTMLInputElement | null;

    const handleSearch = (): void => {
        const keyword = searchInput?.value.trim();
        if (!keyword) return;
        window.location.href = `/search.html?q=${encodeURIComponent(keyword)}&type=sentence`;
    };

    searchBtn?.addEventListener('click', handleSearch);
    searchInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter') handleSearch();
    });
}

function initFilterTabs(): void {
    const filterTabs = document.querySelectorAll('.filter-tab');
    filterTabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            const nextSort = (tab.getAttribute('data-filter') || 'latest') as 'latest' | 'popular' | 'saved';
            currentSort = nextSort;
            currentOffset = 0;

            filterTabs.forEach((t) => t.classList.remove('active'));
            tab.classList.add('active');
            loadSentenceFeed(true);
        });
    });
}

function initFAB(): void {
    const fabBtn = document.getElementById('fabBtn');
    fabBtn?.addEventListener('click', () => {
        if (!requireLoginRedirect('게시글 작성은 로그인 후 이용할 수 있습니다.')) return;
        window.location.href = '/sentence-write.html';
    });
}

function initFromQuery(): void {
    const params = new URLSearchParams(window.location.search);
    const tag = params.get('tag');
    const category = params.get('category');
    if (tag) {
        currentTag = tag;
    }
    if (category) {
        currentCategory = category;
    }
}

function initSentenceSNS(): void {
    initFromQuery();
    initSearch();
    initFilterTabs();
    initFAB();

    applyLoginBlurGuard({
        targets: ['#feedGrid', '#fabBtn'],
        overlayContainer: '.main-grid-container',
        message: '문장 상세 보기와 문장 작성은 로그인 후 이용할 수 있습니다.',
        title: '문장 SNS 잠금',
    });

    bindFeedEvents();
    initFeedInfiniteScroll();
    loadSentenceFeed(true);

    if (!isMasonryResizeBound) {
        window.addEventListener('resize', () => {
            applyMasonryLayout();
        });
        isMasonryResizeBound = true;
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSentenceSNS);
} else {
    initSentenceSNS();
}
