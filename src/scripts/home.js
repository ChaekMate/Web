var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
console.log('HOME TS START');
const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
// 베스트셀러 페이지네이션 상태
let bestsellersData = [];
let currentBestsellerPage = 0;
const BOOKS_PER_PAGE = 4;
const fetchBooks = (endpoint) => __awaiter(this, void 0, void 0, function* () {
    try {
        const response = yield fetch(API_BASE_URL + endpoint);
        const data = yield response.json();
        return data.data || [];
    }
    catch (error) {
        console.error('Error:', error);
        return [];
    }
});
// V-BOOKS 스타일 베스트셀러 렌더링
const renderBestsellers = (books, containerSelector) => {
    const container = document.querySelector(containerSelector);
    if (!container) {
        console.log('Container not found:', containerSelector);
        return;
    }
    const html = books.map((book, index) => {
        const actualRank = currentBestsellerPage * BOOKS_PER_PAGE + index + 1;
        return `
      <div class="book-card" onclick="location.href='/book-detail.html?id=${book.id}'">
        <div class="book-cover-wrapper">
          <div class="book-rank">${actualRank < 10 ? '0' + actualRank : actualRank}</div>
          <img src="${book.cover_image}" alt="${book.title}" class="book-cover">
          <button class="book-add-btn">
            <i class="fa-solid fa-plus"></i>
          </button>
        </div>
        <h4 class="book-title">${book.title}</h4>
        <p class="book-author">${book.author}</p>
      </div>
    `;
    }).join('');
    container.innerHTML = html;
    console.log('Rendered', books.length, 'bestsellers');
    // 네비게이션 버튼 상태 업데이트
    updateNavigationButtons();
};
// 베스트셀러 페이지 업데이트
const updateBestsellerPage = (direction) => {
    const totalPages = Math.ceil(bestsellersData.length / BOOKS_PER_PAGE);
    if (direction === 'prev' && currentBestsellerPage > 0) {
        currentBestsellerPage--;
    }
    else if (direction === 'next' && currentBestsellerPage < totalPages - 1) {
        currentBestsellerPage++;
    }
    const startIndex = currentBestsellerPage * BOOKS_PER_PAGE;
    const endIndex = startIndex + BOOKS_PER_PAGE;
    const booksToShow = bestsellersData.slice(startIndex, endIndex);
    renderBestsellers(booksToShow, '#book-list');
};
// 네비게이션 버튼 상태 업데이트
const updateNavigationButtons = () => {
    const prevBtn = document.querySelector('.nav-btn:first-child');
    const nextBtn = document.querySelector('.nav-btn:last-child');
    const totalPages = Math.ceil(bestsellersData.length / BOOKS_PER_PAGE);
    if (prevBtn && nextBtn) {
        prevBtn.disabled = currentBestsellerPage === 0;
        nextBtn.disabled = currentBestsellerPage >= totalPages - 1;
        // 버튼 스타일 업데이트
        prevBtn.style.opacity = currentBestsellerPage === 0 ? '0.3' : '1';
        nextBtn.style.opacity = currentBestsellerPage >= totalPages - 1 ? '0.3' : '1';
        prevBtn.style.cursor = currentBestsellerPage === 0 ? 'not-allowed' : 'pointer';
        nextBtn.style.cursor = currentBestsellerPage >= totalPages - 1 ? 'not-allowed' : 'pointer';
    }
};
// 네비게이션 버튼 이벤트 리스너 설정
const setupNavigationButtons = () => {
    const navButtons = document.querySelectorAll('.nav-btn');
    if (navButtons.length >= 2) {
        navButtons[0].addEventListener('click', () => updateBestsellerPage('prev'));
        navButtons[1].addEventListener('click', () => updateBestsellerPage('next'));
    }
};
// V-BOOKS 스타일 큐레이터 추천 렌더링
const renderCuratorPicks = (books, containerSelector) => {
    const container = document.querySelector(containerSelector);
    if (!container) {
        console.log('Container not found:', containerSelector);
        return;
    }
    const html = books.map(book => `
    <div class="book-card" onclick="location.href='/book-detail.html?id=${book.id}'">
      <div class="book-cover-wrapper">
        <img src="${book.cover_image}" alt="${book.title}" class="book-cover">
        <button class="book-add-btn">
          <i class="fa-solid fa-plus"></i>
        </button>
      </div>
      <h4 class="book-title">${book.title}</h4>
      <p class="book-author">${book.author}</p>
    </div>
  `).join('');
    container.innerHTML = html;
    console.log('Rendered', books.length, 'curator picks');
};
const loadAllBooks = () => __awaiter(this, void 0, void 0, function* () {
    console.log('Loading all books...');
    // 베스트셀러 20권, 큐레이터 추천 5권
    const popular = yield fetchBooks('/books/popular?limit=20');
    const curatorPicks = yield fetchBooks('/books/curator-picks?limit=5');
    console.log('Popular:', popular.length);
    console.log('Curator Picks:', curatorPicks.length);
    // 베스트셀러 데이터 저장
    bestsellersData = popular;
    currentBestsellerPage = 0;
    // 첫 페이지 렌더링 (1-4위)
    const firstPageBooks = bestsellersData.slice(0, BOOKS_PER_PAGE);
    renderBestsellers(firstPageBooks, '#book-list');
    // 큐레이터 추천 섹션 업데이트
    renderCuratorPicks(curatorPicks, '#curator-list');
    // 네비게이션 버튼 설정
    setupNavigationButtons();
});
// 검색 기능
const handleSearch = () => {
    const searchInput = document.getElementById('searchInput');
    if (searchInput && searchInput.value.trim()) {
        location.href = `/search.html?q=${encodeURIComponent(searchInput.value.trim())}`;
    }
};
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM READY');
    loadAllBooks();
    // Enter 키로 검색
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                handleSearch();
            }
        });
    }
});
console.log('HOME TS END');
