console.log('🦶 Footer 초기화...');
const createFooterHTML = () => {
    return `
    <footer class="footer">
      <div class="footer-container">
        <div class="footer-content">
          <div class="footer-section">
            <h3>ChaekMate</h3>
            <p>AI 기반 도서 추천·비교·토론 플랫폼</p>
            <p>문장 공유 SNS</p>
          </div>
          <div class="footer-section">
            <h4>서비스</h4>
            <a href="/ai-recommend.html">AI 도서 추천</a>
            <a href="/compare.html">도서 비교</a>
            <a href="/discuss.html">AI 책토론</a>
            <a href="/sentence-sns.html">문장 SNS</a>
          </div>
          <div class="footer-section">
            <h4>고객 지원</h4>
            <a href="/cs.html">FAQ</a>
            <a href="/cs.html#inquiry">1:1 문의</a>
          </div>
          <div class="footer-section">
            <h4>정보</h4>
            <a href="/terms.html">이용약관</a>
            <a href="/privacy.html">개인정보처리방침</a>
            <a href="/youth-protection.html">청소년보호정책</a>
            <a href="/contact.html">제휴 문의</a>
          </div>
        </div>
        <div class="footer-bottom">
          <p>&copy; 2025 ChaekMate. All rights reserved.</p>
          <p style="margin-top: 8px; font-size: 13px;">ChaekMate는 도서 판매가 아닌 구매 중개 서비스를 제공합니다.</p>
        </div>
      </div>
    </footer>
  `;
};
/**
 * 푸터를 body 끝에 동적으로 추가하는 함수
 */
const renderFooter = () => {
    // 이미 푸터가 존재하는지 확인
    const existingFooter = document.querySelector('.footer');
    if (existingFooter) {
        console.log('⚠️ Footer가 이미 존재합니다.');
        return;
    }
    // 푸터 HTML 생성
    const footerHTML = createFooterHTML();
    // body 끝에 추가
    document.body.insertAdjacentHTML('beforeend', footerHTML);
    console.log('✅ Footer 렌더링 완료');
};
/**
 * DOM이 로드된 후 푸터 렌더링
 */
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderFooter);
}
else {
    // 이미 로드된 경우 즉시 실행
    renderFooter();
}
/**
 * 필요한 경우 푸터를 수동으로 렌더링할 수 있는 함수 export
 */
export { renderFooter, createFooterHTML };
