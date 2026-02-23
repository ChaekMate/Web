console.log('📄 ChaekMate Terms 로드 완료!');
// ==================== 검색 기능 ====================
function initSearch() {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput === null || searchInput === void 0 ? void 0 : searchInput.value.trim();
        if (keyword) {
            window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
        }
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleSearch);
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleSearch();
        }
    });
    console.log('✅ 검색 기능 초기화 완료');
}
// ==================== 스무스 스크롤 ====================
function initSmoothScroll() {
    const navItems = document.querySelectorAll('.terms-nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const href = item.getAttribute('href');
            if (!href || !href.startsWith('#'))
                return;
            const targetId = href.substring(1);
            const targetElement = document.getElementById(targetId);
            if (targetElement) {
                // 스크롤
                targetElement.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
                // 활성 상태 변경
                navItems.forEach(nav => nav.classList.remove('active'));
                item.classList.add('active');
                console.log('스크롤 이동:', targetId);
            }
        });
    });
    console.log('✅ 스무스 스크롤 초기화 완료');
}
// ==================== 스크롤 스파이 ====================
function initScrollSpy() {
    const sections = document.querySelectorAll('.terms-section');
    const navItems = document.querySelectorAll('.terms-nav-item');
    if (sections.length === 0 || navItems.length === 0)
        return;
    const updateActiveNavByScroll = () => {
        var _a;
        const header = document.getElementById('main-header');
        const headerOffset = ((header === null || header === void 0 ? void 0 : header.offsetHeight) || 80) + 24;
        const anchorY = window.scrollY + headerOffset;
        let currentId = ((_a = sections[0]) === null || _a === void 0 ? void 0 : _a.id) || '';
        sections.forEach(section => {
            if (section.offsetTop <= anchorY) {
                currentId = section.id;
            }
        });
        navItems.forEach(item => item.classList.remove('active'));
        const activeNav = document.querySelector(`.terms-nav-item[href="#${currentId}"]`);
        if (activeNav) {
            activeNav.classList.add('active');
        }
    };
    window.addEventListener('scroll', updateActiveNavByScroll, { passive: true });
    window.addEventListener('resize', updateActiveNavByScroll);
    updateActiveNavByScroll();
    console.log('✅ 스크롤 스파이 초기화 완료');
}
// ==================== URL 해시 처리 ====================
function handleURLHash() {
    const hash = window.location.hash;
    if (hash && hash.length > 1) {
        setTimeout(() => {
            const targetId = hash.substring(1);
            const targetElement = document.getElementById(targetId);
            if (targetElement) {
                targetElement.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
                // 네비게이션 활성화
                const navItems = document.querySelectorAll('.terms-nav-item');
                navItems.forEach(item => item.classList.remove('active'));
                const activeNav = document.querySelector(`.terms-nav-item[href="${hash}"]`);
                if (activeNav) {
                    activeNav.classList.add('active');
                }
                console.log('URL 해시 이동:', targetId);
            }
        }, 100);
    }
    console.log('✅ URL 해시 처리 완료');
}
// ==================== 프린트 기능 ====================
function initPrint() {
    // Ctrl/Cmd + P 단축키 감지
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
            console.log('프린트 요청');
            // 브라우저 기본 프린트 동작 허용
        }
    });
    console.log('✅ 프린트 기능 초기화 완료');
}
// ==================== 텍스트 선택 복사 허용 ====================
function initCopyText() {
    // 텍스트 복사 허용 (기본 동작)
    const termsContent = document.querySelector('.terms-content');
    if (termsContent) {
        termsContent.addEventListener('copy', () => {
            console.log('약관 내용 복사됨');
        });
    }
    console.log('✅ 텍스트 복사 기능 초기화 완료');
}
// ==================== 사이드바 시선 추적형 위치 ====================
function initSidebarFollowFocus() {
    const sidebar = document.querySelector('.terms-sidebar');
    const content = document.querySelector('.terms-content');
    if (!sidebar)
        return;
    if (!content)
        return;
    const updateSidebarTop = () => {
        const isMobile = window.matchMedia('(max-width: 768px)').matches;
        if (isMobile) {
            sidebar.style.top = '';
            sidebar.style.transform = '';
            return;
        }
        const header = document.getElementById('main-header');
        const headerHeight = (header === null || header === void 0 ? void 0 : header.offsetHeight) || 80;
        const minTop = headerHeight + 12;
        sidebar.style.top = `${minTop}px`;
        const contentTop = window.scrollY + content.getBoundingClientRect().top;
        const startScroll = contentTop - minTop;
        const maxTranslate = Math.max(0, content.offsetHeight - sidebar.offsetHeight - 24);
        const passed = Math.max(0, window.scrollY - startScroll);
        const followSpeed = 0.55;
        const translateY = Math.min(maxTranslate, passed * followSpeed);
        sidebar.style.transform = `translateY(${Math.round(translateY)}px)`;
    };
    window.addEventListener('scroll', updateSidebarTop, { passive: true });
    window.addEventListener('resize', updateSidebarTop);
    updateSidebarTop();
    console.log('✅ 사이드바 시선 추적 위치 초기화 완료');
}
// ==================== 메인 초기화 ====================
function initTerms() {
    console.log('🎬 ChaekMate Terms 초기화 시작...');
    initSearch();
    initSmoothScroll();
    initScrollSpy();
    handleURLHash();
    initPrint();
    initCopyText();
    initSidebarFollowFocus();
    console.log('✨ ChaekMate Terms 초기화 완료!');
}
// DOMContentLoaded 이벤트에서 초기화
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTerms);
}
else {
    initTerms();
}
export { initTerms };
