const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
let selectedBook = null;
const hashtags = [];
let selectedPostImageFile = null;
let editSentenceId = null;
let isEditMode = false;
let currentEditImageUrl = null;
let isEditImageDirty = false;
let isAutoQuotingSentence = false;
let aiCommentDebounceTimer = null;
let aiCommentRequestSeq = 0;
let lastAiCommentFingerprint = '';
const TASTE_TEXT_LABEL_MAP = {
    work: '업무',
    healing: '힐링',
    growth: '성장',
    goals: '목표',
    'self-improvement': '자기계발',
    humanities: '인문',
    essay: '에세이',
    economics: '경제/경영',
    business: '경제/경영',
    psychology: '심리',
    science: '과학',
    fiction: '소설',
    novel: '소설',
    history: '역사',
};
function clearAuthStorage() {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('userInfo');
    localStorage.removeItem('access_token');
    localStorage.removeItem('token');
    localStorage.removeItem('refresh_token');
}
function decodeJwtPayload(token) {
    try {
        const parts = token.split('.');
        if (parts.length < 2)
            return null;
        const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const payloadJson = decodeURIComponent(atob(payloadBase64)
            .split('')
            .map((char) => `%${(`00${char.charCodeAt(0).toString(16)}`).slice(-2)}`)
            .join(''));
        return JSON.parse(payloadJson);
    }
    catch (_a) {
        return null;
    }
}
function getValidAccessToken() {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw)
        return null;
    const token = raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
    if (!token)
        return null;
    const payload = decodeJwtPayload(token);
    const exp = typeof (payload === null || payload === void 0 ? void 0 : payload.exp) === 'number' ? payload.exp : null;
    if (exp && Date.now() >= exp * 1000) {
        clearAuthStorage();
        return null;
    }
    if (localStorage.getItem('access_token') !== token) {
        localStorage.setItem('access_token', token);
    }
    if (localStorage.getItem('token') !== token) {
        localStorage.setItem('token', token);
    }
    return token;
}
function escapeHtml(value) {
    return String(value !== null && value !== void 0 ? value : '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
function clampPercent(value) {
    if (Number.isNaN(value))
        return 0;
    return Math.max(0, Math.min(100, Math.round(value)));
}
function localizeTasteText(rawText) {
    const raw = (rawText || '').trim();
    if (!raw)
        return '';
    let localized = raw;
    Object.entries(TASTE_TEXT_LABEL_MAP).forEach(([key, value]) => {
        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        localized = localized.replace(new RegExp(`\\b${escapedKey}\\b`, 'gi'), value);
    });
    return localized;
}
function toKoreanThemeLabel(themeName) {
    const normalized = (themeName || '').trim().toLowerCase();
    return TASTE_TEXT_LABEL_MAP[normalized] || themeName;
}
function formatPreferenceList(items, useThemeLabel = false) {
    if (!Array.isArray(items) || items.length === 0)
        return '-';
    const normalizedItems = items
        .filter((item) => Number.isFinite(item.weight) && (item.name || '').trim())
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 2);
    if (normalizedItems.length === 0)
        return '-';
    return normalizedItems
        .map((item) => {
        const name = (item.name || '').trim();
        const label = useThemeLabel ? toKoreanThemeLabel(name) : localizeTasteText(name);
        return `${label || '-'} ${clampPercent(item.weight * 100)}%`;
    })
        .join(', ');
}
function getEditSentenceIdFromQuery() {
    const raw = new URLSearchParams(window.location.search).get('editId');
    if (!raw)
        return null;
    const id = Number(raw);
    if (!Number.isFinite(id) || id <= 0)
        return null;
    return id;
}
function getPreselectBookIdFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('bookId') || params.get('book_id') || params.get('id');
    if (!raw)
        return null;
    const id = Number(raw);
    if (!Number.isFinite(id) || id <= 0)
        return null;
    return id;
}
async function fetchBookSummaryById(bookId) {
    try {
        const response = await fetch(`${API_BASE_URL}/books/${bookId}`);
        const result = await response.json();
        if (!response.ok || !(result === null || result === void 0 ? void 0 : result.data))
            return null;
        const book = result.data;
        return {
            id: book.id,
            title: book.title || `도서 #${book.id}`,
            author: book.author || '저자 미상',
            publisher: book.publisher || '출판사 정보 없음',
            cover_image: book.cover_image || '/src/images/default-profile.svg',
        };
    }
    catch (error) {
        console.error('도서 사전 선택 로드 실패:', error);
        return null;
    }
}
function initDate() {
    const dateDisplay = document.getElementById('currentDate');
    if (!dateDisplay)
        return;
    const today = new Date();
    const year = today.getFullYear();
    const monthNum = today.getMonth() + 1;
    const dayNum = today.getDate();
    const month = monthNum < 10 ? `0${monthNum}` : String(monthNum);
    const day = dayNum < 10 ? `0${dayNum}` : String(dayNum);
    dateDisplay.textContent = `${year}.${month}.${day}`;
}
function initSearch() {
    const searchBtn = document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const handleSearch = () => {
        const keyword = searchInput === null || searchInput === void 0 ? void 0 : searchInput.value.trim();
        if (!keyword)
            return;
        window.location.href = `/search.html?q=${encodeURIComponent(keyword)}`;
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleSearch);
    searchInput === null || searchInput === void 0 ? void 0 : searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter')
            handleSearch();
    });
}
function renderBookSearchResults(books) {
    const resultContainer = document.getElementById('bookSearchResults');
    if (!resultContainer)
        return;
    if (!books.length) {
        resultContainer.innerHTML = '<p class="book-search-empty">검색 결과가 없습니다.</p>';
        return;
    }
    resultContainer.innerHTML = books
        .slice(0, 6)
        .map((book) => `
            <button type="button" class="book-search-item" data-book-id="${book.id}">
                <img src="${book.cover_image}" alt="${book.title}">
                <span>
                    <strong>${book.title}</strong>
                    <em>${book.author}</em>
                </span>
            </button>
        `)
        .join('');
    resultContainer.querySelectorAll('.book-search-item').forEach((item) => {
        item.addEventListener('click', () => {
            const id = Number(item.getAttribute('data-book-id') || '0');
            const book = books.find((b) => b.id === id);
            if (!book)
                return;
            applySelectedBook(book);
            resultContainer.innerHTML = '';
        });
    });
}
async function searchBooks(keyword) {
    try {
        const params = new URLSearchParams();
        params.set('q', keyword);
        params.set('limit', '10');
        params.set('offset', '0');
        params.set('search_type', 'book');
        const response = await fetch(`${API_BASE_URL}/books/search?${params.toString()}`);
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error('도서 검색 실패');
        }
        renderBookSearchResults(result.data || []);
    }
    catch (error) {
        console.error(error);
        renderBookSearchResults([]);
    }
}
function initBookSearch() {
    const searchBtn = document.querySelector('.btn-search-book');
    const input = document.getElementById('bookSearch');
    const handleBookSearch = () => {
        const keyword = input === null || input === void 0 ? void 0 : input.value.trim();
        if (!keyword)
            return;
        searchBooks(keyword);
    };
    searchBtn === null || searchBtn === void 0 ? void 0 : searchBtn.addEventListener('click', handleBookSearch);
    input === null || input === void 0 ? void 0 : input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleBookSearch();
        }
    });
}
function applySelectedBook(book) {
    selectedBook = book;
    const selectedBookEl = document.getElementById('selectedBook');
    const titleEl = document.getElementById('selectedBookTitle');
    const authorEl = document.getElementById('selectedBookAuthor');
    const coverEl = document.getElementById('selectedBookCover');
    const placeholder = selectedBookEl === null || selectedBookEl === void 0 ? void 0 : selectedBookEl.querySelector('.book-placeholder');
    const infoDisplay = selectedBookEl === null || selectedBookEl === void 0 ? void 0 : selectedBookEl.querySelector('.book-info-display');
    if (titleEl)
        titleEl.textContent = book.title;
    if (authorEl)
        authorEl.textContent = `${book.author} · ${book.publisher || ''}`;
    if (coverEl) {
        coverEl.src = book.cover_image || '/src/images/default-profile.svg';
        coverEl.onerror = () => {
            coverEl.src = '/src/images/default-profile.svg';
        };
    }
    if (placeholder)
        placeholder.style.display = 'none';
    if (infoDisplay)
        infoDisplay.style.display = 'flex';
    scheduleAiCommentUpdate(180);
}
function initRemoveBook() {
    const removeBtn = document.querySelector('.btn-remove-book');
    removeBtn === null || removeBtn === void 0 ? void 0 : removeBtn.addEventListener('click', () => {
        selectedBook = null;
        const selectedBookEl = document.getElementById('selectedBook');
        const placeholder = selectedBookEl === null || selectedBookEl === void 0 ? void 0 : selectedBookEl.querySelector('.book-placeholder');
        const infoDisplay = selectedBookEl === null || selectedBookEl === void 0 ? void 0 : selectedBookEl.querySelector('.book-info-display');
        if (placeholder)
            placeholder.style.display = 'flex';
        if (infoDisplay)
            infoDisplay.style.display = 'none';
        scheduleAiCommentUpdate(180);
    });
}
function initAlignmentControls() {
    const alignBtns = document.querySelectorAll('.align-btn');
    const sentenceEditor = document.querySelector('.sentence-editor');
    alignBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const alignment = btn.getAttribute('data-align');
            alignBtns.forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            if (sentenceEditor && alignment)
                sentenceEditor.style.textAlign = alignment;
        });
    });
}
function initTextCounters() {
    const sentenceInput = document.getElementById('sentenceText');
    const sentenceCount = document.getElementById('sentenceCount');
    const thoughtsInput = document.getElementById('myThoughts');
    const thoughtsCount = document.getElementById('thoughtsCount');
    sentenceInput === null || sentenceInput === void 0 ? void 0 : sentenceInput.addEventListener('input', () => {
        if (sentenceCount)
            sentenceCount.textContent = String(sentenceInput.value.length);
        scheduleAiCommentUpdate(420);
    });
    thoughtsInput === null || thoughtsInput === void 0 ? void 0 : thoughtsInput.addEventListener('input', () => {
        if (thoughtsCount)
            thoughtsCount.textContent = String(thoughtsInput.value.length);
        scheduleAiCommentUpdate(520);
    });
}
function extractSentenceCoreForInput(value) {
    return value.replace(/^"+/, '').replace(/"+$/, '');
}
function extractSentenceCoreForSubmit(value) {
    const unwrapped = extractSentenceCoreForInput(value);
    return unwrapped.trim();
}
function normalizeSentenceForSubmit(value) {
    const core = extractSentenceCoreForSubmit(value);
    if (!core)
        return '';
    return `"${core}"`;
}
function initSentenceAutoQuotes() {
    const sentenceInput = document.getElementById('sentenceText');
    if (!sentenceInput)
        return;
    sentenceInput.addEventListener('input', () => {
        var _a;
        if (isAutoQuotingSentence)
            return;
        const value = sentenceInput.value;
        if (!value.trim())
            return;
        const core = extractSentenceCoreForInput(value);
        if (!core)
            return;
        const oldPos = (_a = sentenceInput.selectionStart) !== null && _a !== void 0 ? _a : value.length;
        let corePos = oldPos;
        if (value.startsWith('"'))
            corePos -= 1;
        if (corePos < 0)
            corePos = 0;
        if (corePos > core.length)
            corePos = core.length;
        const wrapped = `"${core}"`;
        if (wrapped === value)
            return;
        isAutoQuotingSentence = true;
        sentenceInput.value = wrapped;
        const nextPos = corePos + 1;
        sentenceInput.setSelectionRange(nextPos, nextPos);
        isAutoQuotingSentence = false;
    });
}
function syncTextCounters() {
    const sentenceInput = document.getElementById('sentenceText');
    const sentenceCount = document.getElementById('sentenceCount');
    const thoughtsInput = document.getElementById('myThoughts');
    const thoughtsCount = document.getElementById('thoughtsCount');
    if (sentenceInput && sentenceCount)
        sentenceCount.textContent = String(sentenceInput.value.length);
    if (thoughtsInput && thoughtsCount)
        thoughtsCount.textContent = String(thoughtsInput.value.length);
}
function getAiCommentElement() {
    return document.getElementById('aiAnalysisText');
}
function getAiCommentChipsElement() {
    return document.getElementById('aiCommentChips');
}
function renderAiCommentChips(emotion, topic) {
    const chipsEl = getAiCommentChipsElement();
    if (!chipsEl)
        return;
    const normalizedEmotion = (emotion || '').trim();
    const normalizedTopic = (topic || '').trim();
    const chips = [
        normalizedEmotion ? `감정: ${normalizedEmotion}` : '',
        normalizedTopic ? `주제: ${normalizedTopic}` : '',
    ].filter(Boolean);
    chipsEl.innerHTML = '';
    if (!chips.length) {
        chipsEl.style.display = 'none';
        return;
    }
    chips.forEach((label) => {
        const chip = document.createElement('span');
        chip.className = 'ai-chip';
        chip.textContent = label;
        chipsEl.appendChild(chip);
    });
    chipsEl.style.display = 'flex';
}
function readDraftSentenceForAnalysis() {
    const sentenceInput = document.getElementById('sentenceText');
    return extractSentenceCoreForSubmit((sentenceInput === null || sentenceInput === void 0 ? void 0 : sentenceInput.value) || '');
}
function readDraftThoughtsForAnalysis() {
    const thoughtsInput = document.getElementById('myThoughts');
    return ((thoughtsInput === null || thoughtsInput === void 0 ? void 0 : thoughtsInput.value) || '').trim();
}
function buildAiCommentFingerprint() {
    return [
        readDraftSentenceForAnalysis(),
        readDraftThoughtsForAnalysis(),
        (selectedBook === null || selectedBook === void 0 ? void 0 : selectedBook.id) || '',
        hashtags.join(','),
    ].join('|');
}
async function requestDraftAiComment() {
    var _a;
    const aiText = getAiCommentElement();
    if (!aiText)
        return;
    const token = getValidAccessToken();
    if (!token) {
        aiText.textContent = '로그인 후 AI 코멘트를 확인할 수 있습니다.';
        renderAiCommentChips('', '');
        return;
    }
    const sentence = readDraftSentenceForAnalysis();
    if (sentence.length < 2) {
        aiText.textContent = '문장을 입력하면 감정/주제 AI 코멘트가 표시됩니다.';
        renderAiCommentChips('', '');
        return;
    }
    const payload = {
        sentence,
        thoughts: readDraftThoughtsForAnalysis() || null,
        tags: hashtags,
        book_id: ((_a = selectedBook) === null || _a === void 0 ? void 0 : _a.id) || null,
    };
    const fingerprint = buildAiCommentFingerprint();
    lastAiCommentFingerprint = fingerprint;
    const requestSeq = ++aiCommentRequestSeq;
    aiText.textContent = 'AI가 감정과 주제를 분석하는 중입니다...';
    renderAiCommentChips('', '');
    try {
        const response = await fetch(`${API_BASE_URL}/sentences/ai-comment`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
        });
        const result = (await response.json());
        if (requestSeq !== aiCommentRequestSeq)
            return;
        if (response.status === 401) {
            clearAuthStorage();
            aiText.textContent = '로그인이 만료되었습니다. 다시 로그인해 주세요.';
            renderAiCommentChips('', '');
            return;
        }
        if (!response.ok || !result.success) {
            aiText.textContent = 'AI 코멘트를 불러오지 못했습니다.';
            renderAiCommentChips('', '');
            return;
        }
        const line = (((_a = result.data) === null || _a === void 0 ? void 0 : _a.description) || '').trim();
        aiText.textContent = line || 'AI 코멘트를 준비 중입니다.';
        renderAiCommentChips(result.data === null || result.data === void 0 ? void 0 : result.data.emotion_label, result.data === null || result.data === void 0 ? void 0 : result.data.topic_label);
    }
    catch (error) {
        console.warn('AI 코멘트 로드 실패:', error);
        if (requestSeq !== aiCommentRequestSeq)
            return;
        aiText.textContent = 'AI 코멘트를 불러오지 못했습니다.';
        renderAiCommentChips('', '');
    }
}
function scheduleAiCommentUpdate(delayMs = 500) {
    const aiText = getAiCommentElement();
    if (!aiText)
        return;
    const nextFingerprint = buildAiCommentFingerprint();
    if (nextFingerprint === lastAiCommentFingerprint)
        return;
    if (aiCommentDebounceTimer !== null) {
        window.clearTimeout(aiCommentDebounceTimer);
        aiCommentDebounceTimer = null;
    }
    aiCommentDebounceTimer = window.setTimeout(() => {
        void requestDraftAiComment();
    }, delayMs);
}
async function initAiCommentCard() {
    const aiText = document.getElementById('aiAnalysisText');
    if (!aiText)
        return;
    aiText.textContent = '문장을 입력하면 감정/주제 AI 코멘트가 표시됩니다.';
    renderAiCommentChips('', '');
    const token = getValidAccessToken();
    if (!token) {
        aiText.textContent = '로그인 후 AI 코멘트를 확인할 수 있습니다.';
        return;
    }
    scheduleAiCommentUpdate(100);
}
function renderHashtags() {
    const hashtagList = document.getElementById('hashtagList');
    if (!hashtagList)
        return;
    hashtagList.innerHTML = hashtags
        .map((tag) => `<span class="tag" data-tag="${tag}">${tag} <span style="margin-left:4px">×</span></span>`)
        .join('');
    hashtagList.querySelectorAll('.tag').forEach((tagEl) => {
        tagEl.addEventListener('click', () => {
            const tag = tagEl.getAttribute('data-tag');
            if (!tag)
                return;
            const index = hashtags.indexOf(tag);
            if (index >= 0)
                hashtags.splice(index, 1);
            renderHashtags();
            scheduleAiCommentUpdate(180);
        });
    });
}
function addHashtag(tag) {
    let clean = tag.trim();
    if (!clean)
        return;
    if (!clean.startsWith('#'))
        clean = `#${clean}`;
    if (hashtags.indexOf(clean) >= 0)
        return;
    if (hashtags.length >= 5) {
        alert('해시태그는 최대 5개까지 가능합니다.');
        return;
    }
    hashtags.push(clean);
    renderHashtags();
    scheduleAiCommentUpdate(180);
}
function initHashtags() {
    const input = document.getElementById('hashtagInput');
    const addBtn = document.querySelector('.btn-add-tag');
    const suggestionTags = document.querySelectorAll('.suggestion-tag');
    addBtn === null || addBtn === void 0 ? void 0 : addBtn.addEventListener('click', () => {
        addHashtag((input === null || input === void 0 ? void 0 : input.value) || '');
        if (input)
            input.value = '';
    });
    input === null || input === void 0 ? void 0 : input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            addHashtag(input.value);
            input.value = '';
        }
    });
    suggestionTags.forEach((tagEl) => {
        tagEl.addEventListener('click', () => addHashtag(tagEl.textContent || ''));
    });
}
function initPostImageUpload() {
    const fileInput = document.getElementById('postImageInput');
    const previewWrap = document.getElementById('postImagePreviewWrap');
    const previewImg = document.getElementById('postImagePreview');
    const removeBtn = document.getElementById('removePostImageBtn');
    fileInput === null || fileInput === void 0 ? void 0 : fileInput.addEventListener('change', () => {
        var _a;
        const file = ((_a = fileInput.files) === null || _a === void 0 ? void 0 : _a[0]) || null;
        if (!file)
            return;
        if (!file.type.startsWith('image/')) {
            alert('이미지 파일만 첨부할 수 있습니다.');
            fileInput.value = '';
            return;
        }
        selectedPostImageFile = file;
        if (isEditMode) {
            isEditImageDirty = true;
            currentEditImageUrl = null;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (previewImg && typeof reader.result === 'string') {
                previewImg.src = reader.result;
            }
            if (previewWrap)
                previewWrap.style.display = 'block';
        };
        reader.readAsDataURL(file);
    });
    removeBtn === null || removeBtn === void 0 ? void 0 : removeBtn.addEventListener('click', () => {
        selectedPostImageFile = null;
        if (fileInput)
            fileInput.value = '';
        if (previewImg)
            previewImg.src = '';
        if (previewWrap)
            previewWrap.style.display = 'none';
        if (isEditMode) {
            isEditImageDirty = true;
            currentEditImageUrl = null;
        }
    });
}
async function uploadPostImageIfNeeded(token) {
    var _a;
    if (!selectedPostImageFile)
        return null;
    const formData = new FormData();
    formData.append('file', selectedPostImageFile);
    const response = await fetch(`${API_BASE_URL}/sentences/images/upload`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
        },
        body: formData,
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
        throw new Error(result.detail || '이미지 업로드 실패');
    }
    return ((_a = result.data) === null || _a === void 0 ? void 0 : _a.image_url) || null;
}
function applyEditModeUI(item) {
    document.title = '문장 수정하기 - ChaekMate';
    const submitBtn = document.getElementById('submitBtn');
    if (submitBtn) {
        submitBtn.innerHTML = '수정 완료 <i class="fa-solid fa-arrow-right"></i>';
    }
    const sentenceInput = document.getElementById('sentenceText');
    const thoughtsInput = document.getElementById('myThoughts');
    const pageNumberInput = document.getElementById('pageNumber');
    const bookSearchInput = document.getElementById('bookSearch');
    const searchBookBtn = document.querySelector('.btn-search-book');
    const removeBookBtn = document.querySelector('.btn-remove-book');
    const fileInput = document.getElementById('postImageInput');
    const previewWrap = document.getElementById('postImagePreviewWrap');
    const previewImg = document.getElementById('postImagePreview');
    if (sentenceInput)
        sentenceInput.value = item.quote || '';
    if (thoughtsInput)
        thoughtsInput.value = item.thoughts || '';
    if (pageNumberInput)
        pageNumberInput.value = item.page_number ? String(item.page_number) : '';
    selectedPostImageFile = null;
    currentEditImageUrl = item.image_url || null;
    isEditImageDirty = false;
    if (previewImg)
        previewImg.src = currentEditImageUrl || '';
    if (previewWrap)
        previewWrap.style.display = currentEditImageUrl ? 'block' : 'none';
    if (fileInput)
        fileInput.value = '';
    hashtags.length = 0;
    (item.tags || []).forEach((tag) => {
        const clean = (tag || '').trim();
        if (!clean)
            return;
        hashtags.push(clean.startsWith('#') ? clean : `#${clean}`);
    });
    renderHashtags();
    syncTextCounters();
    scheduleAiCommentUpdate(120);
    const visibilityRadios = document.querySelectorAll('input[name="visibility"]');
    visibilityRadios.forEach((radio) => {
        radio.disabled = true;
    });
    if (bookSearchInput)
        bookSearchInput.disabled = true;
    if (searchBookBtn)
        searchBookBtn.disabled = true;
    if (removeBookBtn)
        removeBookBtn.disabled = true;
    if (pageNumberInput)
        pageNumberInput.disabled = true;
}
async function loadEditTarget(id) {
    var _a;
    const token = getValidAccessToken();
    if (!token) {
        alert('로그인 후 수정할 수 있습니다.');
        window.location.href = '/login.html';
        return;
    }
    const response = await fetch(`${API_BASE_URL}/sentences/${id}`, {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });
    const result = await response.json();
    if (!response.ok || !result.success || !((_a = result.data) === null || _a === void 0 ? void 0 : _a.item)) {
        alert('수정할 게시글 정보를 불러오지 못했습니다.');
        window.location.href = '/sentence-sns.html';
        return;
    }
    if (!result.data.is_mine) {
        alert('본인 게시글만 수정할 수 있습니다.');
        window.location.href = `/sentence-detail.html?id=${id}`;
        return;
    }
    applySelectedBook(result.data.item.book);
    applyEditModeUI(result.data.item);
}
async function submitSentencePost() {
    var _a;
    const token = getValidAccessToken();
    if (!token) {
        alert('로그인 후 작성할 수 있습니다.');
        window.location.href = '/login.html';
        return null;
    }
    if (!isEditMode && !selectedBook) {
        alert('책을 선택해주세요.');
        return null;
    }
    const sentenceInput = document.getElementById('sentenceText');
    const pageNumber = document.getElementById('pageNumber');
    const thoughts = document.getElementById('myThoughts');
    const visibilityRadio = document.querySelector('input[name="visibility"]:checked');
    const sentenceRaw = (sentenceInput === null || sentenceInput === void 0 ? void 0 : sentenceInput.value) || '';
    const sentenceCore = extractSentenceCoreForSubmit(sentenceRaw);
    if (sentenceCore.length < 2) {
        alert('문장은 최소 2자 이상 입력해주세요.');
        sentenceInput === null || sentenceInput === void 0 ? void 0 : sentenceInput.focus();
        return null;
    }
    const sentence = normalizeSentenceForSubmit(sentenceRaw);
    let response;
    if (isEditMode && editSentenceId) {
        const payload = {
            sentence,
            thoughts: ((thoughts === null || thoughts === void 0 ? void 0 : thoughts.value) || '').trim() || null,
            hashtags,
        };
        if (selectedPostImageFile) {
            const uploadedImageUrl = await uploadPostImageIfNeeded(token);
            payload.image_url = uploadedImageUrl;
        }
        else if (isEditImageDirty) {
            payload.image_url = null;
        }
        response = await fetch(`${API_BASE_URL}/sentences/${editSentenceId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
        });
    }
    else {
        const uploadedImageUrl = await uploadPostImageIfNeeded(token);
        const payload = {
            book_id: selectedBook.id,
            sentence,
            page_number: (pageNumber === null || pageNumber === void 0 ? void 0 : pageNumber.value) ? Number(pageNumber.value) : null,
            thoughts: ((thoughts === null || thoughts === void 0 ? void 0 : thoughts.value) || '').trim() || null,
            image_url: uploadedImageUrl,
            hashtags,
            visibility: (visibilityRadio === null || visibilityRadio === void 0 ? void 0 : visibilityRadio.value) || 'public',
        };
        response = await fetch(`${API_BASE_URL}/sentences`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
        });
    }
    const result = await response.json();
    if (response.status === 401) {
        clearAuthStorage();
        alert('로그인 정보가 만료되었습니다. 다시 로그인해주세요.');
        window.location.href = '/login.html';
        return null;
    }
    if (!response.ok || !result.success) {
        throw new Error(result.detail || result.message || (isEditMode ? '게시글 수정 실패' : '게시글 등록 실패'));
    }
    return Number(((_a = result.data) === null || _a === void 0 ? void 0 : _a.id) || editSentenceId || 0) || null;
}
function initFormSubmit() {
    const form = document.getElementById('sentenceForm');
    form === null || form === void 0 ? void 0 : form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const targetId = await submitSentencePost();
            if (isEditMode) {
                alert('문장이 수정되었습니다.');
                if (targetId) {
                    window.location.href = `/sentence-detail.html?id=${targetId}`;
                }
                else {
                    window.location.href = '/sentence-sns.html';
                }
                return;
            }
            alert('문장이 게시되었습니다.');
            window.location.href = '/sentence-sns.html';
        }
        catch (error) {
            console.error(error);
            alert(isEditMode ? '문장 수정에 실패했습니다.' : '문장 게시에 실패했습니다.');
        }
    });
}
function initCancelButton() {
    const cancelBtn = document.getElementById('cancelBtn');
    cancelBtn === null || cancelBtn === void 0 ? void 0 : cancelBtn.addEventListener('click', () => {
        if (confirm('작성 중인 내용이 저장되지 않습니다. 정말 취소하시겠습니까?')) {
            window.location.href = '/sentence-sns.html';
        }
    });
}
async function initSentenceWrite() {
    editSentenceId = getEditSentenceIdFromQuery();
    isEditMode = Boolean(editSentenceId);
    initDate();
    initSearch();
    initBookSearch();
    initRemoveBook();
    initAlignmentControls();
    initTextCounters();
    initSentenceAutoQuotes();
    void initAiCommentCard();
    initHashtags();
    initPostImageUpload();
    initFormSubmit();
    initCancelButton();
    if (isEditMode && editSentenceId) {
        await loadEditTarget(editSentenceId);
        return;
    }
    const preselectBookId = getPreselectBookIdFromQuery();
    if (preselectBookId) {
        const preselectedBook = await fetchBookSummaryById(preselectBookId);
        if (preselectedBook) {
            applySelectedBook(preselectedBook);
        }
    }
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        void initSentenceWrite();
    });
}
else {
    void initSentenceWrite();
}
export {};
