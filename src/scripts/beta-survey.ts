import { API_BASE_URL as BETA_SURVEY_API_BASE_URL } from './runtime-config.js';

export {};

interface StoredUserInfo {
  username?: string;
}

interface BetaSurveyListResponse {
  total: number;
  surveys: Array<{
    id: number;
  }>;
}

interface SurveyAnswer {
  name: string;
  label: string;
  values: string[];
  displayValues: string[];
}

interface RequiredSurveyQuestion {
  name: string;
  label: string;
  multiple?: boolean;
}

const CSRF_COOKIE_NAME = 'chaekmate_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
const BETA_SURVEY_SUCCESS_REDIRECT_URL = '/home.html';
const BETA_SURVEY_SUCCESS_REDIRECT_DELAY_MS = 1200;
const BETA_SURVEY_DEFAULT_STATUS_MESSAGE = '※ 객관식 응답은 구조화된 설문 기록으로 저장됩니다.';
const REQUIRED_SURVEY_QUESTIONS: RequiredSurveyQuestion[] = [
  { name: 'usageLevel', label: '사용 빈도' },
  { name: 'mainPurpose', label: '주 사용 목적', multiple: true },
  { name: 'mainFeature', label: '가장 자주 사용한 기능' },
  { name: 'aiMatch', label: 'AI 추천 적합도' },
  { name: 'searchEase', label: '검색 편의성' },
  { name: 'detailValue', label: '도서 상세 정보 도움도' },
  { name: 'speedStability', label: '속도와 안정성' },
  { name: 'uiReadability', label: 'UI와 가독성' },
  { name: 'overallSatisfaction', label: '전반 만족도' },
  { name: 'painPoints', label: '아쉬웠던 점', multiple: true },
  { name: 'launchIntent', label: '정식 출시 후 사용 의향' },
  { name: 'coinAcceptance', label: '코인 시스템 수용도' },
  { name: 'coinPrice', label: '코인 10개 적정 가격' },
];

const getToken = (): string | null => {
  const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
  if (!raw) return null;
  return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
};

const getCookieValue = (name: string): string | null => {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
};

const getRefreshToken = (): string | null => {
  const raw = localStorage.getItem('refresh_token');
  if (!raw) return null;
  return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
};

const ensureAccessToken = async (): Promise<string | null> => {
  const existing = getToken();
  if (existing) return existing;

  const refreshToken = getRefreshToken();
  const csrfToken = getCookieValue(CSRF_COOKIE_NAME);
  if (!csrfToken && !refreshToken) return null;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (csrfToken) {
    headers[CSRF_HEADER_NAME] = csrfToken;
  }

  const response = await fetch(`${BETA_SURVEY_API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    credentials: refreshToken && !csrfToken ? 'omit' : 'include',
    headers,
    body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {}),
  });
  if (!response.ok) return null;
  const payload = await response.json().catch(() => null) as { access_token?: string; refresh_token?: string } | null;
  const accessToken = payload?.access_token?.trim() || '';
  if (!accessToken) return null;
  localStorage.setItem('access_token', accessToken);
  localStorage.setItem('token', accessToken);
  if (payload?.refresh_token?.trim()) {
    localStorage.setItem('refresh_token', payload.refresh_token.trim());
  }
  localStorage.setItem('isLoggedIn', 'true');
  return accessToken;
};

const getStatusElement = (): HTMLElement | null => document.getElementById('betaSurveyStatus');
const getParticipationMessageElement = (): HTMLElement | null => document.getElementById('betaSurveyParticipationMessage');

const getCheckedInput = (name: string): HTMLInputElement | null =>
  document.querySelector(`input[name="${name}"]:checked`) as HTMLInputElement | null;

const getCheckedInputs = (name: string): HTMLInputElement[] =>
  Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)) as HTMLInputElement[];

const getSurveyAnswer = (name: string, label: string, multiple = false): SurveyAnswer | null => {
  const selected = multiple ? getCheckedInputs(name) : [getCheckedInput(name)].filter(Boolean) as HTMLInputElement[];
  if (!selected.length) return null;
  return {
    name,
    label,
    values: selected.map((input) => input.value),
    displayValues: selected.map((input) => input.dataset.label || input.value),
  };
};

const formatErrorDetail = (detail: unknown): string => {
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((item) => {
        if (!item || typeof item !== 'object') return '';
        const location = Array.isArray((item as { loc?: unknown[] }).loc)
          ? ((item as { loc?: unknown[] }).loc || []).slice(1).join('.')
          : '';
        const message = typeof (item as { msg?: unknown }).msg === 'string'
          ? String((item as { msg?: unknown }).msg)
          : '입력값이 올바르지 않습니다.';
        return location ? `${location}: ${message}` : message;
      })
      .filter(Boolean)
      .join(' / ');
  }
  return '설문 제출에 실패했습니다.';
};

const setStatusMessage = (message: string, isError = false): void => {
  const statusEl = getStatusElement();
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#bd1f2d' : '#4b5563';
};

const setParticipationMessage = (message: string, isError = false): void => {
  const noticeEl = getParticipationMessageElement();
  if (!noticeEl) return;
  noticeEl.textContent = message;
  noticeEl.style.color = isError ? '#bd1f2d' : '#4b5563';
};

const getQuestionSection = (name: string): HTMLElement | null =>
  document.querySelector(`input[name="${name}"]`)?.closest('.beta-question') as HTMLElement | null;

const setQuestionMissingState = (name: string, isMissing: boolean): void => {
  const section = getQuestionSection(name);
  section?.classList.toggle('is-missing', isMissing);
  document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((input) => {
    input.setAttribute('aria-invalid', String(isMissing));
  });
};

const getMissingSurveyQuestions = (): RequiredSurveyQuestion[] =>
  REQUIRED_SURVEY_QUESTIONS.filter((question) => !getSurveyAnswer(question.name, question.label, Boolean(question.multiple)));

const syncSurveyValidationState = (): RequiredSurveyQuestion[] => {
  const missingQuestions = getMissingSurveyQuestions();
  const missingNames = new Set(missingQuestions.map((question) => question.name));

  REQUIRED_SURVEY_QUESTIONS.forEach((question) => {
    setQuestionMissingState(question.name, missingNames.has(question.name));
  });

  return missingQuestions;
};

const moveToQuestion = (name: string): void => {
  const section = getQuestionSection(name);
  section?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const targetInput = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  targetInput?.focus({ preventScroll: true });
};

const setSurveyLocked = (locked: boolean): void => {
  const form = document.getElementById('betaSurveyForm') as HTMLFormElement | null;
  if (!form) return;
  form.classList.toggle('is-disabled', locked);
  form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>('input, textarea, button').forEach((element) => {
    if (element.id === 'nickname') return;
    element.disabled = locked;
  });
};

const fetchNicknameFromServer = async (): Promise<string> => {
  const token = getToken();
  if (!token) return '';

  try {
    const response = await fetch(`${BETA_SURVEY_API_BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return '';

    const data = await response.json() as { name?: string };
    return (data.name || '').trim();
  } catch {
    return '';
  }
};

const applyStoredNickname = async (): Promise<void> => {
  const nicknameInput = document.getElementById('nickname') as HTMLInputElement | null;
  if (!nicknameInput || nicknameInput.value.trim()) return;

  const raw = localStorage.getItem('userInfo');
  if (raw) {
    try {
      const userInfo = JSON.parse(raw) as StoredUserInfo;
      const username = (userInfo.username || '').trim();
      if (username) {
        nicknameInput.value = username;
        return;
      }
    } catch {
      // Ignore broken local storage payloads and leave manual input available.
    }
  }

  const serverNickname = await fetchNicknameFromServer();
  if (serverNickname) {
    nicknameInput.value = serverNickname;
  }
};

const checkExistingParticipation = async (): Promise<boolean> => {
  const token = await ensureAccessToken();
  if (!token) return false;

  try {
    const response = await fetch(`${BETA_SURVEY_API_BASE_URL}/beta-surveys/my?skip=0&limit=1`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return false;
    const payload = await response.json() as BetaSurveyListResponse;
    const participated = (payload.total || 0) > 0;
    if (participated) {
      setParticipationMessage('이 계정은 객관식 설문 참여를 이미 완료했습니다. 객관식 설문은 1회만 제출할 수 있습니다.');
      setStatusMessage('이미 객관식 설문에 참여한 계정입니다.');
      setSurveyLocked(true);
    } else {
      setParticipationMessage('설문은 아직 참여하지 않은 상태입니다. 아래 설문 탭에서 응답할 수 있습니다.');
      setSurveyLocked(false);
    }
    return participated;
  } catch {
    return false;
  }
};

const bindSurveyTabs = (): void => {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-beta-tab-target]'));
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-beta-tab-panel]'));
  if (!buttons.length || !panels.length) return;

  const activateTab = (target: string): void => {
    buttons.forEach((button) => {
      const isActive = button.dataset.betaTabTarget === target;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-selected', String(isActive));
    });
    panels.forEach((panel) => {
      const isActive = panel.dataset.betaTabPanel === target;
      panel.classList.toggle('is-active', isActive);
      panel.hidden = !isActive;
    });
  };

  buttons.forEach((button) => {
    button.addEventListener('click', () => activateTab(button.dataset.betaTabTarget || 'guide'));
  });
};

const handleSubmit = async (event: Event): Promise<void> => {
  event.preventDefault();

  const token = await ensureAccessToken();
  if (!token) {
    alert('로그인 후 설문 제출이 가능합니다.');
    window.location.href = `/login.html?redirect=${encodeURIComponent(window.location.pathname)}`;
    return;
  }

  const nicknameInput = document.getElementById('nickname') as HTMLInputElement | null;
  const opinion = document.getElementById('opinion') as HTMLTextAreaElement | null;

  if (!nicknameInput || !opinion) return;

  const missingQuestions = syncSurveyValidationState();
  if (missingQuestions.length > 0) {
    setStatusMessage(`객관식 문항을 모두 선택해 주세요. 먼저 "${missingQuestions[0].label}" 항목을 확인해 주세요.`, true);
    moveToQuestion(missingQuestions[0].name);
    return;
  }

  const usageLevel = getSurveyAnswer('usageLevel', '사용 빈도');
  const mainPurpose = getSurveyAnswer('mainPurpose', '주 사용 목적', true);
  const mainFeature = getSurveyAnswer('mainFeature', '가장 자주 사용한 기능');
  const aiMatch = getSurveyAnswer('aiMatch', 'AI 추천 적합도');
  const searchEase = getSurveyAnswer('searchEase', '검색 편의성');
  const detailValue = getSurveyAnswer('detailValue', '도서 상세 정보 도움도');
  const speedStability = getSurveyAnswer('speedStability', '속도와 안정성');
  const uiReadability = getSurveyAnswer('uiReadability', 'UI와 가독성');
  const overallSatisfaction = getSurveyAnswer('overallSatisfaction', '전반 만족도');
  const painPoints = getSurveyAnswer('painPoints', '아쉬웠던 점', true);
  const launchIntent = getSurveyAnswer('launchIntent', '정식 출시 후 사용 의향');
  const coinAcceptance = getSurveyAnswer('coinAcceptance', '코인 시스템 수용도');
  const coinPrice = getSurveyAnswer('coinPrice', '코인 10개 적정 가격');

  if (!usageLevel || !mainPurpose || !mainFeature || !aiMatch || !searchEase || !detailValue || !speedStability || !uiReadability || !overallSatisfaction || !painPoints || !launchIntent || !coinAcceptance || !coinPrice) {
    setStatusMessage('모든 객관식 문항에 응답해 주세요.', true);
    return;
  }

  const opinionText = opinion.value.trim();
  const structuredOpinion = [
    '[베타 설문 응답]',
    `- ${usageLevel.label}: ${usageLevel.displayValues.join(', ')}`,
    `- ${mainPurpose.label}: ${mainPurpose.displayValues.join(', ')}`,
    `- ${mainFeature.label}: ${mainFeature.displayValues.join(', ')}`,
    `- ${aiMatch.label}: ${aiMatch.displayValues.join(', ')}`,
    `- ${searchEase.label}: ${searchEase.displayValues.join(', ')}`,
    `- ${detailValue.label}: ${detailValue.displayValues.join(', ')}`,
    `- ${speedStability.label}: ${speedStability.displayValues.join(', ')}`,
    `- ${uiReadability.label}: ${uiReadability.displayValues.join(', ')}`,
    `- ${overallSatisfaction.label}: ${overallSatisfaction.displayValues.join(', ')}`,
    `- ${painPoints.label}: ${painPoints.displayValues.join(', ')}`,
    `- ${launchIntent.label}: ${launchIntent.displayValues.join(', ')}`,
    `- ${coinAcceptance.label}: ${coinAcceptance.displayValues.join(', ')}`,
    `- ${coinPrice.label}: ${coinPrice.displayValues.join(', ')}`,
    '',
    '[추가 의견]',
    opinionText || '없음',
  ].join('\n');

  setStatusMessage('설문 응답을 저장하는 중입니다...');

  try {
    const response = await fetch(`${BETA_SURVEY_API_BASE_URL}/beta-surveys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [CSRF_HEADER_NAME]: getCookieValue(CSRF_COOKIE_NAME) || '',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        nickname: nicknameInput.value.trim(),
        usage_level: usageLevel.values[0],
        satisfaction: Number(overallSatisfaction.values[0]),
        opinion: structuredOpinion,
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { detail?: unknown } | null;
      setStatusMessage(formatErrorDetail(payload?.detail), true);
      if (response.status === 409) {
        setParticipationMessage('이 계정은 객관식 설문 참여를 이미 완료했습니다. 자유 의견은 별도 의견 탭에서 계속 남길 수 있습니다.');
        setSurveyLocked(true);
      }
      return;
    }

    opinion.value = '';
    document.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked, input[type="checkbox"]:checked').forEach((input) => {
      input.checked = false;
    });
    setStatusMessage('설문 응답이 저장되었습니다. 구조화된 결과로 바로 집계됩니다.');
    setParticipationMessage('객관식 설문 참여가 완료되었습니다. 동일 계정으로는 다시 제출할 수 없습니다.');
    setSurveyLocked(true);
    window.setTimeout(() => {
      window.location.href = BETA_SURVEY_SUCCESS_REDIRECT_URL;
    }, BETA_SURVEY_SUCCESS_REDIRECT_DELAY_MS);
  } catch {
    setStatusMessage('설문 제출 중 오류가 발생했습니다.', true);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  bindSurveyTabs();
  void ensureAccessToken();
  void applyStoredNickname();
  void checkExistingParticipation();
  const form = document.getElementById('betaSurveyForm') as HTMLFormElement | null;
  form?.addEventListener('change', () => {
    const missingQuestions = syncSurveyValidationState();
    if (missingQuestions.length === 0) {
      setStatusMessage(BETA_SURVEY_DEFAULT_STATUS_MESSAGE);
    }
  });
  form?.addEventListener('submit', (event) => {
    void handleSubmit(event);
  });
});
