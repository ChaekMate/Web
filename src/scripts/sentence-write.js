console.log('✍️ ChaekMate Sentence Write 로드 완료!');
let selectedBook = null;
const hashtags = [];
// ==================== 날짜 표시 ====================
function initDate() {
    const dateDisplay = document.getElementById('currentDate');
    if (dateDisplay) {
        const today = new Date();
        const year = today.getFullYear();
        const month = today.getMonth() + 1;
        const day = today.getDate();
        const monthStr = month < 10 ? '0' + month : month.toString();
        const dayStr = day < 10 ? '0' + day : day.toString();
        const formatted = `${year}.${monthStr}.${dayStr}`;
        dateDisplay.textContent = formatted;
    }
}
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
        if (e.key === 'Enter')
            handleSearch();
    });
}
// ==================== 도서 검색 ====================
function initBookSearch() {
    const searchBtn = document.querySelector('.btn-search-book');
    const bookSearchInput = document.getElementById('bookSearch');
    const handleBookSearch = () => {
        const keyword = bookSearchInput === null || bookSearchInput === void 0 ? void 0 : bookSearchInput.value.trim();
        if (keyword) {
            console.log('도서 검색:', keyword);
            // TODO: 실제 도서 검색 API 호출
            // 더미 데이터로 도서 선택
            selectBook({
                id: 1,
                title: '채식주의자',
                author: '한강',
                publisher: '창비'
            });
        }
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleBookSearch);
    bookSearchInput === null || bookSearchInput === void 0 ? void 0 : bookSearchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleBookSearch();
        }
    });
    console.log('✅ 도서 검색 초기화 완료');
}
// ==================== 도서 선택 ====================
function selectBook(book) {
    selectedBook = book;
    const selectedBookEl = document.getElementById('selectedBook');
    const bookTitle = document.getElementById('selectedBookTitle');
    const bookAuthor = document.getElementById('selectedBookAuthor');
    const bookPlaceholder = selectedBookEl === null || selectedBookEl === void 0 ? void 0 : selectedBookEl.querySelector('.book-placeholder');
    const bookInfoDisplay = selectedBookEl === null || selectedBookEl === void 0 ? void 0 : selectedBookEl.querySelector('.book-info-display');
    if (selectedBookEl && bookTitle && bookAuthor && bookPlaceholder && bookInfoDisplay) {
        bookPlaceholder.style.display = 'none';
        bookInfoDisplay.style.display = 'flex';
        bookTitle.textContent = book.title;
        bookAuthor.textContent = `${book.author} · ${book.publisher}`;
    }
    console.log('도서 선택:', book);
}
// ==================== 도서 선택 제거 ====================
function initRemoveBook() {
    const removeBtn = document.querySelector('.btn-remove-book');
    removeBtn === null || removeBtn === void 0 ? void 0 : removeBtn.addEventListener('click', () => {
        selectedBook = null;
        const selectedBookEl = document.getElementById('selectedBook');
        const bookPlaceholder = selectedBookEl === null || selectedBookEl === void 0 ? void 0 : selectedBookEl.querySelector('.book-placeholder');
        const bookInfoDisplay = selectedBookEl === null || selectedBookEl === void 0 ? void 0 : selectedBookEl.querySelector('.book-info-display');
        if (bookPlaceholder && bookInfoDisplay) {
            bookPlaceholder.style.display = 'flex';
            bookInfoDisplay.style.display = 'none';
        }
        console.log('도서 선택 제거');
    });
    console.log('✅ 도서 제거 초기화 완료');
}
// ==================== 정렬 버튼 ====================
function initAlignmentControls() {
    const alignBtns = document.querySelectorAll('.align-btn');
    const sentenceEditor = document.querySelector('.sentence-editor');
    alignBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const alignment = btn.getAttribute('data-align');
            // 활성 상태 변경
            alignBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            // 텍스트 정렬 변경
            if (sentenceEditor && alignment) {
                sentenceEditor.style.textAlign = alignment;
            }
            console.log('정렬 변경:', alignment);
        });
    });
    console.log('✅ 정렬 컨트롤 초기화 완료');
}
// ==================== 문장 입력 ====================
function initSentenceInput() {
    const sentenceInput = document.getElementById('sentenceText');
    const sentenceCount = document.getElementById('sentenceCount');
    sentenceInput === null || sentenceInput === void 0 ? void 0 : sentenceInput.addEventListener('input', () => {
        const length = sentenceInput.value.length;
        if (sentenceCount) {
            sentenceCount.textContent = length.toString();
        }
    });
    console.log('✅ 문장 입력 초기화 완료');
}
// ==================== 감상 입력 ====================
function initThoughtsInput() {
    const thoughtsInput = document.getElementById('myThoughts');
    const thoughtsCount = document.getElementById('thoughtsCount');
    thoughtsInput === null || thoughtsInput === void 0 ? void 0 : thoughtsInput.addEventListener('input', () => {
        const length = thoughtsInput.value.length;
        if (thoughtsCount) {
            thoughtsCount.textContent = length.toString();
        }
    });
    console.log('✅ 감상 입력 초기화 완료');
}
// ==================== 해시태그 추가 ====================
function initHashtags() {
    const hashtagInput = document.getElementById('hashtagInput');
    const addBtn = document.querySelector('.btn-add-tag');
    const suggestionTags = document.querySelectorAll('.suggestion-tag');
    // 추가 버튼
    addBtn === null || addBtn === void 0 ? void 0 : addBtn.addEventListener('click', () => {
        addHashtag(hashtagInput.value);
        hashtagInput.value = '';
    });
    // 엔터키
    hashtagInput === null || hashtagInput === void 0 ? void 0 : hashtagInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            addHashtag(hashtagInput.value);
            hashtagInput.value = '';
        }
    });
    // 추천 태그 클릭
    suggestionTags.forEach(tag => {
        tag.addEventListener('click', () => {
            var _a;
            const tagText = ((_a = tag.textContent) === null || _a === void 0 ? void 0 : _a.trim()) || '';
            addHashtag(tagText);
        });
    });
    console.log('✅ 해시태그 초기화 완료');
}
function addHashtag(tag) {
    tag = tag.trim();
    // # 없으면 추가
    if (tag && !tag.startsWith('#')) {
        tag = '#' + tag;
    }
    // 이미 있거나 비어있으면 무시
    if (!tag || tag === '#' || hashtags.indexOf(tag) !== -1) {
        return;
    }
    // 최대 5개 제한
    if (hashtags.length >= 5) {
        alert('해시태그는 최대 5개까지 추가할 수 있습니다.');
        return;
    }
    hashtags.push(tag);
    renderHashtags();
    console.log('해시태그 추가:', tag);
}
function removeHashtag(tag) {
    const index = hashtags.indexOf(tag);
    if (index > -1) {
        hashtags.splice(index, 1);
        renderHashtags();
    }
    console.log('해시태그 제거:', tag);
}
function renderHashtags() {
    const hashtagList = document.getElementById('hashtagList');
    if (!hashtagList)
        return;
    hashtagList.innerHTML = hashtags.map(tag => `
        <span class="tag" onclick="removeHashtag('${tag}')">
            ${tag} <span style="margin-left: 4px; cursor: pointer;">×</span>
        </span>
    `).join('');
}
// window에 함수 노출 (HTML onclick에서 사용)
window.removeHashtag = removeHashtag;
// ==================== 폼 제출 ====================
function initFormSubmit() {
    const form = document.getElementById('sentenceForm');
    const sentenceInput = document.getElementById('sentenceText');
    const pageNumber = document.getElementById('pageNumber');
    const myThoughts = document.getElementById('myThoughts');
    form === null || form === void 0 ? void 0 : form.addEventListener('submit', (e) => {
        e.preventDefault();
        // 유효성 검사
        if (!selectedBook) {
            alert('책을 선택해주세요.');
            return;
        }
        if (!sentenceInput.value.trim()) {
            alert('문장을 입력해주세요.');
            sentenceInput.focus();
            return;
        }
        if (sentenceInput.value.length < 10) {
            alert('문장은 최소 10자 이상 입력해주세요.');
            sentenceInput.focus();
            return;
        }
        // 공개 설정
        const visibilityRadio = document.querySelector('input[name="visibility"]:checked');
        // 데이터 수집
        const formData = {
            bookId: selectedBook.id,
            sentence: sentenceInput.value.trim(),
            pageNumber: pageNumber.value || null,
            thoughts: myThoughts.value.trim() || null,
            hashtags: hashtags,
            visibility: (visibilityRadio === null || visibilityRadio === void 0 ? void 0 : visibilityRadio.value) || 'public'
        };
        console.log('문장 공유:', formData);
        // TODO: API 호출
        alert('문장이 공유되었습니다!');
        window.location.href = '/sentence-sns.html';
    });
    console.log('✅ 폼 제출 초기화 완료');
}
// ==================== 취소 버튼 ====================
function initCancelButton() {
    const cancelBtn = document.getElementById('cancelBtn');
    cancelBtn === null || cancelBtn === void 0 ? void 0 : cancelBtn.addEventListener('click', () => {
        if (confirm('작성 중인 내용이 저장되지 않습니다. 정말 취소하시겠습니까?')) {
            window.location.href = '/sentence-sns.html';
        }
    });
    console.log('✅ 취소 버튼 초기화 완료');
}
// ==================== 메인 초기화 ====================
function initSentenceWrite() {
    console.log('🎬 ChaekMate Sentence Write 초기화 시작...');
    initDate();
    initSearch();
    initBookSearch();
    initRemoveBook();
    initAlignmentControls();
    initSentenceInput();
    initThoughtsInput();
    initHashtags();
    initFormSubmit();
    initCancelButton();
    console.log('✨ ChaekMate Sentence Write 초기화 완료!');
}
// DOMContentLoaded 이벤트에서 초기화
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSentenceWrite);
}
else {
    initSentenceWrite();
}
export { initSentenceWrite };
