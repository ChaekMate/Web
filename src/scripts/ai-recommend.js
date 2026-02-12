var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
console.log('AI Recommend Start');
const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
// 현재 시간 포맷팅 (ES5 호환)
const getCurrentTimestamp = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = ('0' + (now.getMonth() + 1)).slice(-2);
    const day = ('0' + now.getDate()).slice(-2);
    const hours = ('0' + now.getHours()).slice(-2);
    const minutes = ('0' + now.getMinutes()).slice(-2);
    return `READ ${year}.${month}.${day} ${hours}:${minutes}`;
};
// 사용자 메시지 추가
const addUserMessage = (text) => {
    const chatContent = document.getElementById('chat-content');
    if (!chatContent) {
        console.error('Chat content element not found');
        return;
    }
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message user-message';
    messageDiv.innerHTML = `
    <div class="message-avatar">ME</div>
    <div class="message-content">
      <p class="message-text user-text">${escapeHtml(text)}</p>
      <span class="message-timestamp">${getCurrentTimestamp()}</span>
    </div>
  `;
    chatContent.appendChild(messageDiv);
    scrollToBottom();
};
// AI 메시지 추가 (텍스트만)
const addAIMessage = (text) => {
    const chatContent = document.getElementById('chat-content');
    if (!chatContent) {
        console.error('Chat content element not found');
        return;
    }
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message ai-message';
    messageDiv.innerHTML = `
    <div class="message-avatar">AI</div>
    <div class="message-content">
      <p class="message-text">${escapeHtml(text)}</p>
    </div>
  `;
    chatContent.appendChild(messageDiv);
    scrollToBottom();
};
// 최근 읽은 책 업데이트
const updateRecentReads = (books) => {
    const recentReadsContainer = document.getElementById('recentReadsContainer');
    if (!recentReadsContainer || !books || books.length === 0)
        return;
    // 플레이스홀더 제거
    const placeholder = recentReadsContainer.querySelector('.recent-placeholder');
    if (placeholder) {
        placeholder.remove();
    }
    // 최대 5개까지만 표시
    const recentBooks = books.slice(0, 5);
    recentBooks.forEach(book => {
        const recentItem = document.createElement('div');
        recentItem.className = 'recent-item';
        recentItem.innerHTML = `
      <div class="recent-thumbnail">
        <img src="${escapeHtml(book.cover_image)}" alt="${escapeHtml(book.title)}">
      </div>
      <div class="recent-info">
        <h4>${escapeHtml(book.title)}</h4>
        <p>${escapeHtml(book.author)}</p>
      </div>
    `;
        // 클릭 시 책 상세 페이지로 이동
        recentItem.addEventListener('click', () => {
            location.href = `/src/pages/book-detail.html?id=${book.id}`;
        });
        recentReadsContainer.appendChild(recentItem);
    });
    // 5개 이상이면 오래된 항목 제거
    while (recentReadsContainer.children.length > 5) {
        recentReadsContainer.removeChild(recentReadsContainer.lastChild);
    }
};
// 사용자 취향 분석 업데이트
const updateUserAnalysis = (theme) => {
    const analysisContainer = document.getElementById('analysisContainer');
    if (!analysisContainer)
        return;
    // 플레이스홀더 제거
    const placeholder = analysisContainer.querySelector('.analysis-placeholder');
    if (placeholder) {
        placeholder.remove();
    }
    // 테마별 가중치 매핑
    const themeWeights = {
        'minimalism': ['미니멀리즘', '철학', '디자인'],
        'self-development': ['자기계발', '비즈니스', '리더십'],
        'healing': ['힐링', '에세이', '감성'],
        'fantasy': ['SF', '판타지', '상상력']
    };
    const themes = themeWeights[theme] || ['일반', '소설', '에세이'];
    // 기존 분석 바가 있으면 업데이트, 없으면 생성
    let analysisBars = analysisContainer.querySelector('.analysis-bars');
    if (!analysisBars) {
        analysisBars = document.createElement('div');
        analysisBars.className = 'analysis-bars';
        analysisContainer.appendChild(analysisBars);
    }
    // 분석 항목 생성
    const analysisHTML = themes.map((themeName, index) => {
        const percentage = 90 - (index * 15); // 90%, 75%, 60%
        return `
      <div class="analysis-item">
        <div class="analysis-header">
          <span>${themeName}</span>
          <span>${percentage}%</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" style="width: ${percentage}%"></div>
        </div>
      </div>
    `;
    }).join('');
    analysisBars.innerHTML = analysisHTML;
};
// AI 메시지 + 도서 추천 추가
const addAIMessageWithBooks = (text, books) => {
    const chatContent = document.getElementById('chat-content');
    if (!chatContent)
        return;
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message ai-message';
    // 도서 카드 HTML 생성
    const booksHTML = books.map(book => `
    <div class="book-card">
      <div class="book-cover">
        <img src="${escapeHtml(book.cover_image)}" alt="${escapeHtml(book.title)}">
      </div>
      <h3 class="book-title">${escapeHtml(book.title)}</h3>
      <p class="book-author">${escapeHtml(book.author)}</p>
      <div class="book-footer">
        <span class="book-price">₩${book.price.toLocaleString()}</span>
        <button class="btn-add" data-book-id="${book.id}">
          <i class="fa-solid fa-plus"></i>
        </button>
      </div>
    </div>
  `).join('');
    messageDiv.innerHTML = `
    <div class="message-avatar">AI</div>
    <div class="message-content full-width">
      <p class="message-text">${escapeHtml(text)}</p>
      <div id="recommendation-grid">
        ${booksHTML}
      </div>
    </div>
  `;
    chatContent.appendChild(messageDiv);
    scrollToBottom();
    // 사이드바 업데이트
    if (books.length > 0) {
        updateRecentReads(books);
        // 첫 번째 책의 테마로 분석 업데이트
        if (books[0].theme) {
            updateUserAnalysis(books[0].theme);
        }
    }
    // 도서 추가 버튼 이벤트 바인딩
    attachBookAddListeners();
};
// 로딩 메시지 추가
const addLoadingMessage = () => {
    const chatContent = document.getElementById('chat-content');
    if (!chatContent)
        return document.createElement('div');
    const loadingDiv = document.createElement('div');
    loadingDiv.className = 'message ai-message loading-message';
    loadingDiv.innerHTML = `
    <div class="message-avatar">AI</div>
    <div class="message-content">
      <p class="message-text">
        <i class="fa-solid fa-spinner fa-spin"></i> 책을 찾고 있습니다...
      </p>
    </div>
  `;
    chatContent.appendChild(loadingDiv);
    scrollToBottom();
    return loadingDiv;
};
// HTML 이스케이프
const escapeHtml = (text) => {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
};
// 스크롤 최하단으로
const scrollToBottom = () => {
    const chatContent = document.getElementById('chat-content');
    if (chatContent) {
        chatContent.scrollTop = chatContent.scrollHeight;
    }
};
// 환영 메시지 숨기기
const hideWelcomeMessage = () => {
    const welcomeContainer = document.querySelector('.welcome-container');
    if (welcomeContainer) {
        welcomeContainer.remove();
    }
};
// AI 추천 API 호출
const getRecommendation = (message) => __awaiter(this, void 0, void 0, function* () {
    try {
        const token = localStorage.getItem('access_token');
        const headers = {
            'Content-Type': 'application/json',
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        const response = yield fetch(`${API_BASE_URL}/recommendations/chat`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ message })
        });
        if (!response.ok) {
            throw new Error('API 호출 실패');
        }
        const data = yield response.json();
        return data;
    }
    catch (error) {
        console.error('Error:', error);
        return null;
    }
});
// 메시지 전송 처리
const handleSendMessage = (message) => __awaiter(this, void 0, void 0, function* () {
    if (!message.trim())
        return;
    // 환영 메시지 숨기기
    hideWelcomeMessage();
    // 사용자 메시지 추가
    addUserMessage(message);
    // 입력창 초기화
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.value = '';
        chatInput.style.height = 'auto';
    }
    // 로딩 메시지 표시
    const loadingMessage = addLoadingMessage();
    // AI 추천 받기
    const result = yield getRecommendation(message);
    // 로딩 메시지 제거
    loadingMessage.remove();
    if (result && result.success) {
        // AI 응답 추가
        if (result.books && result.books.length > 0) {
            addAIMessageWithBooks(result.message, result.books);
        }
        else {
            addAIMessage(result.message);
        }
    }
    else {
        // 에러 메시지
        addAIMessage('죄송합니다. 추천을 가져오는 중 문제가 발생했습니다. 다시 시도해주세요.');
    }
});
// 폼 제출 이벤트
const initChatForm = () => {
    const chatForm = document.getElementById('chatForm');
    const chatInput = document.getElementById('chatInput');
    if (!chatForm) {
        console.error('Chat form not found');
        return;
    }
    if (!chatInput) {
        console.error('Chat input not found');
        return;
    }
    // 한글 입력 중 여부 추적
    let isComposing = false;
    // 한글 조합 시작
    chatInput.addEventListener('compositionstart', () => {
        isComposing = true;
    });
    // 한글 조합 종료
    chatInput.addEventListener('compositionend', () => {
        isComposing = false;
    });
    // 폼 제출
    chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        // 한글 조합 중이면 제출하지 않음
        if (isComposing) {
            return;
        }
        const message = chatInput.value.trim();
        if (message) {
            handleSendMessage(message);
        }
    });
    // Textarea 자동 높이 조절
    chatInput.addEventListener('input', () => {
        chatInput.style.height = 'auto';
        chatInput.style.height = chatInput.scrollHeight + 'px';
    });
    // Enter 키 처리 (Shift+Enter는 줄바꿈)
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            // 한글 조합 중이면 Enter 키 무시
            if (isComposing) {
                return;
            }
            const message = chatInput.value.trim();
            if (message) {
                handleSendMessage(message);
            }
        }
    });
};
// 추천 질문 카드 클릭
const initSuggestionCards = () => {
    const suggestionCards = document.querySelectorAll('.suggestion-card');
    suggestionCards.forEach(card => {
        card.addEventListener('click', () => {
            const question = card.getAttribute('data-question');
            if (question) {
                handleSendMessage(question);
            }
        });
    });
};
// 도서 추가 버튼 이벤트
const attachBookAddListeners = () => {
    const addButtons = document.querySelectorAll('.btn-add');
    addButtons.forEach(button => {
        // 이미 이벤트가 등록되어 있으면 스킵
        if (button.hasAttribute('data-listener-attached'))
            return;
        button.setAttribute('data-listener-attached', 'true');
        button.addEventListener('click', (e) => __awaiter(this, void 0, void 0, function* () {
            e.preventDefault();
            const bookId = e.currentTarget.getAttribute('data-book-id');
            if (bookId) {
                // 북마크 추가 API 호출 (추후 구현)
                console.log('Add bookmark:', bookId);
                alert('관심 도서로 추가되었습니다!');
                // 버튼 비활성화
                const btn = e.currentTarget;
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-check"></i>';
                btn.style.backgroundColor = '#000000';
                btn.style.color = '#ffffff';
            }
        }));
    });
};
// New Session 버튼
const initNewSessionButton = () => {
    const newSessionBtn = document.querySelector('.btn-outline');
    if (newSessionBtn) {
        newSessionBtn.addEventListener('click', () => {
            if (confirm('새로운 세션을 시작하시겠습니까? 현재 대화 내용이 초기화됩니다.')) {
                location.reload();
            }
        });
    }
};
// Share Insight 버튼
const initShareButton = () => {
    const shareBtn = document.querySelector('.btn-filled');
    if (shareBtn) {
        shareBtn.addEventListener('click', () => {
            alert('인사이트 공유 기능은 준비 중입니다.');
        });
    }
};
// 사이드바 네비게이션
const initSidebarNavigation = () => {
    const navButtons = document.querySelectorAll('.nav-btn');
    const routes = ['/', '/ai-recommend', '/bookmarks', '/search'];
    navButtons.forEach((button, index) => {
        button.addEventListener('click', () => {
            // 현재 페이지가 아닌 경우에만 이동
            if (!button.classList.contains('active')) {
                location.href = routes[index] + '.html';
            }
        });
    });
};
// 프로필 클릭
const initProfileButton = () => {
    const profileImg = document.querySelector('#profile img');
    if (profileImg) {
        profileImg.addEventListener('click', () => {
            location.href = '/src/pages/mypage.html';
        });
        profileImg.style.cursor = 'pointer';
    }
};
// 초기화
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM Ready - AI Recommend Page');
    initChatForm();
    initSuggestionCards();
    initNewSessionButton();
    initShareButton();
    initSidebarNavigation();
    initProfileButton();
});
console.log('AI Recommend End');
