export {};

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
let timerInterval: number | null = null;

interface PasswordResetRequestResponse {
  success: boolean;
  message: string;
  retry_after_seconds?: number;
  debug_code?: string | null;
}

interface PasswordResetVerifyResponse {
  success: boolean;
  message: string;
  reset_token: string;
}

interface MessageResponse {
  success: boolean;
  message: string;
}

function getErrorMessage(data: any, fallback: string): string {
  return String(data?.detail || data?.message || fallback);
}

async function requestPasswordResetCode(phone: string): Promise<PasswordResetRequestResponse> {
  const response = await fetch(`${FIND_PASSWORD_API_BASE_URL}/auth/password-reset/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(getErrorMessage(data, '인증번호 요청에 실패했습니다.'));
  }

  return data as PasswordResetRequestResponse;
}

async function verifyPasswordResetCode(phone: string, code: string): Promise<PasswordResetVerifyResponse> {
  const response = await fetch(`${FIND_PASSWORD_API_BASE_URL}/auth/password-reset/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, code }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(getErrorMessage(data, '인증번호 확인에 실패했습니다.'));
  }

  return data as PasswordResetVerifyResponse;
}

async function confirmPasswordReset(nextResetToken: string, newPassword: string): Promise<MessageResponse> {
  const response = await fetch(`${FIND_PASSWORD_API_BASE_URL}/auth/password-reset/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reset_token: nextResetToken, new_password: newPassword }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(getErrorMessage(data, '비밀번호 변경에 실패했습니다.'));
  }

  return data as MessageResponse;
}

function setButtonBusy(button: HTMLButtonElement | null, busy: boolean, busyText: string, defaultText: string): void {
  if (!button) return;
  button.disabled = busy;
  button.textContent = busy ? busyText : defaultText;
}

function updateResendButton(timeLeft: number): void {
  const resendBtn = document.getElementById('resendBtn') as HTMLButtonElement | null;
  if (!resendBtn) return;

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
function goToStep(step: number): void {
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
function initStep1(): void {
  const emailForm = document.getElementById('emailForm') as HTMLFormElement | null;
  const phoneInput = document.getElementById('phone') as HTMLInputElement | null;

  emailForm?.addEventListener('submit', async (e: Event) => {
    e.preventDefault();

    const phone = String(phoneInput?.value || '').trim();
    const submitButton = emailForm.querySelector('button[type="submit"]') as HTMLButtonElement | null;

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
    } catch (error: any) {
      alert(error?.message || '문자 인증번호 요청 중 오류가 발생했습니다.');
    } finally {
      setButtonBusy(submitButton, false, '요청 중...', '다음');
    }
  });

  console.log('✅ Step 1 초기화 완료');
}

// ==================== Step 2: 인증번호 확인 ====================
function startTimer(seconds: number): void {
  let timeLeft = Math.max(0, Math.floor(seconds));
  const timerEl = document.getElementById('timer');

  if (timerInterval) {
    clearInterval(timerInterval);
  }

  const render = (): void => {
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

function initStep2(): void {
  const verifyForm = document.getElementById('verifyForm') as HTMLFormElement | null;
  const verifyCodeInput = document.getElementById('verifyCode') as HTMLInputElement | null;
  const resendBtn = document.getElementById('resendBtn') as HTMLButtonElement | null;

  resendBtn?.addEventListener('click', async () => {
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
    } catch (error: any) {
      alert(error?.message || '문자 인증번호 재요청 중 오류가 발생했습니다.');
    } finally {
      // 타이머가 버튼 상태를 다시 반영하므로 여기서 기본 텍스트로만 복구
      if (resendBtn && !resendBtn.disabled) {
        resendBtn.textContent = '재전송';
      }
    }
  });

  verifyForm?.addEventListener('submit', async (e: Event) => {
    e.preventDefault();

    const code = String(verifyCodeInput?.value || '').trim();
    const submitButton = verifyForm.querySelector('button[type="submit"]') as HTMLButtonElement | null;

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
    } catch (error: any) {
      alert(error?.message || '인증번호 확인에 실패했습니다.');
    } finally {
      setButtonBusy(submitButton, false, '확인 중...', '인증 확인');
    }
  });

  console.log('✅ Step 2 초기화 완료');
}

// ==================== Step 3: 비밀번호 재설정 ====================
function initStep3(): void {
  const passwordForm = document.getElementById('passwordForm') as HTMLFormElement | null;
  const newPasswordInput = document.getElementById('newPassword') as HTMLInputElement | null;
  const confirmPasswordInput = document.getElementById('confirmPassword') as HTMLInputElement | null;
  const confirmHelp = document.getElementById('confirmHelp');

  newPasswordInput?.addEventListener('input', () => {
    const password = String(newPasswordInput.value || '');
    checkPasswordStrength(password);
    checkPasswordRules(password);
  });

  confirmPasswordInput?.addEventListener('input', () => {
    const password = String(newPasswordInput?.value || '');
    const confirm = String(confirmPasswordInput.value || '');

    if (!confirmHelp) return;

    if (confirm.length === 0) {
      confirmHelp.textContent = '';
      confirmHelp.className = 'help-text-inline';
    } else if (password === confirm) {
      confirmHelp.textContent = '✓ 비밀번호가 일치합니다';
      confirmHelp.className = 'help-text-inline success';
    } else {
      confirmHelp.textContent = '✗ 비밀번호가 일치하지 않습니다';
      confirmHelp.className = 'help-text-inline error';
    }
  });

  passwordForm?.addEventListener('submit', async (e: Event) => {
    e.preventDefault();

    const password = String(newPasswordInput?.value || '');
    const confirm = String(confirmPasswordInput?.value || '');
    const submitButton = passwordForm.querySelector('button[type="submit"]') as HTMLButtonElement | null;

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
      document.getElementById('step3')?.classList.remove('active');
      document.getElementById('complete')?.classList.add('active');
      alert(result.message || '비밀번호가 변경되었습니다.');
    } catch (error: any) {
      alert(error?.message || '비밀번호 변경 중 오류가 발생했습니다.');
    } finally {
      setButtonBusy(submitButton, false, '변경 중...', '비밀번호 변경');
    }
  });

  console.log('✅ Step 3 초기화 완료');
}

// ==================== 비밀번호 강도 체크 ====================
function checkPasswordStrength(password: string): void {
  const strengthBar = document.querySelector('.strength-bar') as HTMLElement | null;
  if (!strengthBar) return;

  let strength = 0;
  if (password.length >= 8) strength += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength += 1;
  if (/[0-9]/.test(password)) strength += 1;
  if (/[^a-zA-Z0-9]/.test(password)) strength += 1;

  strengthBar.className = 'strength-bar';
  if (strength <= 1) {
    strengthBar.classList.add('weak');
  } else if (strength <= 3) {
    strengthBar.classList.add('medium');
  } else {
    strengthBar.classList.add('strong');
  }
}

// ==================== 비밀번호 규칙 체크 ====================
function checkPasswordRules(password: string): void {
  const rule1 = document.getElementById('rule1');
  const rule2 = document.getElementById('rule2');
  const rule3 = document.getElementById('rule3');
  const rule4 = document.getElementById('rule4');

  if (rule1) rule1.className = password.length >= 8 ? 'valid' : '';
  if (rule2) rule2.className = /[a-zA-Z]/.test(password) ? 'valid' : '';
  if (rule3) rule3.className = /[0-9]/.test(password) ? 'valid' : '';
  if (rule4) rule4.className = /[^a-zA-Z0-9]/.test(password) ? 'valid' : '';
}

// ==================== 비밀번호 유효성 검사 ====================
function isPasswordValid(password: string): boolean {
  return (
    password.length >= 8
    && /[a-zA-Z]/.test(password)
    && /[0-9]/.test(password)
    && /[^a-zA-Z0-9]/.test(password)
  );
}

// ==================== 메인 초기화 ====================
function initFindPassword(): void {
  console.log('🎬 ChaekMate Find Password 초기화 시작...');
  const phoneInput = document.getElementById('phone') as HTMLInputElement | null;
  phoneInput?.addEventListener('input', () => {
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
} else {
  initFindPassword();
}

export { initFindPassword };
