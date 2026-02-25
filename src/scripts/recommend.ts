export { };
console.log('📖 ChaekMate Recommend 로드 완료!');

// ==================== API 설정 ====================
const API_BASE_URL = 'http://localhost:8000/api/v1';

// ==================== 인터페이스 ====================
interface BookAPI {
    id: number;
    title: string;
    author: string;
    publisher: string;
    price: number;
    cover_image: string;
    rating?: number;
    description?: string;
    ranking?: number;
    ranking_change?: number | null;
}

interface CuratorPickResponse {
    success: boolean;
    data: BookWithCurator[];
}

interface BookWithCurator extends BookAPI {
    curator_name?: string;
    curator_specialty?: string;
    curator_avatar?: string;
    curator_comment?: string;
}

interface AgeBookResponse {
    success: boolean;
    age: string;
    data: BookAPI[];
}

interface PopularBookResponse {
    success: boolean;
    data: BookAPI[];
}

function escapeHtml(value: string): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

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
        if (e.key === 'Enter') {
            handleSearch();
        }
    });

    console.log('✅ 검색 기능 초기화 완료');
}

// ==================== 큐레이터 추천 로드 ====================
async function loadCuratorPicks(): Promise<void> {
    try {
        console.log('🔄 큐레이터 추천 로딩 중...');

        const response = await fetch(`${API_BASE_URL}/books/curator-picks?limit=3`);

        if (!response.ok) {
            throw new Error('Failed to fetch curator picks');
        }

        const result: CuratorPickResponse = await response.json();

        console.log('📦 API 응답:', result);

        if (result.success && result.data.length > 0) {
            renderCuratorPicks(result.data);
        } else {
            console.warn('⚠️ 큐레이터 추천 데이터 없음');
        }

        console.log('✅ 큐레이터 추천 로드 완료:', result.data.length);
    } catch (error) {
        console.error('❌ 큐레이터 추천 로드 실패:', error);
        // 폴백: 더미 데이터 표시
        renderCuratorPicksFallback();
    }
}

// ==================== 큐레이터 추천 렌더링 ====================
function renderCuratorPicks(books: BookWithCurator[]): void {
    const curatorPicks = document.querySelector('.curator-picks');
    if (!curatorPicks) return;

    console.log('📚 큐레이터 추천 렌더링 시작:', books);

    curatorPicks.innerHTML = books.map((book) => {
        // ✅ API에서 받은 실제 큐레이터 정보 사용 (더미 데이터 사용 안 함)
        const curatorName = escapeHtml(book.curator_name || '큐레이터');
        const curatorSpecialty = escapeHtml(book.curator_specialty || '도서 전문');
        const curatorAvatar = escapeHtml(book.curator_avatar || '책');
        const curatorComment = escapeHtml(book.curator_comment || '이 책을 추천합니다.');
        const bookTitle = escapeHtml(book.title || '제목 없음');
        const bookAuthor = escapeHtml(book.author || '작자 미상');
        const bookPublisher = escapeHtml(book.publisher || '출판사 정보 없음');
        const bookCover = escapeHtml(
            book.cover_image ||
            "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='140'%3E%3Crect fill='%23ddd' width='100' height='140'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%23999' font-size='14'%3E책 표지%3C/text%3E%3C/svg%3E",
        );
        const bookPrice = Number.isFinite(book.price) ? `${book.price.toLocaleString()}원` : '-';

        console.log(`✅ ${bookTitle}`);
        console.log(`   큐레이터: ${curatorName} (${curatorSpecialty})`);
        console.log(`   멘트: ${curatorComment.substring(0, 50)}...`);

        return `
            <div class="curator-card">
                <div class="curator-info">
                    <div class="curator-avatar">${curatorAvatar}</div>
                    <div class="curator-name">
                        <strong>${curatorName}</strong> 큐레이터
                        <span>${curatorSpecialty}</span>
                    </div>
                </div>
                <div class="curator-comment">
                    "${curatorComment}"
                </div>
                <div class="curator-book" data-book-id="${book.id}">
                    <div class="book-cover-small">
                        <img src="${bookCover}" 
                             alt="${bookTitle}"
                             onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'100\' height=\'140\'%3E%3Crect fill=\'%23ddd\' width=\'100\' height=\'140\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dy=\'.3em\' fill=\'%23999\' font-size=\'14\'%3E책 표지%3C/text%3E%3C/svg%3E'">
                    </div>
                    <div class="book-info-small">
                        <h4>${bookTitle}</h4>
                        <p>${bookAuthor} · ${bookPublisher}</p>
                        <p class="price">${bookPrice}</p>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    // 클릭 이벤트 재등록
    initCuratorBooks();

    console.log('✨ 큐레이터 카드 렌더링 완료');
}

// ==================== 폴백 렌더링 (API 실패 시) ====================
function renderCuratorPicksFallback(): void {
    const curatorPicks = document.querySelector('.curator-picks');
    if (!curatorPicks) return;

    console.log('⚠️ 폴백 데이터 사용');

    curatorPicks.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 40px;">
            <p style="color: #666;">큐레이터 추천을 불러오는 중입니다...</p>
        </div>
    `;
}

// ==================== 테마 카드 클릭 ====================
function initThemeCards(): void {
    const themeCards = document.querySelectorAll('.theme-card-minimal[data-theme], .theme-card[data-theme]') as NodeListOf<HTMLElement>;

    themeCards.forEach((card: HTMLElement) => {
        const themeKey = card.getAttribute('data-theme') || 'work';
        const goThemePage = (): void => {
            console.log('테마 클릭:', themeKey);
            window.location.href = `/theme-recommend.html?theme=${encodeURIComponent(themeKey)}`;
        };

        card.addEventListener('click', goThemePage);
        card.addEventListener('keydown', (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                goThemePage();
            }
        });

        if (!card.hasAttribute('tabindex')) {
            card.setAttribute('tabindex', '0');
        }
        card.setAttribute('role', 'button');
    });

    console.log('✅ 테마 카드 초기화 완료');
}

// ==================== 큐레이터 추천 도서 클릭 ====================
function initCuratorBooks(): void {
    const curatorBooks = document.querySelectorAll('.curator-book');

    curatorBooks.forEach(book => {
        book.addEventListener('click', () => {
            const bookTitle = book.querySelector('h4')?.textContent;
            const bookId = book.getAttribute('data-book-id') || '1';

            console.log('큐레이터 추천 도서 클릭:', bookTitle);
            window.location.href = `/book-detail.html?id=${bookId}`;
        });
    });

    console.log('✅ 큐레이터 추천 초기화 완료');
}

// ==================== 연령별 추천 로드 ====================
async function loadAgeBooks(age: string): Promise<void> {
    try {
        const response = await fetch(`${API_BASE_URL}/books/by-age?age=${age}&limit=5`);

        if (!response.ok) {
            throw new Error('Failed to fetch age books');
        }

        const result: AgeBookResponse = await response.json();

        if (result.success && result.data.length > 0) {
            renderAgeBooks(result.data, age);
        }

        console.log(`✅ ${age} 연령별 추천 로드 완료:`, result.data.length);
    } catch (error) {
        console.error(`❌ ${age} 연령별 추천 로드 실패:`, error);
    }
}

// ==================== 연령별 추천 렌더링 ====================
function renderAgeBooks(books: BookAPI[], age: string): void {
    const ageBooks = document.getElementById('ageBooks');
    if (!ageBooks) return;

    // 해당 연령대 그리드 찾기
    const targetGrid = ageBooks.querySelector(`[data-age="${age}"]`);
    if (!targetGrid) return;

    targetGrid.innerHTML = books.map(book => `
        <div class="book-card" data-book-id="${book.id}">
            <div class="book-cover">
                <img src="${book.cover_image || 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'200\' height=\'280\'%3E%3Crect fill=\'%23ddd\' width=\'200\' height=\'280\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dy=\'.3em\' fill=\'%23999\' font-size=\'14\'%3E책 표지%3C/text%3E%3C/svg%3E'}" alt="${book.title}">
            </div>
            <div class="book-info">
                <h3>${book.title}</h3>
                <p class="book-author">${book.author}</p>
            </div>
        </div>
    `).join('');

    // 클릭 이벤트 재등록
    initBookCards();
}

// ==================== 연령별 탭 ====================
function initAgeTabs(): void {
    const ageTabs = document.querySelectorAll('.age-tab');
    const ageBookGroups = document.querySelectorAll('.age-books .books-grid');

    ageTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const age = tab.getAttribute('data-age');
            if (!age) return;

            // 탭 활성화
            ageTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            // 책 목록 표시
            ageBookGroups.forEach(group => {
                const groupElement = group as HTMLElement;
                const groupAge = groupElement.getAttribute('data-age');

                groupElement.style.display = (groupAge === age) ? 'grid' : 'none';
            });

            // API 호출 - 데이터가 없는 경우만
            const targetGrid = document.querySelector(`[data-age="${age}"]`);
            if (targetGrid && targetGrid.children.length === 0) {
                loadAgeBooks(age);
            }

            console.log('연령 탭 변경:', age);
        });
    });

    console.log('✅ 연령별 탭 초기화 완료');
}

// ==================== 실시간 인기 도서 로드 ====================
async function loadTrendingBooks(): Promise<void> {
    try {
        const response = await fetch(`${API_BASE_URL}/books/popular?limit=10`);

        if (!response.ok) {
            throw new Error('Failed to fetch trending books');
        }

        const result: PopularBookResponse = await response.json();

        if (result.success && result.data.length > 0) {
            renderTrendingBooks(result.data);
        }

        console.log('✅ 실시간 인기 도서 로드 완료:', result.data.length);
    } catch (error) {
        console.error('❌ 실시간 인기 도서 로드 실패:', error);
    }
}

// ==================== 실시간 인기 도서 렌더링 ====================
function renderTrendingBooks(books: BookAPI[]): void {
    const trendingBooksLeft = document.querySelector('.trending-books-left');
    const trendingBooksRight = document.querySelector('.trending-books-right');

    if (!trendingBooksLeft || !trendingBooksRight) return;

    // 1-5위
    trendingBooksLeft.innerHTML = books.slice(0, 5).map(book => {
        let badgeHTML = '';
        const change = book.ranking_change;

        if (change === null || change === undefined) {
            badgeHTML = '-';
        } else if (change > 0) {
            badgeHTML = `↑ ${change}`;
        } else if (change < 0) {
            badgeHTML = `↓ ${Math.abs(change)}`;
        } else {
            badgeHTML = '-';
        }

        return `
            <div class="trending-item" data-book-id="${book.id}">
                <div>
                    <div class="trending-rank">${book.ranking}</div>
                    <div class="trending-info">
                        <h4>${book.title}</h4>
                        <p>${book.author} · ${book.publisher}</p>
                        <div class="trending-badge up">${badgeHTML}</div>
                    </div>
                </div>
                <div>
                    <div class="trending-price">${book.price.toLocaleString()}원</div>
                </div>
            </div>
        `;
    }).join('');

    // 6-10위 (있다면)
    if (books.length > 5) {
        trendingBooksRight.innerHTML = books.slice(5, 10).map(book => {
            let badgeHTML = '';
            const change = book.ranking_change;

            if (change === null || change === undefined) {
                badgeHTML = '-';
            } else if (change > 0) {
                badgeHTML = `↑ ${change}`;
            } else if (change < 0) {
                badgeHTML = `↓ ${Math.abs(change)}`;
            } else {
                badgeHTML = '-';
            }

            return `
                <div class="trending-item" data-book-id="${book.id}">
                    <div>
                        <div class="trending-rank">${book.ranking}</div>
                        <div class="trending-info">
                            <h4>${book.title}</h4>
                            <p>${book.author} · ${book.publisher}</p>
                            <div class="trending-badge up">${badgeHTML}</div>
                        </div>
                    </div>
                    <div>
                        <div class="trending-price">${book.price.toLocaleString()}원</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // 클릭 이벤트 재등록
    initTrendingBooks();
}

// ==================== 책 카드 클릭 ====================
function initBookCards(): void {
    const bookCards = document.querySelectorAll('.book-card');

    bookCards.forEach(card => {
        card.addEventListener('click', () => {
            const bookId = card.getAttribute('data-book-id') || '1';
            console.log('도서 클릭:', bookId);
            window.location.href = `/book-detail.html?id=${bookId}`;
        });
    });

    console.log('✅ 책 카드 클릭 초기화 완료');
}

// ==================== 실시간 인기 도서 클릭 ====================
function initTrendingBooks(): void {
    const trendingItems = document.querySelectorAll('.trending-item');

    trendingItems.forEach(item => {
        item.addEventListener('click', () => {
            const bookTitle = item.querySelector('h4')?.textContent;
            const bookId = item.getAttribute('data-book-id') || '1';

            console.log('실시간 인기 도서 클릭:', bookTitle);
            window.location.href = `/book-detail.html?id=${bookId}`;
        });
    });

    console.log('✅ 실시간 인기 도서 초기화 완료');
}

// ==================== 스크롤 애니메이션 ====================
function initScrollAnimations(): void {
    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        },
        { threshold: 0.1 }
    );

    const animatedElements = document.querySelectorAll(
        '.theme-card, .curator-card, .book-card, .trending-item'
    );

    animatedElements.forEach(el => observer.observe(el));

    console.log('✅ 스크롤 애니메이션 초기화 완료');
}

// ==================== AI 추천 배너 클릭 ====================
function initAIBanner(): void {
    const bannerBtn = document.querySelector('.banner-btn');

    bannerBtn?.addEventListener('click', (e: Event) => {
        e.preventDefault();
        console.log('AI 추천 배너 클릭');
        window.location.href = '/ai-recommend.html';
    });

    console.log('✅ AI 배너 초기화 완료');
}

// ==================== 메인 초기화 ====================
function initRecommend(): void {
    console.log('🎬 ChaekMate Recommend 초기화 시작...');

    initSearch();
    initThemeCards();
    initAgeTabs();
    initScrollAnimations();
    initAIBanner();

    // API 데이터 로드
    loadCuratorPicks();
    loadAgeBooks('20s'); // 기본 20대 데이터 로드
    loadTrendingBooks();

    console.log('✨ ChaekMate Recommend 초기화 완료!');
}

// DOMContentLoaded 이벤트에서 초기화
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initRecommend);
} else {
    initRecommend();
}
