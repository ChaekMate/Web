/**
 * ChaekMate Find Password
 * 비밀번호 찾기 페이지 기능 관리
 */
console.log('🔑 ChaekMate Find Password 로드 완료!');
const FIND_PASSWORD_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';
const RESET_CODE_EXPIRE_SECONDS = 180;
let currentStep = 1;
let userPhone = '';
let resetToken = '';
let timerInterval = null;
function getErrorMessage(data, fallback) {
    return String((data === null || data === void 0 ? void 0 : data.detail) || (data === null || data === void 0 ? void 0 : data.message) || fallback);
}
async function requestPasswordResetCode(phone) {
    const response = await fetch(`${FIND_PASSWORD_API_BASE_URL}/auth/password-reset/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(getErrorMessage(data, '인증번호 요청에 실패했습니다.'));
    }
    return data;
}
async function verifyPasswordResetCode(phone, code) {
    const response = await fetch(`${FIND_PASSWORD_API_BASE_URL}/auth/password-reset/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(getErrorMessage(data, '인증번호 확인에 실패했습니다.'));
    }
    return data;
}
async function confirmPasswordReset(nextResetToken, newPassword) {
    const response = await fetch(`${FIND_PASSWORD_API_BASE_URL}/auth/password-reset/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset_token: nextResetToken, new_password: newPassword }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(getErrorMessage(data, '비밀번호 변경에 실패했습니다.'));
    }
    return data;
}
function setButtonBusy(button, busy, busyText, defaultText) {
    if (!button)
        return;
    button.disabled = busy;
    button.textContent = busy ? busyText : defaultText;
}
function updateResendButton(timeLeft) {
    const resendBtn = document.getElementById('resendBtn');
    if (!resendBtn)
        return;
    if (timeLeft > 0) {
        const minutes = Math.floor(timeLeft / 60);
        const seconds = timeLeft % 60;
        resendBtn.disabled = true;
        resendBtn.textContent = `재전송 (${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')})`;
        return;
    }
    resendBtn.disabled = false;
    resendBtn.textContent = '재전송';
}
// ==================== 단계 이동 ====================
function goToStep(step) {
    document.querySelectorAll('.step-content').forEach((content) => {
        content.classList.remove('active');
    });
    document.querySelectorAll('.step').forEach((stepEl) => {
        stepEl.classList.remove('active');
    });
    const stepContent = document.getElementById(`step${step}`);
    if (stepContent) {
        stepContent.classList.add('active');
    }
    document.querySelectorAll('.step').forEach((stepEl, index) => {
        if (index < step) {
            stepEl.classList.add('active');
        }
    });
    currentStep = step;
    console.log('단계 이동:', step);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
// ==================== Step 1: 휴대폰 번호 입력 ====================
function initStep1() {
    const emailForm = document.getElementById('emailForm');
    const phoneInput = document.getElementById('phone');
    emailForm === null || emailForm === void 0 ? void 0 : emailForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const phone = String((phoneInput === null || phoneInput === void 0 ? void 0 : phoneInput.value) || '').trim();
        const submitButton = emailForm.querySelector('button[type="submit"]');
        if (!phone) {
            alert('휴대폰 번호를 입력해주세요.');
            return;
        }
        const phoneDigits = phone.replace(/\D/g, '');
        const phoneRegex = /^01[0-9]\d{7,8}$/;
        if (!phoneRegex.test(phoneDigits)) {
            alert('휴대폰 번호 형식을 확인해주세요.');
            return;
        }
        try {
            setButtonBusy(submitButton, true, '요청 중...', '다음');
            const result = await requestPasswordResetCode(phoneDigits);
            userPhone = phoneDigits;
            const phoneDisplay = document.getElementById('phoneDisplay');
            if (phoneDisplay) {
                phoneDisplay.textContent = phone;
            }
            goToStep(2);
            startTimer(RESET_CODE_EXPIRE_SECONDS);
            const debugHint = result.debug_code ? `\n[개발용 인증코드] ${result.debug_code}` : '';
            alert(`${result.message || '인증번호를 발송했습니다.'}${debugHint}`);
        }
        catch (error) {
            alert((error === null || error === void 0 ? void 0 : error.message) || '문자 인증번호 요청 중 오류가 발생했습니다.');
        }
        finally {
            setButtonBusy(submitButton, false, '요청 중...', '다음');
        }
    });
    console.log('✅ Step 1 초기화 완료');
}
// ==================== Step 2: 인증번호 확인 ====================
function startTimer(seconds) {
    let timeLeft = Math.max(0, Math.floor(seconds));
    const timerEl = document.getElementById('timer');
    if (timerInterval) {
        clearInterval(timerInterval);
    }
    const render = () => {
        const minutes = Math.floor(timeLeft / 60);
        const secondsPart = timeLeft % 60;
        if (timerEl) {
            timerEl.textContent = `${String(minutes).padStart(2, '0')}:${String(secondsPart).padStart(2, '0')}`;
        }
        updateResendButton(timeLeft);
    };
    render();
    timerInterval = window.setInterval(() => {
        timeLeft -= 1;
        render();
        if (timeLeft <= 0 && timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
    }, 1000);
}
function initStep2() {
    const verifyForm = document.getElementById('verifyForm');
    const verifyCodeInput = document.getElementById('verifyCode');
    const resendBtn = document.getElementById('resendBtn');
    resendBtn === null || resendBtn === void 0 ? void 0 : resendBtn.addEventListener('click', async () => {
        if (!userPhone) {
            alert('휴대폰 번호 정보가 없습니다. 처음부터 다시 시도해주세요.');
            goToStep(1);
            return;
        }
        try {
            setButtonBusy(resendBtn, true, '재요청 중...', '재전송');
            const result = await requestPasswordResetCode(userPhone);
            verifyCodeInput && (verifyCodeInput.value = '');
            startTimer(RESET_CODE_EXPIRE_SECONDS);
            const debugHint = result.debug_code ? `\n[개발용 인증코드] ${result.debug_code}` : '';
            alert(`${result.message || '인증번호가 재전송되었습니다.'}${debugHint}`);
        }
        catch (error) {
            alert((error === null || error === void 0 ? void 0 : error.message) || '문자 인증번호 재요청 중 오류가 발생했습니다.');
        }
        finally {
            // 타이머가 버튼 상태를 다시 반영하므로 여기서 기본 텍스트로만 복구
            if (resendBtn && !resendBtn.disabled) {
                resendBtn.textContent = '재전송';
            }
        }
    });
    verifyForm === null || verifyForm === void 0 ? void 0 : verifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = String((verifyCodeInput === null || verifyCodeInput === void 0 ? void 0 : verifyCodeInput.value) || '').trim();
        const submitButton = verifyForm.querySelector('button[type="submit"]');
        if (!userPhone) {
            alert('휴대폰 번호 정보가 없습니다. 처음부터 다시 시도해주세요.');
            goToStep(1);
            return;
        }
        if (!/^\d{6}$/.test(code)) {
            alert('6자리 인증번호를 입력해주세요.');
            return;
        }
        try {
            setButtonBusy(submitButton, true, '확인 중...', '인증 확인');
            const result = await verifyPasswordResetCode(userPhone, code);
            resetToken = result.reset_token;
            if (timerInterval) {
                clearInterval(timerInterval);
                timerInterval = null;
            }
            goToStep(3);
            alert(result.message || '인증이 완료되었습니다.');
        }
        catch (error) {
            alert((error === null || error === void 0 ? void 0 : error.message) || '인증번호 확인에 실패했습니다.');
        }
        finally {
            setButtonBusy(submitButton, false, '확인 중...', '인증 확인');
        }
    });
    console.log('✅ Step 2 초기화 완료');
}
// ==================== Step 3: 비밀번호 재설정 ====================
function initStep3() {
    const passwordForm = document.getElementById('passwordForm');
    const newPasswordInput = document.getElementById('newPassword');
    const confirmPasswordInput = document.getElementById('confirmPassword');
    const confirmHelp = document.getElementById('confirmHelp');
    newPasswordInput === null || newPasswordInput === void 0 ? void 0 : newPasswordInput.addEventListener('input', () => {
        const password = String(newPasswordInput.value || '');
        checkPasswordStrength(password);
        checkPasswordRules(password);
    });
    confirmPasswordInput === null || confirmPasswordInput === void 0 ? void 0 : confirmPasswordInput.addEventListener('input', () => {
        const password = String((newPasswordInput === null || newPasswordInput === void 0 ? void 0 : newPasswordInput.value) || '');
        const confirm = String(confirmPasswordInput.value || '');
        if (!confirmHelp)
            return;
        if (confirm.length === 0) {
            confirmHelp.textContent = '';
            confirmHelp.className = 'help-text-inline';
        }
        else if (password === confirm) {
            confirmHelp.textContent = '✓ 비밀번호가 일치합니다';
            confirmHelp.className = 'help-text-inline success';
        }
        else {
            confirmHelp.textContent = '✗ 비밀번호가 일치하지 않습니다';
            confirmHelp.className = 'help-text-inline error';
        }
    });
    passwordForm === null || passwordForm === void 0 ? void 0 : passwordForm.addEventListener('submit', async (e) => {
        var _a, _b;
        e.preventDefault();
        const password = String((newPasswordInput === null || newPasswordInput === void 0 ? void 0 : newPasswordInput.value) || '');
        const confirm = String((confirmPasswordInput === null || confirmPasswordInput === void 0 ? void 0 : confirmPasswordInput.value) || '');
        const submitButton = passwordForm.querySelector('button[type="submit"]');
        if (!resetToken) {
            alert('인증이 만료되었습니다. 다시 인증해주세요.');
            goToStep(2);
            startTimer(RESET_CODE_EXPIRE_SECONDS);
            return;
        }
        if (!isPasswordValid(password)) {
            alert('비밀번호 규칙을 만족하지 않습니다.');
            return;
        }
        if (password !== confirm) {
            alert('비밀번호가 일치하지 않습니다.');
            return;
        }
        try {
            setButtonBusy(submitButton, true, '변경 중...', '비밀번호 변경');
            const result = await confirmPasswordReset(resetToken, password);
            resetToken = '';
            (_a = document.getElementById('step3')) === null || _a === void 0 ? void 0 : _a.classList.remove('active');
            (_b = document.getElementById('complete')) === null || _b === void 0 ? void 0 : _b.classList.add('active');
            alert(result.message || '비밀번호가 변경되었습니다.');
        }
        catch (error) {
            alert((error === null || error === void 0 ? void 0 : error.message) || '비밀번호 변경 중 오류가 발생했습니다.');
        }
        finally {
            setButtonBusy(submitButton, false, '변경 중...', '비밀번호 변경');
        }
    });
    console.log('✅ Step 3 초기화 완료');
}
// ==================== 비밀번호 강도 체크 ====================
function checkPasswordStrength(password) {
    const strengthBar = document.querySelector('.strength-bar');
    if (!strengthBar)
        return;
    let strength = 0;
    if (password.length >= 8)
        strength += 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password))
        strength += 1;
    if (/[0-9]/.test(password))
        strength += 1;
    if (/[^a-zA-Z0-9]/.test(password))
        strength += 1;
    strengthBar.className = 'strength-bar';
    if (strength <= 1) {
        strengthBar.classList.add('weak');
    }
    else if (strength <= 3) {
        strengthBar.classList.add('medium');
    }
    else {
        strengthBar.classList.add('strong');
    }
}
// ==================== 비밀번호 규칙 체크 ====================
function checkPasswordRules(password) {
    const rule1 = document.getElementById('rule1');
    const rule2 = document.getElementById('rule2');
    const rule3 = document.getElementById('rule3');
    const rule4 = document.getElementById('rule4');
    if (rule1)
        rule1.className = password.length >= 8 ? 'valid' : '';
    if (rule2)
        rule2.className = /[a-zA-Z]/.test(password) ? 'valid' : '';
    if (rule3)
        rule3.className = /[0-9]/.test(password) ? 'valid' : '';
    if (rule4)
        rule4.className = /[^a-zA-Z0-9]/.test(password) ? 'valid' : '';
}
// ==================== 비밀번호 유효성 검사 ====================
function isPasswordValid(password) {
    return (password.length >= 8
        && /[a-zA-Z]/.test(password)
        && /[0-9]/.test(password)
        && /[^a-zA-Z0-9]/.test(password));
}
// ==================== 메인 초기화 ====================
function initFindPassword() {
    console.log('🎬 ChaekMate Find Password 초기화 시작...');
    const phoneInput = document.getElementById('phone');
    phoneInput === null || phoneInput === void 0 ? void 0 : phoneInput.addEventListener('input', () => {
        const digits = String(phoneInput.value || '').replace(/\D/g, '').slice(0, 11);
        if (digits.length < 4) {
            phoneInput.value = digits;
            return;
        }
        if (digits.length < 8) {
            phoneInput.value = `${digits.slice(0, 3)}-${digits.slice(3)}`;
            return;
        }
        if (digits.length < 11) {
            phoneInput.value = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
            return;
        }
        phoneInput.value = `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
    });
    initStep1();
    initStep2();
    initStep3();
    updateResendButton(0);
    console.log('✨ ChaekMate Find Password 초기화 완료!');
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFindPassword);
}
else {
    initFindPassword();
}
export { initFindPassword };
