export {};

console.log('💬 ChaekMate Discuss 로드 완료!');
const DISCUSS_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const LOCAL_REVIEW_STORAGE_KEY = 'chaekmate_local_reviews';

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
}

const messages: Message[] = [];
let currentBook: Book | null = null;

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
    const authors = author.split('^').filter(Boolean);
    if (authors.length >= 2) return `${authors[0]} 외`;
    return authors[0] || author;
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
        // 헤더 등에서 직접 진입한 경우, 기본 플레이스홀더 상태로 사용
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
}

// ==================== 메시지 추가 ====================
function addMessage(type: 'user' | 'ai', text: string): void {
    const message: Message = {
        type,
        text,
        timestamp: new Date()
    };
    
    messages.push(message);
    renderMessage(message);
    
    // 스크롤을 최하단으로
    const chatMessages = document.getElementById('chatMessages');
    if (chatMessages) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }
}

// ==================== 메시지 렌더링 ====================
function renderMessage(message: Message): void {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return;

    // 추천 질문 제거 (첫 메시지 이후)
    const suggestedQuestions = chatMessages.querySelector('.suggested-questions');
    if (suggestedQuestions && messages.length > 1) {
        suggestedQuestions.remove();
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${message.type}-message`;
    
    const avatar = message.type === 'ai' ? '🤖' : '👤';
    
    messageDiv.innerHTML = `
        <div class="message-avatar">${avatar}</div>
        <div class="message-content">
            <div class="message-text">${message.text}</div>
        </div>
    `;
    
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

// ==================== AI 응답 생성 (더미) ====================
async function getAIResponse(userMessage: string): Promise<string> {
    // TODO: API 연동 시 실제 AI 응답 받기
    // 현재는 더미 응답 반환
    
    await new Promise(resolve => setTimeout(resolve, 1500)); // 1.5초 대기
    
    const responses = [
        '좋은 질문이네요! 이 책에서는 2026년의 주요 트렌드를 다양한 관점에서 분석하고 있습니다.',
        '저자는 AI 기술의 발전이 소비 패턴에 미치는 영향을 특히 강조하고 있습니다.',
        '이 주제는 책의 3장에서 자세히 다루어지고 있는데, 매우 흥미로운 관점을 제시합니다.',
        '네, 맞습니다. 책에서는 이러한 변화가 우리 일상에 어떤 영향을 미칠지 구체적인 사례와 함께 설명하고 있습니다.'
    ];
    
    return responses[Math.floor(Math.random() * responses.length)];
}

// ==================== 메시지 전송 ====================
async function sendMessage(text: string): Promise<void> {
    if (!text.trim()) return;

    // 사용자 메시지 추가
    addMessage('user', text);

    // 입력창 초기화
    const chatInput = document.getElementById('chatInput') as HTMLTextAreaElement;
    if (chatInput) {
        chatInput.value = '';
        chatInput.style.height = 'auto';
    }

    // 타이핑 인디케이터 표시
    showTypingIndicator();

    // AI 응답 받기 (더미)
    const aiResponse = await getAIResponse(text);

    // 타이핑 인디케이터 제거
    hideTypingIndicator();

    // AI 응답 추가
    addMessage('ai', aiResponse);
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
        btn.addEventListener('click', () => {
            const question = btn.textContent || '';
            sendMessage(question);
        });
    });

    console.log('✅ 추천 질문 초기화 완료');
}

// ==================== 도서 액션 버튼 ====================
function initBookActions(): void {
    const primaryBtn = document.querySelector('.action-btn.primary');
    const secondaryBtn = document.querySelector('.action-btn.secondary');

    primaryBtn?.addEventListener('click', () => {
        const bookId = currentBook?.id || getBookIdFromUrl();
        if (bookId) {
            window.location.href = `/book-detail.html?id=${bookId}`;
        }
    });

    secondaryBtn?.addEventListener('click', () => {
        alert('장바구니 기능은 준비 중입니다.');
    });

    console.log('✅ 도서 액션 버튼 초기화 완료');
}

// ==================== 메인 초기화 ====================
async function initDiscuss(): Promise<void> {
    console.log('🎬 ChaekMate Discuss 초기화 시작...');

    initSearch();

    await loadBookInfo();
    initChatInput();
    initSuggestedQuestions();
    initBookActions();

    console.log('✨ ChaekMate Discuss 초기화 완료!');
}

// DOMContentLoaded 이벤트에서 초기화
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDiscuss);
} else {
    initDiscuss();
}
