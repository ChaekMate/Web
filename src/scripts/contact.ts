import { API_ORIGIN as CONTACT_API_BASE_URL } from './runtime-config.js';

const MANAGER_EVENT_KEY = 'manager_inquiry_events';
const POST_LOGIN_REDIRECT_KEY = 'post_login_redirect';


type ContactFormData = {
    name: string;
    company: string;
    email: string;
    category: string;
    message: string;
};

type InquiryResponse = {
    id: number;
    category: string;
    title: string;
    status: string;
    created_at: string;
};

function getAccessToken(): string | null {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw) return null;
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}

function getCurrentPathWithQuery(): string {
    return `${window.location.pathname}${window.location.search}`;
}

function getLoginRedirectUrl(): string {
    return `/login.html?redirect=${encodeURIComponent(getCurrentPathWithQuery())}`;
}

function createToast(message: string, isError = false): void {
    const toast = document.createElement('div');
    toast.className = `toast${isError ? ' error' : ''}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add('show');
    });

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 200);
    }, 2600);
}

function setSubmitState(isSubmitting: boolean): void {
    const submitBtn = document.getElementById('contactSubmitBtn') as HTMLButtonElement | null;
    const submitHint = document.getElementById('contactSubmitHint');
    if (!submitBtn) return;

    submitBtn.disabled = isSubmitting;
    submitBtn.textContent = isSubmitting ? 'Sending...' : 'Send Inquiry';

    if (submitHint) {
        submitHint.textContent = isSubmitting ? '문의 내용을 전송 중입니다.' : '';
    }
}

function parseErrorDetail(payload: any): string | null {
    if (!payload) return null;
    if (typeof payload.detail === 'string') return payload.detail;
    if (Array.isArray(payload.detail)) {
        const first = payload.detail[0];
        if (typeof first === 'string') return first;
        if (first && typeof first.msg === 'string') return first.msg;
    }
    return null;
}

function formatDateTime(isoString?: string): string {
    if (!isoString) return '-';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function pushManagerEvent(entry: InquiryResponse): void {
    try {
        const raw = localStorage.getItem(MANAGER_EVENT_KEY);
        const list = raw ? JSON.parse(raw) : [];
        const next = [entry, ...list].slice(0, 100);
        localStorage.setItem(MANAGER_EVENT_KEY, JSON.stringify(next));
    } catch (error) {
        console.warn('manager event store 실패:', error);
    }
}

function buildInquiryPayload(formData: ContactFormData) {
    const titleBase = `[제휴문의] ${formData.company} / ${formData.name}`;
    return {
        category: formData.category,
        title: titleBase.slice(0, 200),
        content: [
            `담당자: ${formData.name}`,
            `기업명: ${formData.company}`,
            `회신 이메일: ${formData.email}`,
            '',
            '[문의 내용]',
            formData.message,
        ].join('\n'),
    };
}

function requireLoginFlow(): void {
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, getCurrentPathWithQuery());
    const move = confirm('로그인이 필요합니다. 로그인 페이지로 이동하시겠습니까?');
    if (move) {
        window.location.href = getLoginRedirectUrl();
    }
}

function getFormValues(): ContactFormData {
    const name = (document.getElementById('inquiryName') as HTMLInputElement | null)?.value.trim() || '';
    const company = (document.getElementById('inquiryCompany') as HTMLInputElement | null)?.value.trim() || '';
    const email = (document.getElementById('inquiryEmail') as HTMLInputElement | null)?.value.trim() || '';
    const category = (document.getElementById('inquiryCategory') as HTMLSelectElement | null)?.value || 'suggestion';
    const message = (document.getElementById('inquiryMessage') as HTMLTextAreaElement | null)?.value.trim() || '';

    return { name, company, email, category, message };
}

function validateFormData(formData: ContactFormData): string | null {
    if (!formData.name || !formData.company || !formData.email || !formData.message) {
        return '모든 필수 항목을 입력해주세요.';
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        return '이메일 형식을 확인해주세요.';
    }

    if (formData.message.length < 10) {
        return '문의 내용은 10자 이상 입력해주세요.';
    }

    return null;
}

function toggleValidDot(dotId: string, isValid: boolean): void {
    const dot = document.getElementById(dotId);
    if (!dot) return;
    dot.classList.toggle('show', isValid);
}

function refreshFieldValidationIndicators(): void {
    const nameInput = document.getElementById('inquiryName') as HTMLInputElement | null;
    const companyInput = document.getElementById('inquiryCompany') as HTMLInputElement | null;
    const emailInput = document.getElementById('inquiryEmail') as HTMLInputElement | null;
    const messageInput = document.getElementById('inquiryMessage') as HTMLTextAreaElement | null;

    if (!nameInput || !companyInput || !emailInput || !messageInput) return;

    toggleValidDot('inquiryNameValid', nameInput.value.trim().length >= 2);
    toggleValidDot('inquiryCompanyValid', companyInput.value.trim().length >= 1);
    toggleValidDot('inquiryEmailValid', emailInput.value.trim().length >= 12);
    toggleValidDot('inquiryMessageValid', messageInput.value.trim().length >= 5);
}

function initFieldValidationIndicators(): void {
    const nameInput = document.getElementById('inquiryName') as HTMLInputElement | null;
    const companyInput = document.getElementById('inquiryCompany') as HTMLInputElement | null;
    const emailInput = document.getElementById('inquiryEmail') as HTMLInputElement | null;
    const messageInput = document.getElementById('inquiryMessage') as HTMLTextAreaElement | null;

    if (!nameInput || !companyInput || !emailInput || !messageInput) return;

    [nameInput, companyInput, emailInput, messageInput].forEach((input) => {
        input.addEventListener('input', refreshFieldValidationIndicators);
        input.addEventListener('blur', refreshFieldValidationIndicators);
    });

    refreshFieldValidationIndicators();
}

async function submitInquiry(form: HTMLFormElement): Promise<void> {
    const token = getAccessToken();
    if (!token) {
        requireLoginFlow();
        return;
    }

    const formData = getFormValues();
    const validationError = validateFormData(formData);
    if (validationError) {
        createToast(validationError, true);
        return;
    }

    const receiptInfo = document.getElementById('contactReceiptInfo');

    setSubmitState(true);
    try {
        const response = await fetch(`${CONTACT_API_BASE_URL}/api/v1/inquiries`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(buildInquiryPayload(formData)),
        });

        if (response.status === 401) {
            localStorage.removeItem('access_token');
            localStorage.removeItem('token');
            localStorage.removeItem('isLoggedIn');
            requireLoginFlow();
            return;
        }

        const payload = await response.json().catch(() => null);

        if (!response.ok) {
            createToast(parseErrorDetail(payload) || '문의 접수에 실패했습니다.', true);
            return;
        }

        const inquiry = payload as InquiryResponse;
        const receiptMessage = `접수번호 #${inquiry.id} | 접수시각 ${formatDateTime(inquiry.created_at)}`;

        if (receiptInfo) receiptInfo.textContent = receiptMessage;
        localStorage.setItem('last_inquiry_receipt', JSON.stringify(inquiry));
        pushManagerEvent(inquiry);

        form.reset();
        refreshFieldValidationIndicators();
        alert('문의 내용이 제출되었습니다.\n답변은 알림 내역 또는 1:1문의 페이지에서 확인하실 수 있습니다.');
    } catch (error) {
        console.error('문의 전송 실패:', error);
        createToast('네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.', true);
    } finally {
        setSubmitState(false);
    }
}

function initContactInquiryForm(): void {
    const form = document.getElementById('contactInquiryForm') as HTMLFormElement | null;
    if (!form) return;

    form.addEventListener('submit', async (event: Event) => {
        event.preventDefault();
        const submitBtn = document.getElementById('contactSubmitBtn') as HTMLButtonElement | null;
        if (submitBtn?.disabled) return;
        await submitInquiry(form);
    });

    initFieldValidationIndicators();
}

document.addEventListener('DOMContentLoaded', initContactInquiryForm);

export {};
