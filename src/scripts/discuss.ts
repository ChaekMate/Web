import { applyLoginBlurGuard } from './auth-guard.js';
import { API_BASE_URL as DISCUSS_API_BASE_URL } from './runtime-config.js';

export {};

console.log('💬 ChaekMate Discuss 로드 완료!');
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';
const DISCUSS_DEFAULT_MAX_CONTEXT_CHUNKS = 6;
const DISCUSS_DEFAULT_INCLUDE_WEB_CONTEXT = true;
const DISCUSS_DEFAULT_PROFILE_IMAGE = '/src/images/default-profile.svg';
const DISCUSS_KEYWORD_STOPWORDS = new Set([
    '지금',
    '대한',
    '대해',
    '위한',
    '위해',
    '통해',
    '관련',
    '핵심',
    '요약',
    '정리',
    '설명',
    '의미',
    '생각',
    '질문',
    '내용',
    '사람',
    '독자',
    '저자',
    '대표',
    '모두',
    '이야기',
    '가장',
    '여러',
    '우리',
    '자신',
    '한국',
    '사회',
    '시대',
    '도서',
    '책',
    '부분',
    '지점',
    '중심',
]);

interface Book {
    id: number;
    title: string;
    author: string;
    publisher: string;
    cover_image: string;
    description: string;
    price: number;
    rating: number;
    review_count?: number;
}

interface LocalStoredReview {
    bookId: number;
    rating: number;
}

interface Message {
    type: 'user' | 'ai';
    text: string;
    timestamp: Date;
    stance?: string;
    references?: string[];
    contextSources?: string[];
    contextChunkCount?: number;
    usedCachedContext?: boolean;
}

interface BookDiscussionResponse {
    success: boolean;
    discussion_id: string;
    stance: string;
    answer: string;
    references: string[];
    context_sources: string[];
    context_chunk_count: number;
    used_cached_context: boolean;
    web_search_used?: boolean;
    web_search_reference_count?: number;
    ai_provider?: string;
    ai_model?: string;
    persona_id?: string;
    persona_name?: string;
}

interface DiscussionHistoryTurn {
    user?: string;
    assistant?: string;
    provider?: string;
    model?: string;
    persona_id?: string;
    persona_name?: string;
    created_at?: string;
}

interface DiscussionHistoryBook {
    id: number;
    title: string;
    author: string;
    publisher?: string;
    cover_image?: string;
    description?: string;
    price?: number;
    rating?: number;
}

interface DiscussionHistoryDetailData {
    discussion_id: string;
    book_id: number;
    topic: string;
    turn_count: number;
    last_user_message?: string;
    last_assistant_message?: string;
    created_at?: string;
    updated_at?: string;
    book?: DiscussionHistoryBook | null;
}

interface DiscussionHistoryDetailResponse {
    success: boolean;
    data: DiscussionHistoryDetailData;
    conversation_history: DiscussionHistoryTurn[];
}

const messages: Message[] = [];
let currentBook: Book | null = null;
let discussionId: string | null = null;
let discussionTopic: string = '';
let isHistoryDiscussion = false;
let isSending = false;
const MESSAGE_COLLAPSE_THRESHOLD = 380;

// ==================== 검색 기능 ====================
function initSearch(): void {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput') as HTMLInputElement;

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

    console.log('✅ 검색 기능 초기화 완료');
}

// ==================== URL에서 도서 정보/ID 가져오기 ====================
function getBookIdFromUrl(): number | null {
    const urlParams = new URLSearchParams(window.location.search);
    const bookId = urlParams.get('book_id') || urlParams.get('id');
    if (!bookId) return null;
    const parsed = parseInt(bookId, 10);
    return Number.isNaN(parsed) ? null : parsed;
}

function getDiscussionIdFromUrl(): string | null {
    const urlParams = new URLSearchParams(window.location.search);
    const value = (urlParams.get('discussion_id') || '').trim();
    return value || null;
}

function getHistorySourceFromUrl(): boolean {
    const urlParams = new URLSearchParams(window.location.search);
    const value = (urlParams.get('from_history') || '').trim().toLowerCase();
    return value === '1' || value === 'true';
}

function getTopicFromUrl(): string {
    const urlParams = new URLSearchParams(window.location.search);
    return (urlParams.get('topic') || '').trim();
}

function syncDiscussionIdToUrl(nextDiscussionId: string | null): void {
    const url = new URL(window.location.href);
    if (nextDiscussionId) {
        url.searchParams.set('discussion_id', nextDiscussionId);
    } else {
        url.searchParams.delete('discussion_id');
    }

    if (nextDiscussionId && isHistoryDiscussion) {
        url.searchParams.set('from_history', '1');
    } else {
        url.searchParams.delete('from_history');
    }

    const query = url.searchParams.toString();
    const nextPath = query ? `${url.pathname}?${query}` : url.pathname;
    window.history.replaceState(null, '', nextPath);
}

function getCurrentPathWithQuery(): string {
    return `${window.location.pathname}${window.location.search}`;
}

function getLoginRedirectUrl(): string {
    return `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
}

function getAccessToken(): string | null {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw) return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    return token || null;
}

function getUserProfileImageUrl(): string {
    try {
        const raw = localStorage.getItem('userInfo');
        if (raw) {
            const parsed = JSON.parse(raw) as { profileImage?: string };
            if (parsed.profileImage && parsed.profileImage.trim()) {
                return parsed.profileImage.trim();
            }
        }
    } catch {
        // no-op
    }

    const headerProfileImage = document.querySelector('#user-profile-area .profile-image-wrapper img') as HTMLImageElement | null;
    if (headerProfileImage?.src) {
        return headerProfileImage.src;
    }

    return DISCUSS_DEFAULT_PROFILE_IMAGE;
}

function getApiErrorMessage(payload: any, fallback: string): string {
    if (!payload) return fallback;
    if (typeof payload.detail === 'string' && payload.detail.trim()) return payload.detail.trim();
    if (typeof payload.message === 'string' && payload.message.trim()) return payload.message.trim();
    return fallback;
}

function escapeHtml(value: string): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatMessageHtml(text: string): string {
    const escaped = escapeHtml(text || '');
    const linked = escaped.replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    return linked.replace(/\n/g, '<br>');
}

function truncateText(value: string, limit = 220): string {
    if (!value) return '';
    if (value.length <= limit) return value;
    return `${value.slice(0, limit)}...`;
}

function createFallbackBook(): Book {
    return {
        id: 0,
        title: '선택한 도서',
        author: '저자 미상',
        publisher: '',
        cover_image: '',
        description: '',
        price: 0,
        rating: 0,
    };
}

function syncSessionStatus(): void {
    const statusEl = document.getElementById('sessionStatus');
    if (!statusEl) return;

    statusEl.classList.remove('connected');

    if (!currentBook?.id) {
        statusEl.textContent = '도서를 선택하면 토론을 시작할 수 있어요';
        return;
    }

    if (discussionId && isHistoryDiscussion) {
        statusEl.textContent = '이전 토론 이어지는 중';
        statusEl.classList.add('connected');
        return;
    }

    statusEl.textContent = '새로운 토론 중';
    if (discussionId) {
        statusEl.classList.add('connected');
    }
}

function getBookFromUrl(): Book | null {
    const urlParams = new URLSearchParams(window.location.search);
    const raw = urlParams.get('book');
    if (!raw) return null;

    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.id !== 'number') return null;

        return {
            id: parsed.id,
            title: parsed.title || `도서 #${parsed.id}`,
            author: parsed.author || '저자 미상',
            publisher: parsed.publisher || '출판사 정보 없음',
            cover_image: parsed.cover_image || '',
            description: parsed.description || '도서 설명이 없습니다.',
            price: typeof parsed.price === 'number' ? parsed.price : 0,
            rating: typeof parsed.rating === 'number' ? parsed.rating : 0,
            review_count: Number.isFinite(Number(parsed.review_count)) ? Number(parsed.review_count) : undefined
        };
    } catch (error) {
        console.error('book 파라미터 파싱 실패:', error);
        return null;
    }
}

function toDisplayAuthor(author: string): string {
    if (!author) return '저자 미상';
    const formatted = author
        .split('^')
        .map((item) => item.trim())
        .filter(Boolean)
        .join(', ');
    return formatted || author.trim() || '저자 미상';
}

function toSafeRating(value: unknown): number {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 0;
    return Math.max(0, Math.min(5, numeric));
}

function toRatingStars(value: number): string {
    const rounded = Math.round(toSafeRating(value));
    return '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
}

function parseLocalStoredReview(value: unknown): LocalStoredReview | null {
    if (!value || typeof value !== 'object') return null;
    const item = value as Partial<LocalStoredReview>;
    const bookId = Number.parseInt(String(item.bookId ?? ''), 10);
    const rating = Number.parseInt(String(item.rating ?? ''), 10);

    if (!Number.isFinite(bookId) || bookId <= 0) return null;
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) return null;

    return { bookId, rating };
}

function getLocalBookRatingStats(bookId: number): { average: number; count: number } | null {
    const raw = localStorage.getItem(LOCAL_REVIEW_STORAGE_KEY);
    if (!raw) return null;

    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return null;

        const reviews = parsed
            .map(parseLocalStoredReview)
            .filter((item): item is LocalStoredReview => item !== null && item.bookId === bookId);

        if (reviews.length === 0) return null;

        const total = reviews.reduce((acc, item) => acc + item.rating, 0);
        return {
            average: total / reviews.length,
            count: reviews.length
        };
    } catch (error) {
        console.warn('로컬 리뷰 파싱 실패:', error);
        return null;
    }
}

async function fetchBookById(bookId: number): Promise<Book | null> {
    try {
        const response = await fetch(`${DISCUSS_API_BASE_URL}/books/${bookId}`);
        if (!response.ok) {
            throw new Error(`도서 조회 실패 (${response.status})`);
        }

        const result = await response.json();
        const book = result?.data;
        if (!book) return null;

        return {
            id: book.id,
            title: book.title || `도서 #${book.id}`,
            author: book.author || '저자 미상',
            publisher: book.publisher || '출판사 정보 없음',
            cover_image: book.cover_image || '',
            description: book.description || '도서 설명이 없습니다.',
            price: typeof book.price === 'number' ? book.price : 0,
            rating: typeof book.rating === 'number' ? book.rating : 0,
            review_count: Number.isFinite(Number(book.review_count)) ? Number(book.review_count) : undefined
        };
    } catch (error) {
        console.error('도서 정보 로드 실패:', error);
        return null;
    }
}

async function loadBookInfo(): Promise<void> {
    const bookFromUrl = getBookFromUrl();
    if (bookFromUrl) {
        currentBook = bookFromUrl;
        renderBookInfo(bookFromUrl);
        if (
            !bookFromUrl.publisher ||
            !bookFromUrl.description ||
            bookFromUrl.price <= 0 ||
            bookFromUrl.rating <= 0
        ) {
            const fetched = await fetchBookById(bookFromUrl.id);
            if (fetched) {
                currentBook = fetched;
                renderBookInfo(fetched);
            }
        }
        return;
    }

    const bookId = getBookIdFromUrl();
    if (!bookId) {
        return;
    }

    const fetched = await fetchBookById(bookId);
    if (!fetched) {
        console.warn('도서 정보를 불러오지 못했습니다. 기본 화면으로 유지합니다.');
        return;
    }

    currentBook = fetched;
    renderBookInfo(fetched);
}

function showBookSelectHint(show: boolean): void {
    const hint = document.getElementById('bookSelectHint');
    if (!hint) return;
    if (show) {
        hint.removeAttribute('hidden');
    } else {
        hint.setAttribute('hidden', 'true');
    }
}

function setBookActionButtonsDisabled(disabled: boolean): void {
    const detailBtn = document.getElementById('detailBtn') as HTMLButtonElement | null;
    const wishlistBtn = document.getElementById('wishlistBtnDiscuss') as HTMLButtonElement | null;
    const compareBtn = document.getElementById('compareBtnDiscuss') as HTMLButtonElement | null;

    if (detailBtn) detailBtn.disabled = disabled;
    if (wishlistBtn) wishlistBtn.disabled = disabled;
    if (compareBtn) compareBtn.disabled = disabled;
}

function setBookSelectionMode(hasBook: boolean): void {
    const selectionArea = document.getElementById('discussBookSelection');
    const infoCard = document.getElementById('bookInfoCard');
    const bookSidebar = document.querySelector('.book-sidebar');

    if (selectionArea) {
        selectionArea.style.display = hasBook ? 'none' : 'block';
    }
    if (infoCard) {
        infoCard.style.display = hasBook ? 'flex' : 'none';
    }
    if (bookSidebar) {
        bookSidebar.classList.toggle('selection-mode', !hasBook);
    }
}

function renderBookEmptyState(): void {
    const bookCover = document.getElementById('bookCover') as HTMLImageElement | null;
    const bookTitle = document.getElementById('bookTitle');
    const bookAuthor = document.getElementById('bookAuthor');
    const bookPublisher = document.getElementById('bookPublisher');
    const bookPrice = document.getElementById('bookPrice');
    const bookRatingStars = document.getElementById('bookRatingStars');
    const bookRating = document.getElementById('bookRating');
    const bookDescription = document.getElementById('bookDescription');
    const chatSubtitle = document.querySelector('.chat-subtitle');

    if (bookCover) {
        bookCover.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='280'%3E%3Crect fill='%23ddd' width='200' height='280'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%23999' font-size='14'%3E책 표지%3C/text%3E%3C/svg%3E";
    }
    if (bookTitle) bookTitle.textContent = '토론할 도서를 선택해주세요';
    if (bookAuthor) bookAuthor.textContent = '도서 미선택';
    if (bookPublisher) bookPublisher.textContent = '';
    if (bookPrice) bookPrice.textContent = '-';
    if (bookRatingStars) bookRatingStars.textContent = '☆☆☆☆☆';
    if (bookRating) bookRating.textContent = '0.0';
    if (bookDescription) bookDescription.textContent = '좌측 버튼으로 전체 도서 페이지로 이동해 토론할 책을 선택해주세요.';
    if (chatSubtitle) chatSubtitle.textContent = '도서를 선택하면 맞춤 토론 질문을 시작할 수 있어요';

    setBookSelectionMode(false);
    showBookSelectHint(true);
    setBookActionButtonsDisabled(true);
    syncSessionStatus();
}

function resetChatToInitial(book: Book): void {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return;

    messages.length = 0;
    chatMessages.innerHTML = `
        <div class="message ai-message">
            <div class="message-avatar">🤖</div>
            <div class="message-content">
                <div class="message-text">
                    안녕하세요! 이 책에 대해 무엇이든 물어보세요.
                    책의 내용, 저자의 의도, 핵심 메시지 등 다양한 주제로 토론할 수 있습니다.
                </div>
            </div>
        </div>
        <div class="suggested-questions" id="suggestedQuestions">
            <p class="suggested-title">💡 이런 질문은 어때요?</p>
        </div>
    `;

    renderInitialDiscussMessage(book);
    renderDynamicSuggestedQuestions(book);
    initSuggestedQuestions();
}

// ==================== 도서 정보 렌더링 ====================
function renderBookInfo(book: Book): void {
    const bookCover = document.getElementById('bookCover') as HTMLImageElement;
    const bookTitle = document.getElementById('bookTitle');
    const bookAuthor = document.getElementById('bookAuthor');
    const bookPublisher = document.getElementById('bookPublisher');
    const bookPrice = document.getElementById('bookPrice');
    const bookRatingStars = document.getElementById('bookRatingStars');
    const bookRating = document.getElementById('bookRating');
    const bookDescription = document.getElementById('bookDescription');
    const localStats = getLocalBookRatingStats(book.id);
    const displayRating = localStats ? toSafeRating(localStats.average) : 0;

    if (bookCover) {
        bookCover.src = book.cover_image || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='280'%3E%3Crect fill='%23ddd' width='200' height='280'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%23999' font-size='14'%3E이미지 없음%3C/text%3E%3C/svg%3E";
    }
    if (bookTitle) bookTitle.textContent = book.title;
    if (bookAuthor) bookAuthor.textContent = toDisplayAuthor(book.author);
    if (bookPublisher) bookPublisher.textContent = book.publisher;
    if (bookPrice) bookPrice.textContent = book.price.toLocaleString() + '원';
    if (bookRatingStars) bookRatingStars.textContent = toRatingStars(displayRating);
    if (bookRating) bookRating.textContent = displayRating.toFixed(1);
    if (bookDescription) bookDescription.textContent = book.description;

    const chatSubtitle = document.querySelector('.chat-subtitle');
    if (chatSubtitle) {
        chatSubtitle.textContent = `"${book.title}"에 대해 궁금한 점을 물어보세요`;
    }

    if (!discussionTopic) {
        discussionTopic = `${book.title} 독서 토론`;
    }

    setBookSelectionMode(true);
    showBookSelectHint(false);
    setBookActionButtonsDisabled(false);
    syncSessionStatus();

    if (messages.length === 0) {
        renderInitialDiscussMessage(book);
        renderDynamicSuggestedQuestions(book);
        initSuggestedQuestions();
    }
}

function renderInitialDiscussMessage(book: Book): void {
    const firstAiMessage = document.querySelector('#chatMessages .ai-message .message-text') as HTMLElement | null;
    if (!firstAiMessage) return;

    const displayAuthor = toDisplayAuthor(book.author);
    firstAiMessage.textContent = `"${book.title}" (${displayAuthor})에 대해 무엇이든 물어보세요. 핵심 메시지, 관점 차이, 적용 방법까지 함께 토론해드릴게요.`;
}

function extractDiscussKeywords(description: string): string[] {
    if (!description) return [];
    const tokens = description
        .replace(/[^0-9a-zA-Z가-힣\s]/g, ' ')
        .split(/\s+/)
        .map((token) => token.trim())
        .map((token) => token.replace(/(으로|로|에서|에게|부터|까지|처럼|보다|만|도)$/u, '').trim())
        .filter((token) => token.length >= 2)
        .filter((token) => !DISCUSS_KEYWORD_STOPWORDS.has(token));

    const unique: string[] = [];
    for (const token of tokens) {
        if (unique.includes(token)) continue;
        unique.push(token);
        if (unique.length >= 4) break;
    }
    return unique;
}

function buildDynamicDiscussQuestions(book: Book): string[] {
    const title = book.title || '이 책';
    return [
        `${title}를 처음 읽는 사람 기준으로 핵심 내용을 쉽게 설명해줘`,
        `저자가 이 책에서 가장 중요하게 말하는 내용이 뭐야?`,
        `이 책을 읽고 내가 더 생각해볼 만한 지점은 뭐가 있을까?`,
        `이 책에서 특히 눈여겨보면 좋을 부분은 뭐야?`,
    ];
}

function renderDynamicSuggestedQuestions(book: Book): void {
    const suggestedQuestions = document.getElementById('suggestedQuestions');
    if (!suggestedQuestions) return;

    const titleEl = suggestedQuestions.querySelector('.suggested-title');
    const questions = buildDynamicDiscussQuestions(book);

    const buttonsHtml = questions
        .map((question) => `<button class="question-btn">${question}</button>`)
        .join('');

    suggestedQuestions.innerHTML = `${titleEl ? titleEl.outerHTML : '<p class="suggested-title">💡 이런 질문은 어때요?</p>'}${buttonsHtml}`;
}

// ==================== 메시지 추가 ====================
function addMessage(type: 'user' | 'ai', text: string, meta: Partial<Message> = {}): void {
    const message: Message = {
        type,
        text,
        timestamp: new Date(),
        stance: meta.stance,
        references: meta.references,
        contextSources: meta.contextSources,
        contextChunkCount: meta.contextChunkCount,
        usedCachedContext: meta.usedCachedContext,
    };

    messages.push(message);
    renderMessage(message);

    const chatMessages = document.getElementById('chatMessages');
    if (chatMessages) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }
}

// ==================== 메시지 렌더링 ====================
function renderMessage(message: Message): void {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return;

    const suggestedQuestions = chatMessages.querySelector('.suggested-questions');
    if (suggestedQuestions && messages.length > 1) {
        suggestedQuestions.remove();
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${message.type}-message`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    if (message.type === 'ai') {
        avatar.textContent = '🤖';
    } else {
        avatar.innerHTML = `<img class="user-avatar-image" src="${escapeHtml(getUserProfileImageUrl())}" alt="내 프로필 이미지">`;
        const avatarImg = avatar.querySelector('.user-avatar-image') as HTMLImageElement | null;
        if (avatarImg) {
            avatarImg.addEventListener('error', () => {
                avatarImg.src = DISCUSS_DEFAULT_PROFILE_IMAGE;
            });
        }
    }

    const content = document.createElement('div');
    content.className = 'message-content';

    const text = document.createElement('div');
    text.className = 'message-text';
    text.innerHTML = formatMessageHtml(message.text);

    const shouldCollapse = message.type === 'ai' && (message.text || '').length > MESSAGE_COLLAPSE_THRESHOLD;
    if (shouldCollapse) {
        text.classList.add('message-text-collapsed');
    }

    content.appendChild(text);

    if (shouldCollapse) {
        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'message-expand-btn';
        expandBtn.textContent = '더보기';
        expandBtn.addEventListener('click', () => {
            const collapsed = text.classList.toggle('message-text-collapsed');
            expandBtn.textContent = collapsed ? '더보기' : '접기';
        });
        content.appendChild(expandBtn);
    }

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(content);
    chatMessages.appendChild(messageDiv);
}

// ==================== 타이핑 인디케이터 ====================
function showTypingIndicator(): HTMLElement {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return document.createElement('div');

    const typingDiv = document.createElement('div');
    typingDiv.className = 'message ai-message';
    typingDiv.id = 'typing-indicator';
    typingDiv.innerHTML = `
        <div class="message-avatar">🤖</div>
        <div class="message-content">
            <div class="message-text">
                <div class="typing-indicator">
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                </div>
            </div>
        </div>
    `;
    
    chatMessages.appendChild(typingDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    
    return typingDiv;
}

function hideTypingIndicator(): void {
    const typingIndicator = document.getElementById('typing-indicator');
    if (typingIndicator) {
        typingIndicator.remove();
    }
}

function setInputSendingState(sending: boolean): void {
    const chatInput = document.getElementById('chatInput') as HTMLTextAreaElement | null;
    const sendBtn = document.getElementById('sendBtn') as HTMLButtonElement | null;

    if (chatInput) {
        chatInput.disabled = sending;
        if (sending) {
            chatInput.setAttribute('aria-busy', 'true');
        } else {
            chatInput.removeAttribute('aria-busy');
        }
    }
    if (sendBtn) {
        sendBtn.disabled = sending;
    }
}

function mapHistoryBookToBook(book: DiscussionHistoryBook): Book {
    return {
        id: Number(book.id || 0),
        title: book.title || `도서 #${book.id}`,
        author: book.author || '저자 미상',
        publisher: book.publisher || '출판사 정보 없음',
        cover_image: book.cover_image || '',
        description: book.description || '도서 설명이 없습니다.',
        price: Number(book.price || 0),
        rating: Number(book.rating || 0),
        review_count: undefined,
    };
}

function renderMessagesFromDiscussionHistory(turns: DiscussionHistoryTurn[]): void {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return;

    messages.length = 0;
    chatMessages.innerHTML = '';

    if (!Array.isArray(turns) || turns.length === 0) {
        resetChatToInitial(currentBook || createFallbackBook());
        return;
    }

    turns.forEach((turn) => {
        const userText = String(turn.user || '').trim();
        const assistantText = String(turn.assistant || '').trim();

        if (userText) addMessage('user', userText);
        if (assistantText) addMessage('ai', assistantText);
    });

}

async function fetchDiscussionHistoryDetail(
    token: string,
    targetDiscussionId: string,
): Promise<DiscussionHistoryDetailResponse> {
    let response: Response;
    try {
        response = await fetch(`${DISCUSS_API_BASE_URL}/recommendations/discuss/history/${encodeURIComponent(targetDiscussionId)}`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
    } catch (error) {
        console.error('토론 히스토리 상세 조회 네트워크 오류:', error);
        throw new Error('NETWORK_ERROR');
    }

    const payload = await response.json().catch(() => null);
    if (response.status === 401) {
        throw new Error('LOGIN_REQUIRED');
    }
    if (response.status === 404) {
        throw new Error('DISCUSSION_NOT_FOUND');
    }
    if (!response.ok || !payload?.success || !payload?.data) {
        throw new Error('DISCUSSION_HISTORY_FAILED');
    }

    return payload as DiscussionHistoryDetailResponse;
}

async function hydrateDiscussionFromHistory(): Promise<void> {
    if (!discussionId) return;

    const token = getAccessToken();
    if (!token) return;

    try {
        const detail = await fetchDiscussionHistoryDetail(token, discussionId);
        const detailData = detail.data;

        if (detailData?.book?.id) {
            const historyBook = mapHistoryBookToBook(detailData.book);
            currentBook = historyBook;
            renderBookInfo(historyBook);
        } else if (!currentBook?.id && detailData?.book_id) {
            const fetched = await fetchBookById(detailData.book_id);
            if (fetched) {
                currentBook = fetched;
                renderBookInfo(fetched);
            }
        }

        if (detailData?.topic) {
            discussionTopic = detailData.topic;
        }
        renderMessagesFromDiscussionHistory(detail.conversation_history || []);
        syncSessionStatus();
    } catch (error) {
        if (error instanceof Error && error.message === 'DISCUSSION_NOT_FOUND') {
            discussionId = null;
            isHistoryDiscussion = false;
            syncDiscussionIdToUrl(null);
            syncSessionStatus();
            return;
        }
        if (error instanceof Error && error.message === 'LOGIN_REQUIRED') {
            return;
        }
        console.error('토론 히스토리 복원 실패:', error);
    }
}

async function requestDiscussion(userMessage: string, canRetry = true): Promise<BookDiscussionResponse> {
    const token = getAccessToken();
    if (!token) {
        throw new Error('LOGIN_REQUIRED');
    }
    if (!currentBook?.id) {
        throw new Error('BOOK_REQUIRED');
    }

    const payload: Record<string, unknown> = {
        user_message: userMessage,
        include_web_context: DISCUSS_DEFAULT_INCLUDE_WEB_CONTEXT
    };

    if (discussionId) {
        payload.discussion_id = discussionId;
        if (discussionTopic) {
            payload.topic = discussionTopic;
        }
    } else {
        payload.book_id = currentBook.id;
        payload.topic = discussionTopic || `${currentBook.title} 독서 토론`;
        payload.max_context_chunks = DISCUSS_DEFAULT_MAX_CONTEXT_CHUNKS;
    }

    let response: Response;
    try {
        response = await fetch(`${DISCUSS_API_BASE_URL}/recommendations/discuss/book`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });
    } catch (error) {
        console.error('토론 API 네트워크 오류:', error);
        throw new Error('NETWORK_ERROR');
    }

    const raw = await response.json().catch(() => null);
    if (!response.ok) {
        if (response.status === 401) {
            throw new Error('LOGIN_REQUIRED');
        }
        if (response.status === 404 && discussionId && canRetry) {
            discussionId = null;
            syncDiscussionIdToUrl(null);
            syncSessionStatus();
            return requestDiscussion(userMessage, false);
        }
        const detail = typeof raw?.detail === 'string' ? raw.detail : '토론 요청에 실패했습니다.';
        throw new Error(detail);
    }

    const result = raw as BookDiscussionResponse;
    if (!result?.success || !result?.discussion_id) {
        throw new Error('AI 응답 형식이 올바르지 않습니다.');
    }

    discussionId = result.discussion_id;
    syncDiscussionIdToUrl(discussionId);
    syncSessionStatus();
    console.log(
        `🌐 토론 웹검색 사용 여부: ${Boolean(result.web_search_used)} (refs=${Number(result.web_search_reference_count || 0)})`,
    );

    if (!discussionTopic) {
        discussionTopic = `${currentBook.title} 독서 토론`;
    }

    if (result.ai_provider || result.ai_model) {
        console.log(`🤖 토론 응답 모델: ${result.ai_provider || '-'} / ${result.ai_model || '-'}`);
    }

    return result;
}

function resolveDiscussErrorMessage(error: unknown): string {
    if (!(error instanceof Error)) {
        return '응답 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
    }

    if (error.message === 'LOGIN_REQUIRED') {
        return '로그인이 필요합니다. 로그인 후 다시 토론을 진행해주세요.';
    }
    if (error.message === 'BOOK_REQUIRED') {
        return '토론할 도서를 먼저 선택해주세요.';
    }
    if (error.message === 'NETWORK_ERROR') {
        return '서버에 연결하지 못했습니다. 백엔드 서버 실행 상태를 확인해주세요.';
    }
    return error.message || '토론 중 오류가 발생했습니다.';
}

// ==================== 메시지 전송 ====================
async function sendMessage(text: string): Promise<void> {
    if (isSending) return;
    if (!text.trim()) return;
    if (!currentBook?.id) {
        addMessage('ai', '토론할 도서를 먼저 선택해주세요.');
        return;
    }

    // 사용자 메시지 추가
    addMessage('user', text);

    // 입력창 초기화
    const chatInput = document.getElementById('chatInput') as HTMLTextAreaElement;
    if (chatInput) {
        chatInput.value = '';
        chatInput.style.height = 'auto';
    }

    isSending = true;
    setInputSendingState(true);

    // 타이핑 인디케이터 표시
    showTypingIndicator();

    try {
        const result = await requestDiscussion(text.trim());
        hideTypingIndicator();
        addMessage('ai', result.answer || '답변을 받지 못했습니다.', {
            stance: result.stance,
            references: result.references || [],
            contextSources: result.context_sources || [],
            contextChunkCount: result.context_chunk_count,
            usedCachedContext: result.used_cached_context,
        });
    } catch (error) {
        hideTypingIndicator();
        const errorMessage = resolveDiscussErrorMessage(error);
        addMessage('ai', errorMessage);

        if (error instanceof Error && error.message === 'LOGIN_REQUIRED') {
            const shouldMove = window.confirm('로그인이 필요한 기능입니다. 로그인 페이지로 이동할까요?');
            if (shouldMove) {
                window.location.href = getLoginRedirectUrl();
            }
        }
    } finally {
        isSending = false;
        setInputSendingState(false);
    }
}

function submitSuggestedQuestion(question: string): void {
    const normalized = String(question || '').trim();
    if (!normalized) return;

    const chatInput = document.getElementById('chatInput') as HTMLTextAreaElement | null;
    const sendBtn = document.getElementById('sendBtn') as HTMLButtonElement | null;

    if (!chatInput || !sendBtn) {
        sendMessage(normalized);
        return;
    }

    chatInput.value = normalized;
    chatInput.style.height = 'auto';
    chatInput.style.height = `${chatInput.scrollHeight}px`;
    chatInput.focus();
    sendBtn.click();
}

// ==================== 입력 이벤트 ====================
function initChatInput(): void {
    const chatInput = document.getElementById('chatInput') as HTMLTextAreaElement;
    const sendBtn = document.getElementById('sendBtn');

    // 자동 높이 조절
    chatInput?.addEventListener('input', () => {
        chatInput.style.height = 'auto';
        chatInput.style.height = chatInput.scrollHeight + 'px';
    });

    // Enter 키로 전송 (Shift + Enter는 줄바꿈)
    chatInput?.addEventListener('keypress', (e: KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage(chatInput.value);
        }
    });

    // 전송 버튼 클릭
    sendBtn?.addEventListener('click', () => {
        if (chatInput) {
            sendMessage(chatInput.value);
        }
    });

    console.log('✅ 채팅 입력 초기화 완료');
}

// ==================== 추천 질문 클릭 ====================
function initSuggestedQuestions(): void {
    const questionBtns = document.querySelectorAll('.question-btn');

    questionBtns.forEach(btn => {
        if ((btn as HTMLButtonElement).dataset.bound === 'true') {
            return;
        }

        (btn as HTMLButtonElement).dataset.bound = 'true';
        btn.addEventListener('click', () => {
            const question = btn.textContent || '';
            submitSuggestedQuestion(question);
        });
    });

    console.log('✅ 추천 질문 초기화 완료');
}

// ==================== 도서 액션 버튼 ====================
async function addCurrentBookToWishlist(): Promise<void> {
    if (!currentBook?.id) {
        window.alert('먼저 도서를 선택해주세요.');
        return;
    }

    const token = getAccessToken();
    if (!token) {
        const shouldMove = window.confirm('로그인 후 위시리스트에 추가할 수 있습니다. 로그인 페이지로 이동할까요?');
        if (shouldMove) {
            window.location.href = getLoginRedirectUrl();
        }
        return;
    }

    try {
        const response = await fetch(`${DISCUSS_API_BASE_URL}/wishlist`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ book_id: currentBook.id }),
        });

        if (response.status === 401) {
            const shouldMove = window.confirm('로그인 세션이 만료되었습니다. 다시 로그인할까요?');
            if (shouldMove) {
                window.location.href = getLoginRedirectUrl();
            }
            return;
        }

        if (!response.ok) {
            const payload = await response.json().catch(() => null);
            window.alert(getApiErrorMessage(payload, '위시리스트 추가에 실패했습니다.'));
            return;
        }

        window.alert('위시리스트에 추가되었습니다.');
    } catch (error) {
        console.error('위시리스트 추가 실패:', error);
        window.alert('위시리스트 추가 중 오류가 발생했습니다.');
    }
}

function buildCompareBookPayload(book: Book): string {
    return encodeURIComponent(JSON.stringify({
        id: book.id,
        title: book.title,
        author: book.author,
        cover_image: book.cover_image,
        description: book.description || '',
        price: book.price,
        rating: book.rating,
    }));
}

function initBookActions(): void {
    const detailBtn = document.getElementById('detailBtn');
    const wishlistBtn = document.getElementById('wishlistBtnDiscuss');
    const compareBtn = document.getElementById('compareBtnDiscuss');
    const goAllBooksBtn = document.getElementById('goAllBooksBtn');
    const discussSelectSlot = document.getElementById('discussSelectSlot');

    detailBtn?.addEventListener('click', () => {
        if (!currentBook?.id) return;
        window.location.href = `/book-detail.html?id=${currentBook.id}`;
    });

    wishlistBtn?.addEventListener('click', async () => {
        await addCurrentBookToWishlist();
    });

    compareBtn?.addEventListener('click', () => {
        if (!currentBook?.id) return;
        const ids = encodeURIComponent(String(currentBook.id));
        const bookPayload = buildCompareBookPayload(currentBook);
        window.location.href = `/compare.html?ids=${ids}&book=${bookPayload}`;
    });

    goAllBooksBtn?.addEventListener('click', () => {
        window.location.href = '/all-book.html?source=discuss';
    });

    const moveToAllBooks = (): void => {
        window.location.href = '/all-book.html?source=discuss';
    };
    discussSelectSlot?.addEventListener('click', moveToAllBooks);
    discussSelectSlot?.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            moveToAllBooks();
        }
    });

    console.log('✅ 도서 액션 버튼 초기화 완료');
}

function initSessionControls(): void {
    const resetBtn = document.getElementById('resetDiscussionBtn');
    const historyBtn = document.getElementById('discussHistoryBtn');

    historyBtn?.addEventListener('click', () => {
        window.location.href = '/discuss-history.html';
    });

    resetBtn?.addEventListener('click', () => {
        discussionId = null;
        isHistoryDiscussion = false;
        syncDiscussionIdToUrl(null);
        syncSessionStatus();

        const chatInput = document.getElementById('chatInput') as HTMLTextAreaElement | null;
        if (chatInput) {
            chatInput.value = '';
            chatInput.style.height = 'auto';
        }

        if (currentBook?.id) {
            resetChatToInitial(currentBook);
            return;
        }

        renderBookEmptyState();
        resetChatToInitial(createFallbackBook());
    });
}

// ==================== 메인 초기화 ====================
async function initDiscuss(): Promise<void> {
    console.log('🎬 ChaekMate Discuss 초기화 시작...');
    discussionId = getDiscussionIdFromUrl();
    discussionTopic = getTopicFromUrl();
    isHistoryDiscussion = getHistorySourceFromUrl();

    initSearch();

    const guestLocked = applyLoginBlurGuard({
        targets: ['.discuss-container'],
        overlayContainer: '.main',
        message: 'AI 책토론은 로그인 후 이용할 수 있습니다.',
        title: 'AI 기능 잠금',
    });
    if (guestLocked) return;

    await loadBookInfo();
    await hydrateDiscussionFromHistory();

    if (!currentBook?.id) {
        renderBookEmptyState();
        resetChatToInitial(createFallbackBook());
    } else {
        syncSessionStatus();
    }

    initChatInput();
    initSuggestedQuestions();
    initBookActions();
    initSessionControls();

    console.log('✨ ChaekMate Discuss 초기화 완료!');
}

// DOMContentLoaded 이벤트에서 초기화
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDiscuss);
} else {
    initDiscuss();
}
