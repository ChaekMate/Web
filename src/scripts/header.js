// header.ts - 완전히 새로 작성
console.log('HEADER TS START');
console.log('localStorage isLoggedIn:', localStorage.getItem('isLoggedIn'));
console.log('localStorage userInfo:', localStorage.getItem('userInfo'));
// 로그인 상태 확인 및 헤더 업데이트
const updateHeader = () => {
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    const userInfoStr = localStorage.getItem('userInfo');
    const headerRight = document.querySelector('.header-right');
    if (!headerRight)
        return;
    // 기존 user-action-area 제거
    const existingActionArea = headerRight.querySelector('#user-action-area');
    if (existingActionArea) {
        existingActionArea.remove();
    }
    if (isLoggedIn && userInfoStr) {
        const userInfo = JSON.parse(userInfoStr);
        // 로그인 후 헤더 - V-BOOKS 스타일
        const actionAreaHTML = `
      <div id="user-action-area">
        <button id="btn-notifications" class="action-icon-btn">
          <i class="fa-regular fa-bell"></i>
          <span class="notification-dot"></span>
        </button>
        <button id="btn-wishlist" class="action-icon-btn">
          <i class="fa-solid fa-heart"></i>
        </button>
        <div id="user-profile-area">
          <div class="user-info-text">
            ${userInfo.isPremium ? '<span class="premium-label">Premium Member</span>' : ''}
            <span class="user-name">${userInfo.username}</span>
          </div>
          <div class="profile-image-wrapper">
            <img src="${userInfo.profileImage}" alt="User profile image">
          </div>
          <button class="profile-dropdown-btn" id="profile-dropdown-toggle">
            <i class="fa-solid fa-chevron-down"></i>
          </button>
        </div>
      </div>
    `;
        headerRight.insertAdjacentHTML('beforeend', actionAreaHTML);
        // 이벤트 리스너 연결
        attachLoggedInEvents();
    }
    else {
        // 로그인 전 헤더
        const actionAreaHTML = `
      <div id="user-action-area">
        <button id="btn-wishlist" class="action-icon-btn">
          <i class="fa-regular fa-heart"></i>
        </button>
        <button id="btn-user" class="action-icon-btn">
          <i class="fa-regular fa-user"></i>
        </button>
      </div>
    `;
        headerRight.insertAdjacentHTML('beforeend', actionAreaHTML);
        // 이벤트 리스너 연결
        attachLoggedOutEvents();
    }
};
// 로그인 후 이벤트 리스너
const attachLoggedInEvents = () => {
    const notificationsBtn = document.getElementById('btn-notifications');
    const wishlistBtn = document.getElementById('btn-wishlist');
    const profileToggle = document.getElementById('profile-dropdown-toggle');
    const profileArea = document.getElementById('user-profile-area');
    if (notificationsBtn) {
        notificationsBtn.addEventListener('click', () => {
            alert('알림 기능은 준비중입니다.');
        });
    }
    if (wishlistBtn) {
        wishlistBtn.addEventListener('click', () => {
            location.href = '/wishlist.html';
        });
    }
    if (profileToggle && profileArea) {
        profileToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleProfileDropdown(profileArea);
        });
    }
};
// 로그인 전 이벤트 리스너
const attachLoggedOutEvents = () => {
    const wishlistBtn = document.getElementById('btn-wishlist');
    const userBtn = document.getElementById('btn-user');
    if (wishlistBtn) {
        wishlistBtn.addEventListener('click', () => {
            alert('로그인이 필요한 서비스입니다.');
            location.href = '/login.html';
        });
    }
    if (userBtn) {
        userBtn.addEventListener('click', () => {
            location.href = '/login.html';
        });
    }
};
// 프로필 드롭다운 토글
const toggleProfileDropdown = (profileArea) => {
    let dropdown = profileArea.querySelector('.profile-dropdown-menu');
    if (dropdown) {
        dropdown.classList.toggle('show');
    }
    else {
        // 드롭다운 메뉴 생성
        const dropdownMenu = document.createElement('div');
        dropdownMenu.className = 'profile-dropdown-menu show';
        dropdownMenu.innerHTML = `
      <a href="/mypage.html" class="dropdown-link">
        <i class="fa-regular fa-user"></i> 마이페이지
      </a>
      <a href="/wishlist.html" class="dropdown-link">
        <i class="fa-regular fa-heart"></i> 위시리스트
      </a>
      <div class="dropdown-divider"></div>
      <button class="dropdown-link" id="btn-logout">
        <i class="fa-solid fa-right-from-bracket"></i> 로그아웃
      </button>
    `;
        profileArea.appendChild(dropdownMenu);
        // 로그아웃 버튼 이벤트
        const logoutBtn = document.getElementById('btn-logout');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', handleLogout);
        }
        // 외부 클릭 시 드롭다운 닫기
        setTimeout(() => {
            document.addEventListener('click', (e) => {
                const target = e.target;
                if (!profileArea.contains(target)) {
                    dropdownMenu.classList.remove('show');
                    setTimeout(() => dropdownMenu.remove(), 200);
                }
            }, { once: true });
        }, 0);
    }
};
// 로그아웃 처리
const handleLogout = () => {
    if (confirm('로그아웃 하시겠습니까?')) {
        localStorage.removeItem('isLoggedIn');
        localStorage.removeItem('userInfo');
        localStorage.removeItem('token');
        alert('로그아웃 되었습니다.');
        location.href = '/index.html';
    }
};
// 검색 기능
const handleSearch = () => {
    const searchInput = document.getElementById('searchInput');
    if (searchInput && searchInput.value.trim()) {
        location.href = `/search.html?q=${encodeURIComponent(searchInput.value.trim())}`;
    }
};
// 페이지 로드 시 실행
document.addEventListener('DOMContentLoaded', () => {
    console.log('HEADER DOM READY');
    updateHeader();
    // 검색 기능
    const searchBtn = document.getElementById('searchBtn');
    if (searchBtn) {
        searchBtn.addEventListener('click', handleSearch);
    }
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                handleSearch();
            }
        });
    }
});
console.log('HEADER TS END');
