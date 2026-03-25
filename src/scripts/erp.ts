import { API_ORIGIN as ERP_API_BASE_URL } from './runtime-config.js';

const ERP_USER_PAGE_SIZE = 12;
const ERP_INQUIRY_PAGE_SIZE = 12;
const ERP_ACTIVITY_PAGE_SIZE = 24;

type SummaryResponse = {
  summary: {
    total_users: number;
    active_users: number;
    admin_users: number;
    oauth_users: number;
    marketing_consented_users: number;
    personalization_agreed_users: number;
    taste_profile_users: number;
    total_inquiries: number;
    pending_inquiries: number;
    completed_inquiries: number;
    partnership_inquiries: number;
    recommendation_runs: number;
    discussion_sessions: number;
    sentence_posts: number;
    estimated_ai_tokens_total: number;
    estimated_ai_tokens_7d: number;
    estimated_ai_cost_total_krw: number;
    estimated_ai_cost_7d_krw: number;
  };
  recent_inquiries: Array<{
    id: number;
    title: string;
    status: string;
    user_name?: string | null;
    user_nickname?: string | null;
    user_email?: string | null;
    user_phone_number?: string | null;
    user_birth_date?: string | null;
    user_gender?: string | null;
    user_gender_label?: string | null;
    created_at?: string | null;
    is_partnership?: boolean;
  }>;
  token_note: string;
};

type AdminNoteComment = {
  id: number;
  content: string;
  created_at?: string | null;
  updated_at?: string | null;
  author: {
    id?: number | null;
    name: string;
    email?: string | null;
  };
};

type AdminNote = {
  id: number;
  content: string;
  created_at?: string | null;
  updated_at?: string | null;
  author: {
    id?: number | null;
    name: string;
    email?: string | null;
  };
  comments: AdminNoteComment[];
};

type AdminNotesResponse = {
  notes: AdminNote[];
};

type UserSummary = {
  id: number;
  name: string;
  nickname?: string | null;
  email: string;
  phone_number?: string | null;
  birth_date?: string | null;
  gender?: string | null;
  gender_label?: string | null;
  profile_image?: string | null;
  oauth_provider: string;
  is_admin: boolean;
  is_active: boolean;
  created_at?: string | null;
  updated_at?: string | null;
  last_activity_at?: string | null;
  consents: {
    email_notice: boolean;
    sms_notice: boolean;
    marketing_notice: boolean;
    personalization_status: string;
  };
  taste_profile: {
    ready: boolean;
    summary?: string | null;
    confidence_score: number;
    updated_at?: string | null;
  };
  activity_counts: {
    inquiries: number;
    recommendations: number;
    discussions: number;
    sentence_posts: number;
    sentence_comments: number;
    sentence_actions: number;
  };
  ai_token_usage: {
    estimated_total: number;
    estimated_30d: number;
    estimated_total_cost_krw: number;
    estimated_30d_cost_krw: number;
  };
};

type UserListResponse = {
  total: number;
  users: UserSummary[];
};

type UserDetailResponse = {
  user: UserSummary;
  activities: Array<{
    kind: string;
    label: string;
    created_at?: string | null;
    message: string;
    meta?: string | null;
  }>;
  activity_total: number;
  recent_inquiries: Array<{
    id: number;
    title: string;
    content: string;
    category: string;
    status: string;
    admin_reply?: string | null;
    created_at?: string | null;
    updated_at?: string | null;
  }>;
  beta_surveys: BetaSurveyItem[];
};

type InquiryItem = {
  id: number;
  user_id: number;
  user_name?: string | null;
  user_nickname?: string | null;
  user_email?: string | null;
  user_phone_number?: string | null;
  user_birth_date?: string | null;
  user_gender?: string | null;
  user_gender_label?: string | null;
  category: string;
  title: string;
  content: string;
  status: 'pending' | 'completed';
  admin_reply?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  replied_at?: string | null;
  is_partnership: boolean;
};

type InquiryListResponse = {
  total: number;
  inquiries: InquiryItem[];
};

type InquiryPanelKey = 'general' | 'partnership';

type BetaSurveyItem = {
  id: number;
  nickname: string;
  user_name?: string | null;
  user_nickname?: string | null;
  usage_level: 'daily' | 'weekly' | 'first';
  satisfaction: number;
  opinion: string;
  created_at?: string | null;
  updated_at?: string | null;
  user_email?: string | null;
  user_phone_number?: string | null;
  user_birth_date?: string | null;
  user_gender?: string | null;
  user_gender_label?: string | null;
};

type BetaInboxItem =
  | (BetaSurveyItem & { item_type: 'survey'; item_key: string })
  | (InquiryItem & { item_type: 'feedback'; item_key: string });

type BetaSurveyListResponse = {
  total: number;
  surveys: BetaSurveyItem[];
};

type BetaSurveyStatsResponse = {
  total: number;
  daily: number;
  weekly: number;
  first: number;
};

type BetaAccessCodeItem = {
  id: number;
  code: string;
  label: string;
  description?: string | null;
  max_uses?: number | null;
  used_count: number;
  remaining_uses?: number | null;
  assigned_at?: string | null;
  assigned_user_id?: number | null;
  access_state_label?: string | null;
  is_active: boolean;
  is_expired?: boolean;
  expires_at?: string | null;
  last_used_at?: string | null;
  created_at?: string | null;
  created_by?: {
    id?: number | null;
    name?: string | null;
    nickname?: string | null;
    email?: string | null;
  };
  assigned_user?: {
    id?: number | null;
    name?: string | null;
    nickname?: string | null;
    email?: string | null;
  };
};

type BetaAccessCodeListResponse = {
  total: number;
  codes: BetaAccessCodeItem[];
};

const erpState = {
  userSearch: '',
  userPage: 1,
  userTotal: 0,
  users: [] as UserSummary[],
  selectedUserId: null as number | null,
  selectedUserDetail: null as UserSummary | null,
  selectedUserActivities: [] as UserDetailResponse['activities'],
  selectedUserActivityTotal: 0,
  selectedUserRecentInquiries: [] as UserDetailResponse['recent_inquiries'],
  selectedUserBetaSurveys: [] as UserDetailResponse['beta_surveys'],
  inquirySearch: '',
  inquiryStatus: 'all',
  inquiryPage: 1,
  inquiryTotal: 0,
  inquiries: [] as InquiryItem[],
  selectedInquiryId: null as number | null,
  partnershipSearch: '',
  partnershipStatus: 'all',
  partnershipPage: 1,
  partnershipTotal: 0,
  partnerships: [] as InquiryItem[],
  selectedPartnershipId: null as number | null,
  notes: [] as AdminNote[],
  currentAdminUserId: null as number | null,
  betaSearch: '',
  betaPage: 1,
  betaTotal: 0,
  betaSurveys: [] as BetaInboxItem[],
  selectedBetaSurveyId: null as string | null,
  betaAccessCodes: [] as BetaAccessCodeItem[],
};

function getAccessToken(): string | null {
  const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
  if (!raw) return null;
  return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim();
}

function getAuthHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token
    ? {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      }
    : { 'Content-Type': 'application/json' };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(value?: string | null): string {
  if (!value) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function formatKrw(value: number): string {
  return `${Math.round(value || 0).toLocaleString('ko-KR')}원`;
}

function renderFact(label: string, value: string): string {
  return `
    <span class="erp-fact">
      <span class="erp-fact-label">${escapeHtml(label)}</span>
      <span class="erp-fact-value">${escapeHtml(value || '-')}</span>
    </span>
  `;
}

function setStatus(message: string, isError = false): void {
  const el = document.getElementById('erpStatusMessage');
  if (!el) return;
  el.textContent = message;
  (el as HTMLElement).style.color = isError ? '#fb7185' : '#9aa8c7';
}

function getCategoryLabel(category: string): string {
  const map: Record<string, string> = {
    ai: 'AI 기능',
    purchase: '도서 구매',
    sns: '문장 SNS',
    account: '계정',
    bug: '오류 신고',
    suggestion: '제안/의견',
    etc: '기타',
  };
  return map[category] || category;
}

function getInquiryPanelConfig(panel: InquiryPanelKey) {
  if (panel === 'partnership') {
    return {
      inquiryType: 'partnership',
      search: erpState.partnershipSearch,
      status: erpState.partnershipStatus,
      page: erpState.partnershipPage,
      total: erpState.partnershipTotal,
      items: erpState.partnerships,
      selectedId: erpState.selectedPartnershipId,
      listId: 'erpPartnershipList',
      paginationId: 'erpPartnershipPagination',
      detailId: 'erpPartnershipDetail',
      itemDataAttr: 'data-partnership-id',
      emptyLabel: '제휴 문의',
      responseError: '제휴 목록을 불러오지 못했습니다.',
      badgeLabel: '제휴 문의',
      typeLabel: '제휴 문의',
      detailTitle: '제휴 문의',
      contentTitle: '제휴 내용',
      replyTextareaId: 'erpPartnershipReplyTextarea',
      replySubmitId: 'erpPartnershipReplySubmitBtn',
    };
  }
  return {
    inquiryType: 'general',
    search: erpState.inquirySearch,
    status: erpState.inquiryStatus,
    page: erpState.inquiryPage,
    total: erpState.inquiryTotal,
    items: erpState.inquiries,
    selectedId: erpState.selectedInquiryId,
    listId: 'erpInquiriesList',
    paginationId: 'erpInquiryPagination',
    detailId: 'erpInquiryDetail',
    itemDataAttr: 'data-inquiry-id',
    emptyLabel: '문의',
    responseError: '문의 목록을 불러오지 못했습니다.',
    badgeLabel: '일반 문의',
    typeLabel: '일반 문의',
    detailTitle: '문의',
    contentTitle: '문의 내용',
    replyTextareaId: 'erpReplyTextarea',
    replySubmitId: 'erpReplySubmitBtn',
  };
}

function setInquiryPanelData(panel: InquiryPanelKey, items: InquiryItem[], total: number): void {
  if (panel === 'partnership') {
    erpState.partnerships = items;
    erpState.partnershipTotal = total;
    if (!erpState.selectedPartnershipId || !items.some((item) => item.id === erpState.selectedPartnershipId)) {
      erpState.selectedPartnershipId = items[0]?.id ?? null;
    }
    return;
  }
  erpState.inquiries = items;
  erpState.inquiryTotal = total;
  if (!erpState.selectedInquiryId || !items.some((item) => item.id === erpState.selectedInquiryId)) {
    erpState.selectedInquiryId = items[0]?.id ?? null;
  }
}

function setInquiryPanelSelectedId(panel: InquiryPanelKey, id: number): void {
  if (panel === 'partnership') {
    erpState.selectedPartnershipId = id;
    return;
  }
  erpState.selectedInquiryId = id;
}

function setInquiryPanelPage(panel: InquiryPanelKey, page: number): void {
  if (panel === 'partnership') {
    erpState.partnershipPage = page;
    return;
  }
  erpState.inquiryPage = page;
}

function getLoginProviderLabel(provider: string): string {
  const map: Record<string, string> = {
    google: '구글',
    kakao: '카카오',
    naver: '네이버',
    local: '자체계정',
  };
  return map[provider] || provider || '-';
}

function getGenderLabel(gender?: string | null): string {
  const map: Record<string, string> = {
    male: '남성',
    female: '여성',
    other: '기타',
  };
  return map[gender || ''] || gender || '-';
}

function getUsageLevelLabel(level: string): string {
  const map: Record<string, string> = {
    daily: '매일 사용',
    weekly: '주간 3회 이상',
    first: '처음 사용',
  };
  return map[level] || level;
}

function getBetaFeedbackDisplayTitle(title?: string | null): string {
  const normalized = (title || '').replace(/^\[베타 의견\]\s*/u, '').trim();
  return normalized || '베타 자유 의견';
}

function getBetaFeedbackDisplayContent(content?: string | null): string {
  const text = (content || '').trim();
  const matched = text.match(/\[의견 내용\]\s*([\s\S]*)$/u);
  return (matched?.[1] || text).trim();
}

const BETA_SURVEY_PREVIEW_QUESTIONS = [
  {
    key: 'usageLevel',
    answerLabel: '사용 빈도',
    number: '01',
    title: 'ChaekMate를 얼마나 자주 사용하셨나요?',
    description: '현재 베타 이용 밀도를 확인하는 질문입니다.',
    options: ['매일 또는 거의 매일', '주간 3회 이상', '이번이 사실상 첫 사용'],
  },
  {
    key: 'mainPurpose',
    answerLabel: '주 사용 목적',
    number: '02',
    title: '가장 자주 사용한 목적은 무엇이었나요?',
    description: '해당되는 항목을 모두 골라주세요.',
    options: ['도서 검색', 'AI 추천', '도서 상세 확인', '리뷰/문장 SNS', '추천 탐색', '가볍게 둘러보기'],
    multiple: true,
  },
  {
    key: 'mainFeature',
    answerLabel: '가장 자주 사용한 기능',
    number: '03',
    title: '가장 자주 사용한 페이지 또는 기능은 무엇이었나요?',
    description: '대표 동선을 한 가지 기준으로 확인하는 문항입니다.',
    options: ['홈 화면', '검색', '추천 페이지', '도서 상세', '리뷰/문장 SNS', '도서 비교/토론'],
  },
  {
    key: 'aiMatch',
    answerLabel: 'AI 추천 적합도',
    number: '04',
    title: 'AI 추천 도서는 취향과 얼마나 잘 맞았나요?',
    description: '개인화 추천의 체감 정확도를 확인합니다.',
    options: ['매우 잘 맞았다', '대체로 잘 맞았다', '보통이었다', '잘 맞지 않았다', '전혀 맞지 않았다'],
  },
  {
    key: 'searchEase',
    answerLabel: '검색 편의성',
    number: '05',
    title: '검색 기능은 원하는 책을 찾기에 충분히 편리했나요?',
    description: '검색 정확도와 필터 사용성을 함께 봅니다.',
    options: ['매우 편리했다', '편리했다', '보통이었다', '불편했다', '매우 불편했다'],
  },
  {
    key: 'detailValue',
    answerLabel: '도서 상세 정보 도움도',
    number: '06',
    title: '도서 상세 페이지 정보는 책을 이해하는 데 도움이 되었나요?',
    description: '상세 페이지의 정보 밀도와 설명 구조를 평가합니다.',
    options: ['매우 도움이 됐다', '도움이 됐다', '보통이었다', '도움이 부족했다', '거의 도움되지 않았다'],
  },
  {
    key: 'speedStability',
    answerLabel: '속도와 안정성',
    number: '07',
    title: '페이지 속도와 전반적인 안정성은 어땠나요?',
    description: '로딩 체감과 사용 중 끊김을 확인합니다.',
    options: ['매우 안정적이었다', '대체로 괜찮았다', '보통이었다', '불안정했다', '매우 느리거나 불안정했다'],
  },
  {
    key: 'uiReadability',
    answerLabel: 'UI와 가독성',
    number: '08',
    title: '전반적인 UI와 텍스트 가독성은 어땠나요?',
    description: '구성, 여백, 텍스트 읽기 편의성을 기준으로 평가해 주세요.',
    options: ['매우 좋았다', '좋았다', '보통이었다', '아쉬웠다', '매우 아쉬웠다'],
  },
  {
    key: 'overallSatisfaction',
    answerLabel: '전반 만족도',
    number: '09',
    title: '전반적인 만족도는 어느 정도인가요?',
    description: '이 문항이 저장용 만족도 점수로 사용됩니다.',
    options: ['5점 · 매우 만족', '4점 · 만족', '3점 · 보통', '2점 · 아쉬움', '1점 · 많이 아쉬움'],
  },
  {
    key: 'painPoints',
    answerLabel: '아쉬웠던 점',
    number: '10',
    title: '아쉬웠던 점은 무엇이었나요?',
    description: '해당되는 항목을 모두 골라주세요.',
    options: ['AI 추천 정확도', '검색 정확도', '도서 정보 품질', '속도와 성능', 'UI와 가독성', '커뮤니티 기능', '로그인/계정 흐름', '특별히 없음'],
    multiple: true,
  },
  {
    key: 'launchIntent',
    answerLabel: '정식 출시 후 사용 의향',
    number: '11',
    title: 'AI 모델 고도화 및 일부 기능 개선이 반영된 뒤 정식 출시된다면, ChaekMate를 계속 사용할 의향이 있나요?',
    description: '개선 이후 기준의 재사용 의향을 확인하는 문항입니다.',
    options: ['반드시 사용할 것 같다', '사용할 것 같다', '보통이다', '잘 모르겠다', '사용하지 않을 것 같다'],
  },
  {
    key: 'coinAcceptance',
    answerLabel: '코인 시스템 수용도',
    number: '12',
    title: 'AI 기능을 위해 코인 시스템이 도입된다면 어느 정도까지는 수용 가능하신가요?',
    description: '유료화 구조에 대한 기본 수용도를 확인합니다.',
    options: ['충분히 수용 가능하다', '조건부로 수용 가능하다', '보통이다', '부담된다', '사용하지 않을 것 같다'],
  },
  {
    key: 'coinPrice',
    answerLabel: '코인 10개 적정 가격',
    number: '13',
    title: '코인 10개 기준 가장 적절하다고 느끼는 가격대는 무엇인가요?',
    description: '초기 가격대 설정을 위한 문항입니다.',
    options: ['1,000원', '1,500원', '2,000원', '2,500원', '3,000원'],
  },
] as const;

type ParsedBetaSurveyPreview = {
  answers: Record<string, string>;
  additionalOpinion: string;
};

function getParsedSurveySelections(
  question: (typeof BETA_SURVEY_PREVIEW_QUESTIONS)[number],
  parsed: ParsedBetaSurveyPreview,
): string[] {
  const answer = parsed.answers[question.answerLabel] || '';
  if (!answer) return [];
  const isMultiple = 'multiple' in question && Boolean((question as { multiple?: boolean }).multiple);

  if (!isMultiple) {
    return [answer.trim()].filter(Boolean);
  }

  return answer
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parseStructuredBetaSurvey(item: BetaSurveyItem): ParsedBetaSurveyPreview {
  const answers: Record<string, string> = {
    '사용 빈도': ({
      daily: '매일 또는 거의 매일',
      weekly: '주간 3회 이상',
      first: '이번이 사실상 첫 사용',
    } as Record<string, string>)[item.usage_level] || item.usage_level,
    '전반 만족도': `${Math.max(1, Math.min(5, Number(item.satisfaction) || 0))}점`,
  };
  const lines = String(item.opinion || '').split('\n');
  let isAdditionalSection = false;
  const additionalLines: string[] = [];

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      if (isAdditionalSection) additionalLines.push('');
      return;
    }
    if (line === '[추가 의견]') {
      isAdditionalSection = true;
      return;
    }
    if (line.startsWith('[')) return;
    if (isAdditionalSection) {
      additionalLines.push(line);
      return;
    }
    const matched = line.match(/^- (.+?): (.+)$/);
    if (!matched) return;
    answers[matched[1].trim()] = matched[2].trim();
  });

  const satisfactionLabel = `${Math.max(1, Math.min(5, Number(item.satisfaction) || 0))}점`;
  if (!answers['전반 만족도'] || answers['전반 만족도'] === satisfactionLabel) {
    const satisfactionMap: Record<number, string> = {
      5: '5점 · 매우 만족',
      4: '4점 · 만족',
      3: '3점 · 보통',
      2: '2점 · 아쉬움',
      1: '1점 · 많이 아쉬움',
    };
    answers['전반 만족도'] = satisfactionMap[Math.max(1, Math.min(5, Number(item.satisfaction) || 0))] || satisfactionLabel;
  }

  return {
    answers,
    additionalOpinion: additionalLines.join('\n').trim() || '없음',
  };
}

function renderBetaSurveyPreview(item: BetaSurveyItem, user: UserSummary): string {
  const parsed = parseStructuredBetaSurvey(item);
  return `
    <article class="erp-survey-preview">
      <div class="erp-item-top">
        <h5 class="erp-item-title">${escapeHtml(item.nickname || user.nickname || user.name || '사용자')}</h5>
        <span class="erp-badge completed">만족도 ${Math.max(1, Math.min(5, Number(item.satisfaction) || 0))}/5</span>
      </div>
      <div class="erp-fact-row" style="margin-bottom:14px;">
        ${renderFact('사용 빈도', getUsageLevelLabel(item.usage_level))}
        ${renderFact('작성일', formatDate(item.created_at))}
      </div>
      <div class="erp-survey-preview-body">
        ${BETA_SURVEY_PREVIEW_QUESTIONS.map((question) => {
          const selectedAnswers = getParsedSurveySelections(question, parsed);
          return `
            <section class="erp-survey-question">
              <div class="erp-survey-question-head">
                <span class="erp-survey-question-number">${question.number}</span>
                <div>
                  <h6>${escapeHtml(question.title)}</h6>
                  <p>${escapeHtml(question.description)}</p>
                </div>
              </div>
              <div class="erp-survey-options">
                ${question.options.map((option) => `
                  <span class="erp-survey-option ${selectedAnswers.includes(option) ? 'is-selected' : ''}">
                    ${escapeHtml(option)}
                  </span>
                `).join('')}
              </div>
            </section>
          `;
        }).join('')}
        <section class="erp-survey-question">
          <div class="erp-survey-question-head">
            <span class="erp-survey-question-number">14</span>
            <div>
              <h6>추가 의견</h6>
              <p>선택적으로 남긴 자유 의견입니다.</p>
            </div>
          </div>
          <div class="erp-survey-opinion">${escapeHtml(parsed.additionalOpinion || '없음').replace(/\n/g, '<br>')}</div>
        </section>
      </div>
    </article>
  `;
}

function getActivityGroupMeta(kind: string): { key: string; title: string; icon: string } {
  const normalized = String(kind || '').toLowerCase();
  if (normalized === 'sentence_post') {
    return { key: 'sentence_post', title: '문장 SNS 작성', icon: 'fa-pen-nib' };
  }
  if (normalized === 'sentence_comment') {
    return { key: 'sentence_comment', title: '문장 SNS 댓글', icon: 'fa-comment-dots' };
  }
  if (normalized === 'like' || normalized === 'bookmark') {
    return { key: 'sentence_action', title: '문장 SNS 반응', icon: 'fa-heart' };
  }
  if (normalized === 'discussion') {
    return { key: 'discussion', title: 'AI 책 토론', icon: 'fa-comments' };
  }
  if (normalized === 'recommendation') {
    return { key: 'recommendation', title: 'AI 추천', icon: 'fa-robot' };
  }
  if (normalized === 'inquiry') {
    return { key: 'inquiry', title: '문의 활동', icon: 'fa-headset' };
  }
  return { key: 'other', title: '기타 활동', icon: 'fa-layer-group' };
}

function renderActivityTimelineGroups(items: UserDetailResponse['activities'], counts: UserSummary['activity_counts']): string {
  if (!items.length) return '<div class="erp-empty-state">최근 활동 기록이 없습니다.</div>';

  const order = ['sentence_post', 'sentence_comment', 'sentence_action', 'discussion', 'recommendation', 'inquiry', 'other'];
  const grouped = new Map<string, { title: string; icon: string; items: UserDetailResponse['activities'] }>();
  const totalCountByGroup: Record<string, number> = {
    sentence_post: counts.sentence_posts,
    sentence_comment: counts.sentence_comments,
    sentence_action: counts.sentence_actions,
    discussion: counts.discussions,
    recommendation: counts.recommendations,
    inquiry: counts.inquiries,
    other: 0,
  };

  items.forEach((item) => {
    const meta = getActivityGroupMeta(item.kind);
    const current = grouped.get(meta.key);
    if (current) {
      current.items.push(item);
      return;
    }
    grouped.set(meta.key, { title: meta.title, icon: meta.icon, items: [item] });
  });

  return order
    .filter((key) => grouped.has(key))
    .map((key, index) => {
      const group = grouped.get(key);
      if (!group) return '';
      const totalCount = totalCountByGroup[key] ?? group.items.length;
      const countLabel = totalCount !== group.items.length ? `총 ${totalCount}건 / 최근 ${group.items.length}건` : `총 ${totalCount}건`;
      return `
        <section class="erp-timeline-group ${index === 0 ? 'is-open' : ''}">
          <button type="button" class="erp-timeline-toggle">
            <strong><i class="fa-solid ${group.icon}"></i>${group.title}</strong>
            <span>${countLabel} <i class="fa-solid fa-chevron-down"></i></span>
          </button>
          <div class="erp-timeline-items">
            ${group.items.map((item) => `
              <article class="erp-timeline-item">
                <div class="erp-item-top">
                  <span class="erp-chip">${escapeHtml(item.label)}</span>
                  <span class="erp-item-copy">${formatDate(item.created_at)}</span>
                </div>
                <p class="erp-detail-copy">${escapeHtml(item.message)}</p>
                <p class="erp-item-copy">${escapeHtml(item.meta || '')}</p>
              </article>
            `).join('')}
          </div>
        </section>
      `;
    })
    .join('');
}

function getConsentChipClass(value: boolean | string): string {
  if (typeof value === 'boolean') return value ? 'ok' : 'warn';
  if (value === 'agreed') return 'ok';
  if (value === 'declined') return 'danger';
  return 'warn';
}

async function fetchCurrentUser(): Promise<{ id: number; is_admin: boolean } | null> {
  const token = getAccessToken();
  if (!token) return null;

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/auth/me`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) return null;
  return response.json();
}

function renderAuthRequired(message: string): void {
  document.body.innerHTML = `
    <main class="erp-auth-box">
      <p class="erp-topbar-label">Access restricted</p>
      <h1>ERP 접근 제한</h1>
      <p>${escapeHtml(message)}</p>
      <a href="/login.html?redirect=${encodeURIComponent(window.location.pathname)}">로그인 페이지로 이동</a>
    </main>
  `;
}

async function loadSummary(): Promise<void> {
  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/summary`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('ERP 요약 정보를 불러오지 못했습니다.');

  const data = (await response.json()) as SummaryResponse;
  const summaryGrid = document.getElementById('erpSummaryGrid');
  const recentEl = document.getElementById('erpRecentInquiries');
  const noteEl = document.getElementById('erpTokenNote');
  if (noteEl) noteEl.textContent = data.token_note;
  if (!summaryGrid || !recentEl) return;

  const cards = [
    { type: 'users', label: '전체 사용자', value: data.summary.total_users, sub: `활성 ${data.summary.active_users} / 관리자 ${data.summary.admin_users}` },
    { type: 'inquiries', label: '전체 문의', value: data.summary.total_inquiries, sub: `대기 ${data.summary.pending_inquiries} / 완료 ${data.summary.completed_inquiries}` },
    { type: 'ai_tokens', label: '추정 AI 토큰', value: data.summary.estimated_ai_tokens_total.toLocaleString('ko-KR'), sub: `최근 7일 ${data.summary.estimated_ai_tokens_7d.toLocaleString('ko-KR')} / ${formatKrw(data.summary.estimated_ai_cost_7d_krw)}` },
    { type: 'taste_profiles', label: '독서 성향 프로필', value: data.summary.taste_profile_users, sub: `마케팅 동의 ${data.summary.marketing_consented_users}` },
    { type: 'ai_runs', label: 'AI 추천 실행', value: data.summary.recommendation_runs, sub: `토론 세션 ${data.summary.discussion_sessions}` },
    { type: 'sentence_posts', label: '문장 SNS 게시글', value: data.summary.sentence_posts, sub: `제휴 문의 ${data.summary.partnership_inquiries}` },
  ];

  summaryGrid.innerHTML = cards.map((card) => `
    <a class="erp-card erp-card-link" href="/erp-explorer.html?type=${encodeURIComponent(card.type)}">
      <p class="erp-card-label">${card.label}</p>
      <p class="erp-card-value">${card.value}</p>
      <p class="erp-card-sub">${card.sub}</p>
    </a>
  `).join('');

  recentEl.innerHTML = data.recent_inquiries.length
    ? data.recent_inquiries.map((item) => `
        <article class="erp-compact-item" data-recent-inquiry-id="${item.id}" data-recent-inquiry-type="${item.is_partnership ? 'partnership' : 'general'}">
          <div class="erp-item-top">
            <h5 class="erp-item-title">${escapeHtml(item.title)}</h5>
            <span class="erp-badge ${item.status === 'completed' ? 'completed' : 'pending'}">${item.status === 'completed' ? '답변완료' : '답변대기'}</span>
          </div>
          <div class="erp-fact-row">
            ${renderFact('사용자', item.user_name || '-')}
            ${renderFact('이메일', item.user_email || '-')}
          </div>
          <div class="erp-fact-row" style="margin-top:10px;">
            ${renderFact('닉네임', item.user_nickname || '-')}
            ${renderFact('전화번호', item.user_phone_number || '-')}
            ${renderFact('생년월일', formatDateOnly(item.user_birth_date))}
            ${renderFact('성별', getGenderLabel(item.user_gender_label || item.user_gender))}
          </div>
          <p class="erp-item-copy">${formatDate(item.created_at)}</p>
        </article>
      `).join('')
    : '<div class="erp-empty-state">최근 문의가 없습니다.</div>';

  recentEl.querySelectorAll('[data-recent-inquiry-id]').forEach((card) => {
    card.addEventListener('click', async () => {
      const id = Number((card as HTMLElement).dataset.recentInquiryId);
      const panel = ((card as HTMLElement).dataset.recentInquiryType as InquiryPanelKey) || 'general';
      if (!id) return;
      if (panel === 'partnership') {
        erpState.partnershipPage = 1;
        erpState.selectedPartnershipId = id;
      } else {
        erpState.inquiryPage = 1;
        erpState.selectedInquiryId = id;
      }
      await loadInquiries(panel);
      document.getElementById(panel === 'partnership' ? 'erpPartnershipsSection' : 'erpInquiriesSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function renderAdminNotes(): void {
  const listEl = document.getElementById('erpNotesList');
  if (!listEl) return;

  listEl.innerHTML = erpState.notes.length
    ? erpState.notes.map((note) => `
        <article class="erp-note-thread">
          <div class="erp-note-main">
            <div class="erp-item-top">
              <strong>${escapeHtml(note.author.name || '운영자')}</strong>
              <span class="erp-item-copy">${formatDate(note.created_at)}</span>
            </div>
            <p class="erp-detail-copy">${escapeHtml(note.content)}</p>
            <p class="erp-item-copy">${escapeHtml(note.author.email || '-')}</p>
            ${note.author.id === erpState.currentAdminUserId ? `
              <div class="erp-chip-row">
                <button type="button" class="erp-primary-btn" data-note-edit="${note.id}">메모 수정</button>
                <button type="button" class="erp-primary-btn" data-note-delete="${note.id}">메모 삭제</button>
              </div>
            ` : ''}
          </div>
          <div class="erp-note-comments">
            ${note.comments.length
              ? note.comments.map((comment) => `
                  <article class="erp-note-comment">
                    <div class="erp-item-top">
                      <strong>${escapeHtml(comment.author.name || '운영자')}</strong>
                      <span class="erp-item-copy">${formatDate(comment.created_at)}</span>
                    </div>
                    <p class="erp-detail-copy">${escapeHtml(comment.content)}</p>
                    ${comment.author.id === erpState.currentAdminUserId ? `
                      <div class="erp-chip-row">
                        <button type="button" class="erp-primary-btn" data-note-comment-edit="${comment.id}">댓글 수정</button>
                        <button type="button" class="erp-primary-btn" data-note-comment-delete="${comment.id}">댓글 삭제</button>
                      </div>
                    ` : ''}
                  </article>
                `).join('')
              : '<div class="erp-empty-state">아직 댓글이 없습니다.</div>'}
          </div>
          <div class="erp-note-comment-compose">
            <textarea data-note-comment-id="${note.id}" placeholder="이 메모에 댓글 남기기"></textarea>
            <button type="button" class="erp-primary-btn" data-note-comment-submit="${note.id}">댓글 등록</button>
          </div>
        </article>
      `).join('')
    : '<div class="erp-empty-state">등록된 운영 메모가 없습니다.</div>';

  listEl.querySelectorAll('[data-note-comment-submit]').forEach((button) => {
    button.addEventListener('click', () => {
      const noteId = Number((button as HTMLElement).dataset.noteCommentSubmit);
      if (!noteId) return;
      void submitAdminNoteComment(noteId);
    });
  });

  listEl.querySelectorAll('[data-note-edit]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const noteId = Number((button as HTMLElement).dataset.noteEdit);
      if (!noteId) return;
      void updateAdminNote(noteId);
    });
  });

  listEl.querySelectorAll('[data-note-delete]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const noteId = Number((button as HTMLElement).dataset.noteDelete);
      if (!noteId) return;
      void deleteAdminNote(noteId);
    });
  });

  listEl.querySelectorAll('[data-note-comment-edit]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const commentId = Number((button as HTMLElement).dataset.noteCommentEdit);
      if (!commentId) return;
      void updateAdminNoteComment(commentId);
    });
  });

  listEl.querySelectorAll('[data-note-comment-delete]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const commentId = Number((button as HTMLElement).dataset.noteCommentDelete);
      if (!commentId) return;
      void deleteAdminNoteComment(commentId);
    });
  });
}

async function loadAdminNotes(): Promise<void> {
  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/notes`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('운영 메모를 불러오지 못했습니다.');

  const data = (await response.json()) as AdminNotesResponse;
  erpState.notes = data.notes || [];
  renderAdminNotes();
}

async function loadUsers(): Promise<void> {
  const params = new URLSearchParams({
    skip: String((erpState.userPage - 1) * ERP_USER_PAGE_SIZE),
    limit: String(ERP_USER_PAGE_SIZE),
  });
  if (erpState.userSearch) params.set('search', erpState.userSearch);

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/users?${params.toString()}`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('사용자 목록을 불러오지 못했습니다.');

  const data = (await response.json()) as UserListResponse;
  erpState.users = data.users;
  erpState.userTotal = data.total;
  if (!erpState.selectedUserId || !data.users.some((user) => user.id === erpState.selectedUserId)) {
    erpState.selectedUserId = data.users[0]?.id ?? null;
  }

  renderUserList();
  renderUserPagination();
  if (erpState.selectedUserId) {
    await loadUserDetail(erpState.selectedUserId);
  } else {
    const detailEl = document.getElementById('erpUserDetail');
    if (detailEl) detailEl.innerHTML = '<div class="erp-empty-state">조회된 사용자가 없습니다.</div>';
  }
}

function renderUserList(): void {
  const listEl = document.getElementById('erpUsersList');
  if (!listEl) return;

  listEl.innerHTML = erpState.users.length
    ? erpState.users.map((user) => `
        <article class="erp-user-item ${user.id === erpState.selectedUserId ? 'active' : ''}" data-user-id="${user.id}">
          <div class="erp-item-top erp-item-top--user">
            <h5 class="erp-item-title">${escapeHtml(user.nickname || user.name)}</h5>
            <div class="erp-user-item-actions">
              <span class="erp-chip ${user.is_active ? 'ok' : 'danger'}">${user.is_active ? '활성' : '비활성'}</span>
              <button type="button" class="erp-user-delete-btn" data-user-delete="${user.id}" aria-label="계정 삭제">×</button>
            </div>
          </div>
          <div class="erp-fact-row">
            ${renderFact('이름', user.name || '-')}
            ${renderFact('이메일', user.email)}
          </div>
          <div class="erp-fact-row" style="margin-top:10px;">
            ${renderFact('전화번호', user.phone_number || '-')}
            ${renderFact('생년월일', formatDateOnly(user.birth_date))}
            ${renderFact('성별', getGenderLabel(user.gender_label || user.gender))}
          </div>
          <p class="erp-item-copy">최근 활동 ${formatDate(user.last_activity_at)}</p>
          <div class="erp-chip-row" style="margin-top:10px;">
            <span class="erp-chip ${getConsentChipClass(user.consents.marketing_notice)}">마케팅 ${user.consents.marketing_notice ? '동의' : '미동의'}</span>
            <span class="erp-chip ${getConsentChipClass(user.consents.personalization_status)}">개인화 ${escapeHtml(user.consents.personalization_status)}</span>
            <span class="erp-chip ${user.taste_profile.ready ? 'ok' : 'warn'}">성향 ${user.taste_profile.ready ? '있음' : '없음'}</span>
          </div>
          <div class="erp-stat-row" style="margin-top:10px;">
            <span class="erp-item-copy">AI 토큰 ${user.ai_token_usage.estimated_total.toLocaleString('ko-KR')}</span>
            <span class="erp-item-copy">문의 ${user.activity_counts.inquiries}</span>
          </div>
        </article>
      `).join('')
    : '<div class="erp-empty-state">조회된 사용자가 없습니다.</div>';

  listEl.querySelectorAll('.erp-user-item').forEach((item) => {
    item.addEventListener('click', () => {
      const id = Number((item as HTMLElement).dataset.userId);
      if (!id) return;
      erpState.selectedUserId = id;
      renderUserList();
      void loadUserDetail(id);
    });
  });

  listEl.querySelectorAll('[data-user-delete]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const userId = Number((button as HTMLElement).dataset.userDelete);
      if (!userId) return;
      void deleteUserAccount(userId);
    });
  });
}

function renderUserPagination(): void {
  const el = document.getElementById('erpUserPagination');
  if (!el) return;
  const totalPages = Math.ceil(erpState.userTotal / ERP_USER_PAGE_SIZE);
  if (totalPages <= 1) {
    el.innerHTML = '';
    return;
  }

  let html = '';
  for (let page = 1; page <= totalPages; page += 1) {
    html += `<button type="button" class="${page === erpState.userPage ? 'active' : ''}" data-user-page="${page}">${page}</button>`;
  }
  el.innerHTML = html;
  el.querySelectorAll('button[data-user-page]').forEach((button) => {
    button.addEventListener('click', () => {
      const page = Number((button as HTMLElement).dataset.userPage);
      if (!page || page === erpState.userPage) return;
      erpState.userPage = page;
      void loadUsers();
    });
  });
}

function renderUserDetail(): void {
  const detailEl = document.getElementById('erpUserDetail');
  if (!detailEl) return;

  const user = erpState.selectedUserDetail;
  if (!user) {
    detailEl.innerHTML = '<div class="erp-empty-state">조회된 사용자가 없습니다.</div>';
    return;
  }

  detailEl.innerHTML = `
    <div class="erp-detail-stack">
      <div class="erp-detail-grid">
        <section class="erp-detail-card">
          <h5>계정 기본 정보</h5>
          <dl>
            <div class="erp-key-value"><dt>닉네임</dt><dd>${escapeHtml(user.nickname || '-')}</dd></div>
            <div class="erp-key-value"><dt>이름</dt><dd>${escapeHtml(user.name)}</dd></div>
            <div class="erp-key-value"><dt>이메일</dt><dd>${escapeHtml(user.email)}</dd></div>
            <div class="erp-key-value"><dt>전화번호</dt><dd>${escapeHtml(user.phone_number || '-')}</dd></div>
            <div class="erp-key-value"><dt>생년월일</dt><dd>${escapeHtml(formatDateOnly(user.birth_date))}</dd></div>
            <div class="erp-key-value"><dt>성별</dt><dd>${escapeHtml(getGenderLabel(user.gender_label || user.gender))}</dd></div>
            <div class="erp-key-value"><dt>가입 방식</dt><dd>${escapeHtml(getLoginProviderLabel(user.oauth_provider))}</dd></div>
            <div class="erp-key-value"><dt>가입일</dt><dd>${formatDate(user.created_at)}</dd></div>
            <div class="erp-key-value"><dt>최근 활동</dt><dd>${formatDate(user.last_activity_at)}</dd></div>
          </dl>
        </section>
        <section class="erp-detail-card">
          <h5>동의 및 설정 현황</h5>
          <div class="erp-chip-row">
            <span class="erp-chip ${getConsentChipClass(user.consents.email_notice)}">이메일 알림 ${user.consents.email_notice ? 'ON' : 'OFF'}</span>
            <span class="erp-chip ${getConsentChipClass(user.consents.sms_notice)}">SMS 알림 ${user.consents.sms_notice ? 'ON' : 'OFF'}</span>
            <span class="erp-chip ${getConsentChipClass(user.consents.marketing_notice)}">마케팅 ${user.consents.marketing_notice ? '동의' : '미동의'}</span>
            <span class="erp-chip ${getConsentChipClass(user.consents.personalization_status)}">개인화 ${escapeHtml(user.consents.personalization_status)}</span>
          </div>
          <div style="margin-top:14px;">
            <strong>${user.taste_profile.ready ? '독서 성향 프로필 존재' : '독서 성향 프로필 미생성'}</strong>
            <div class="erp-fact-row" style="margin-top:10px;">
              ${renderFact('독서 성향', user.taste_profile.summary || '생성된 프로필 요약이 없습니다.')}
            </div>
            <p class="erp-item-copy">신뢰도 ${user.taste_profile.confidence_score.toFixed(2)} / 갱신 ${formatDate(user.taste_profile.updated_at)}</p>
          </div>
        </section>
        <section class="erp-detail-card">
          <h5>활동 카운트</h5>
          <strong>${(user.activity_counts.recommendations + user.activity_counts.discussions + user.activity_counts.sentence_posts + user.activity_counts.sentence_comments + user.activity_counts.sentence_actions + user.activity_counts.inquiries).toLocaleString('ko-KR')}</strong>
          <div class="erp-chip-row">
            <span class="erp-chip">문의 ${user.activity_counts.inquiries}</span>
            <span class="erp-chip">AI 추천 ${user.activity_counts.recommendations}</span>
            <span class="erp-chip">AI 토론 ${user.activity_counts.discussions}</span>
            <span class="erp-chip">문장 작성 ${user.activity_counts.sentence_posts}</span>
            <span class="erp-chip">댓글 ${user.activity_counts.sentence_comments}</span>
            <span class="erp-chip">반응 ${user.activity_counts.sentence_actions}</span>
          </div>
        </section>
        <section class="erp-detail-card">
        <h5>AI 토큰 추정 사용량</h5>
        <strong>${user.ai_token_usage.estimated_total.toLocaleString('ko-KR')}</strong>
        <p class="erp-item-copy">최근 30일 ${user.ai_token_usage.estimated_30d.toLocaleString('ko-KR')}</p>
        <p class="erp-item-copy">누적 추정 비용 ${formatKrw(user.ai_token_usage.estimated_total_cost_krw)} / 최근 30일 ${formatKrw(user.ai_token_usage.estimated_30d_cost_krw)}</p>
        <p class="erp-item-copy">저장된 추천/토론 텍스트 길이 기준 추정치</p>
      </section>
      </div>
      <section class="erp-detail-card">
        <h5>사용자 활동 타임라인</h5>
        <p class="erp-item-copy">전체 ${erpState.selectedUserActivityTotal.toLocaleString('ko-KR')}건 중 ${erpState.selectedUserActivities.length.toLocaleString('ko-KR')}건 표시</p>
        <div class="erp-timeline-groups">
          ${renderActivityTimelineGroups(erpState.selectedUserActivities, user.activity_counts)}
        </div>
        ${erpState.selectedUserActivities.length < erpState.selectedUserActivityTotal ? `
          <div class="erp-pagination" style="margin-top:16px; justify-content:center;">
            <button type="button" id="erpActivityMoreButton">활동 더보기</button>
          </div>
        ` : ''}
      </section>
      <section class="erp-detail-card">
        <h5>최근 문의 이력</h5>
        <div class="erp-mini-inquiries">
          ${erpState.selectedUserRecentInquiries.length ? erpState.selectedUserRecentInquiries.map((item) => `
            <article class="erp-mini-inquiry-item">
              <div class="erp-item-top">
                <h5 class="erp-item-title">${escapeHtml(item.title)}</h5>
                <span class="erp-badge ${item.status === 'completed' ? 'completed' : 'pending'}">${item.status === 'completed' ? '답변완료' : '답변대기'}</span>
              </div>
              <div class="erp-fact-row">
                ${renderFact('분류', getCategoryLabel(item.category))}
                ${renderFact('접수일', formatDate(item.created_at))}
              </div>
              <p class="erp-detail-copy">${escapeHtml(item.content)}</p>
              ${item.admin_reply ? `
                <div class="erp-fact-row" style="margin-top:10px;">
                  ${renderFact('답변', item.admin_reply)}
                </div>
              ` : ''}
            </article>
          `).join('') : '<div class="erp-empty-state">문의 이력이 없습니다.</div>'}
        </div>
      </section>
    </div>
  `;

  detailEl.querySelectorAll('.erp-timeline-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const group = button.closest('.erp-timeline-group');
      if (!group) return;
      group.classList.toggle('is-open');
    });
  });

  detailEl.querySelector('#erpActivityMoreButton')?.addEventListener('click', () => {
    if (!erpState.selectedUserId) return;
    void loadUserDetail(erpState.selectedUserId, true);
  });
}

async function loadUserDetail(userId: number, append = false): Promise<void> {
  const activitySkip = append ? erpState.selectedUserActivities.length : 0;
  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/users/${userId}?activity_skip=${activitySkip}&activity_limit=${ERP_ACTIVITY_PAGE_SIZE}`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('사용자 상세 정보를 불러오지 못했습니다.');

  const data = (await response.json()) as UserDetailResponse;
  erpState.selectedUserDetail = data.user;
  erpState.selectedUserActivityTotal = data.activity_total;
  erpState.selectedUserRecentInquiries = data.recent_inquiries;
  erpState.selectedUserBetaSurveys = data.beta_surveys;
  erpState.selectedUserActivities = append ? [...erpState.selectedUserActivities, ...data.activities] : data.activities;
  renderUserDetail();
}

async function deleteUserAccount(userId: number): Promise<void> {
  const targetUser = erpState.users.find((user) => user.id === userId) || erpState.selectedUserDetail;
  if (!targetUser) return;

  const userLabel = targetUser.nickname || targetUser.name || `사용자 ${userId}`;
  const confirmed = window.confirm(`"${userLabel}" 계정과 귀속된 베타코드를 삭제할까요?\n이 작업은 되돌릴 수 없습니다.`);
  if (!confirmed) return;

  try {
    const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/users/${userId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    const payload = await response.json().catch(() => null) as { detail?: string; deleted_beta_access_codes?: number } | null;
    if (!response.ok) {
      throw new Error(payload?.detail || '사용자 삭제에 실패했습니다.');
    }

    erpState.users = erpState.users.filter((user) => user.id !== userId);
    erpState.userTotal = Math.max(0, erpState.userTotal - 1);

    if (erpState.users.length === 1 && erpState.userPage > 1) {
      erpState.userPage -= 1;
    }

    if (erpState.selectedUserId === userId) {
      erpState.selectedUserId = erpState.users[0]?.id ?? null;
      erpState.selectedUserDetail = null;
      erpState.selectedUserActivities = [];
      erpState.selectedUserActivityTotal = 0;
      erpState.selectedUserRecentInquiries = [];
      erpState.selectedUserBetaSurveys = [];
    }

    renderUserList();
    renderUserPagination();
    if (erpState.selectedUserId) {
      void loadUserDetail(erpState.selectedUserId);
    } else {
      const detailEl = document.getElementById('erpUserDetail');
      if (detailEl) detailEl.innerHTML = '<div class="erp-empty-state">조회된 사용자가 없습니다.</div>';
    }

    await Promise.all([loadSummary(), loadUsers()]);
    const deletedCodeCount = Number(payload?.deleted_beta_access_codes || 0);
    setStatus(
      deletedCodeCount > 0
        ? `계정과 귀속 베타코드 ${deletedCodeCount}건을 삭제했습니다.`
        : '계정을 삭제했습니다.',
    );
  } catch (error) {
    setStatus(error instanceof Error ? error.message : '사용자 삭제에 실패했습니다.', true);
  }
}

async function loadInquiries(panel: InquiryPanelKey = 'general'): Promise<void> {
  const config = getInquiryPanelConfig(panel);
  const params = new URLSearchParams({
    skip: String((config.page - 1) * ERP_INQUIRY_PAGE_SIZE),
    limit: String(ERP_INQUIRY_PAGE_SIZE),
    status_filter: config.status,
    inquiry_type: config.inquiryType,
  });
  if (config.search) params.set('search', config.search);

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/inquiries?${params.toString()}`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error(config.responseError);

  const data = (await response.json()) as InquiryListResponse;
  setInquiryPanelData(panel, data.inquiries, data.total);

  renderInquiryList(panel);
  renderInquiryPagination(panel);
  renderInquiryDetail(panel);
}

async function loadBetaSurveys(): Promise<void> {
  const [surveyResponse, feedbackResponse] = await Promise.all([
    fetch(`${ERP_API_BASE_URL}/api/v1/beta-surveys/admin?skip=0&limit=100`, {
      headers: getAuthHeaders(),
    }),
    fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/inquiries?skip=0&limit=50&inquiry_type=beta_feedback`, {
      headers: getAuthHeaders(),
    }),
  ]);

  if (!surveyResponse.ok) throw new Error('베타 설문 목록을 불러오지 못했습니다.');
  if (!feedbackResponse.ok) throw new Error('베타 자유 의견 목록을 불러오지 못했습니다.');

  const rawSurvey = (await surveyResponse.json()) as BetaSurveyListResponse;
  const rawFeedback = (await feedbackResponse.json()) as InquiryListResponse;

  const surveyItems: BetaInboxItem[] = (rawSurvey.surveys || []).map((item) => ({
    ...item,
    item_type: 'survey',
    item_key: `survey-${item.id}`,
  }));
  const feedbackItems: BetaInboxItem[] = (rawFeedback.inquiries || []).map((item) => ({
    ...item,
    item_type: 'feedback',
    item_key: `feedback-${item.id}`,
  }));

  const keyword = erpState.betaSearch.trim().toLowerCase();
  const merged = [...surveyItems, ...feedbackItems].filter((item) => {
    if (!keyword) return true;
    if (item.item_type === 'survey') {
      return (
        item.nickname?.toLowerCase().includes(keyword) ||
        item.user_name?.toLowerCase().includes(keyword) ||
        item.user_nickname?.toLowerCase().includes(keyword) ||
        item.opinion?.toLowerCase().includes(keyword) ||
        item.user_email?.toLowerCase().includes(keyword) ||
        item.user_phone_number?.toLowerCase().includes(keyword) ||
        item.user_birth_date?.toLowerCase().includes(keyword) ||
        getGenderLabel(item.user_gender_label || item.user_gender).toLowerCase().includes(keyword)
      );
    }

    return (
      item.title?.toLowerCase().includes(keyword) ||
      item.content?.toLowerCase().includes(keyword) ||
      item.user_name?.toLowerCase().includes(keyword) ||
      item.user_nickname?.toLowerCase().includes(keyword) ||
      item.user_email?.toLowerCase().includes(keyword) ||
      item.user_phone_number?.toLowerCase().includes(keyword) ||
      item.user_birth_date?.toLowerCase().includes(keyword) ||
      getGenderLabel(item.user_gender_label || item.user_gender).toLowerCase().includes(keyword)
    );
  }).sort((a, b) => {
    const aTime = new Date(a.created_at || 0).getTime();
    const bTime = new Date(b.created_at || 0).getTime();
    return bTime - aTime;
  });

  const statsResponse = await fetch(`${ERP_API_BASE_URL}/api/v1/beta-surveys/admin/stats/summary`, {
    headers: getAuthHeaders(),
  });
  if (!statsResponse.ok) throw new Error('베타 설문 통계를 불러오지 못했습니다.');
  const stats = (await statsResponse.json()) as BetaSurveyStatsResponse;

  const start = (erpState.betaPage - 1) * ERP_INQUIRY_PAGE_SIZE;
  erpState.betaSurveys = merged.slice(start, start + ERP_INQUIRY_PAGE_SIZE);
  erpState.betaTotal = merged.length;
  if (!erpState.selectedBetaSurveyId || !erpState.betaSurveys.some((item) => item.item_key === erpState.selectedBetaSurveyId)) {
    erpState.selectedBetaSurveyId = erpState.betaSurveys[0]?.item_key ?? null;
  }

  renderBetaSurveySummary(stats);
  renderBetaSurveyList();
  renderBetaSurveyPagination();
  renderBetaSurveyDetail();
}

async function loadBetaAccessCodes(): Promise<void> {
  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/beta-access-codes`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error('베타 코드 목록을 불러오지 못했습니다.');
  const data = (await response.json()) as BetaAccessCodeListResponse;
  erpState.betaAccessCodes = data.codes || [];
  renderBetaAccessCodes();
}

function renderBetaAccessCodes(): void {
  const listEl = document.getElementById('erpBetaCodeList');
  if (!listEl) return;

  listEl.innerHTML = erpState.betaAccessCodes.length
    ? erpState.betaAccessCodes.map((item) => {
      const statusLabel = item.access_state_label || (!item.is_active
        ? '비활성'
        : item.expires_at && new Date(item.expires_at).getTime() < Date.now()
          ? '만료'
          : '사용 가능');
      const remaining = item.max_uses == null ? '무제한' : `${Math.max(item.max_uses - item.used_count, 0)}회 남음`;
      const assignedUser = item.assigned_user?.email
        ? `${item.assigned_user.name || item.assigned_user.nickname || '사용자'} / ${item.assigned_user.email}`
        : '미귀속';
      const createdBy = item.created_by?.name || item.created_by?.nickname || item.created_by?.email || '-';

      return `
        <article class="erp-beta-code-item">
          <div class="erp-beta-code-head">
            <div>
              <h5>${escapeHtml(item.label || '베타 접근 코드')}</h5>
              <p class="erp-beta-code-value">${escapeHtml(item.code)}</p>
            </div>
            <span class="erp-badge ${statusLabel === '사용 가능' ? 'completed' : 'pending'}">${statusLabel}</span>
          </div>
          <div class="erp-fact-row">
            ${renderFact('남은 횟수', remaining)}
            ${renderFact('사용 횟수', `${item.used_count}회`)}
            ${renderFact('귀속 계정', assignedUser)}
            ${renderFact('귀속 일시', formatDate(item.assigned_at))}
            ${renderFact('만료 일시', formatDate(item.expires_at))}
          </div>
          <div class="erp-fact-row" style="margin-top:10px;">
            ${renderFact('생성일', formatDate(item.created_at))}
            ${renderFact('최근 사용', formatDate(item.last_used_at))}
            ${renderFact('생성자', createdBy)}
          </div>
          ${item.description ? `<p class="erp-beta-code-description">${escapeHtml(item.description)}</p>` : ''}
          <div class="erp-beta-code-actions">
            <button type="button" class="erp-secondary-btn erp-beta-code-btn is-copy" data-beta-code-copy="${escapeHtml(item.code)}">코드 복사</button>
            <button type="button" class="erp-secondary-btn erp-beta-code-btn is-delete" data-beta-code-delete="${item.id}">삭제</button>
          </div>
        </article>
      `;
    }).join('')
    : '<div class="erp-empty-state">발급된 베타 코드가 없습니다.</div>';

  listEl.querySelectorAll<HTMLButtonElement>('[data-beta-code-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const code = button.dataset.betaCodeCopy;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        setStatus(`베타 코드 ${code}가 복사되었습니다.`);
      } catch (error) {
        console.error(error);
        setStatus('클립보드 복사에 실패했습니다.', true);
      }
    });
  });

  listEl.querySelectorAll<HTMLButtonElement>('[data-beta-code-delete]').forEach((button) => {
    button.addEventListener('click', () => {
      const codeId = Number(button.dataset.betaCodeDelete);
      if (!codeId) return;
      void deleteBetaAccessCode(codeId).catch((error) => {
        console.error(error);
        setStatus(error instanceof Error ? error.message : '베타 코드 삭제에 실패했습니다.', true);
      });
    });
  });
}

async function createBetaAccessCode(): Promise<void> {
  const codeInput = document.getElementById('erpBetaCodeValueInput') as HTMLInputElement | null;
  const maxUsesInput = document.getElementById('erpBetaCodeMaxUsesInput') as HTMLInputElement | null;
  const expiresAtInput = document.getElementById('erpBetaCodeExpiresAtInput') as HTMLInputElement | null;
  const descriptionInput = document.getElementById('erpBetaCodeDescriptionInput') as HTMLTextAreaElement | null;

  const code = codeInput?.value.trim().toUpperCase() || '';
  if (!code) {
    setStatus('생성할 베타 코드를 입력하세요.', true);
    codeInput?.focus();
    return;
  }

  const maxUsesRaw = maxUsesInput?.value.trim() || '';
  const maxUses = maxUsesRaw ? Number(maxUsesRaw) : null;
  if (maxUsesRaw && (!Number.isFinite(maxUses) || maxUses <= 0)) {
    setStatus('최대 사용 횟수는 1 이상의 숫자로 입력하세요.', true);
    maxUsesInput?.focus();
    return;
  }

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/beta-access-codes`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      code,
      max_uses: maxUses,
      expires_at: expiresAtInput?.value.trim() || null,
      description: descriptionInput?.value.trim() || null,
    }),
  });

  const payload = await response.json().catch(() => null) as { detail?: string } | null;
  if (!response.ok) {
    throw new Error(payload?.detail || '베타 코드 생성에 실패했습니다.');
  }

  if (codeInput) codeInput.value = '';
  if (maxUsesInput) maxUsesInput.value = '';
  if (expiresAtInput) expiresAtInput.value = '';
  if (descriptionInput) descriptionInput.value = '';

  await loadBetaAccessCodes();
  setStatus('베타 코드가 생성되었습니다.');
}

async function deleteBetaAccessCode(codeId: number): Promise<void> {
  if (!window.confirm('이 베타 코드를 삭제하시겠습니까?')) return;

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/beta-access-codes/${codeId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });

  const payload = await response.json().catch(() => null) as { detail?: string } | null;
  if (!response.ok) {
    throw new Error(payload?.detail || '베타 코드 삭제에 실패했습니다.');
  }

  await loadBetaAccessCodes();
  setStatus('베타 코드가 삭제되었습니다.');
}

function renderInquiryList(panel: InquiryPanelKey = 'general'): void {
  const config = getInquiryPanelConfig(panel);
  const listEl = document.getElementById(config.listId);
  if (!listEl) return;
  const items = config.items;
  const selectedId = config.selectedId;

  listEl.innerHTML = items.length
    ? items.map((item) => `
        <article class="erp-inquiry-item ${item.id === selectedId ? 'active' : ''}" ${config.itemDataAttr}="${item.id}">
          <div class="erp-item-top">
            <h5 class="erp-item-title">${escapeHtml(item.title)}</h5>
            <span class="erp-badge ${item.status === 'completed' ? 'completed' : 'pending'}">${item.status === 'completed' ? '답변완료' : '답변대기'}</span>
          </div>
          <div class="erp-fact-row">
            ${renderFact('사용자', item.user_name || '-')}
            ${renderFact('이메일', item.user_email || '-')}
          </div>
          <div class="erp-fact-row" style="margin-top:10px;">
            ${renderFact('닉네임', item.user_nickname || '-')}
            ${renderFact('전화번호', item.user_phone_number || '-')}
            ${renderFact('생년월일', formatDateOnly(item.user_birth_date))}
            ${renderFact('성별', getGenderLabel(item.user_gender_label || item.user_gender))}
          </div>
          <div class="erp-fact-row" style="margin-top:10px;">
            ${renderFact('분류', getCategoryLabel(item.category))}
            ${renderFact('접수일', formatDate(item.created_at))}
          </div>
          <div class="erp-chip-row" style="margin-top:10px;">
            ${panel === 'partnership'
              ? '<span class="erp-badge partnership">제휴 문의</span>'
              : '<span class="erp-badge">일반 문의</span>'}
          </div>
        </article>
      `).join('')
    : `<div class="erp-empty-state">조회된 ${config.emptyLabel}이 없습니다.</div>`;

  listEl.querySelectorAll('.erp-inquiry-item').forEach((item) => {
    item.addEventListener('click', () => {
      const id = Number((item as HTMLElement).getAttribute(config.itemDataAttr));
      if (!id) return;
      setInquiryPanelSelectedId(panel, id);
      renderInquiryList(panel);
      renderInquiryDetail(panel);
    });
  });
}

function renderInquiryPagination(panel: InquiryPanelKey = 'general'): void {
  const config = getInquiryPanelConfig(panel);
  const el = document.getElementById(config.paginationId);
  if (!el) return;
  const totalPages = Math.ceil(config.total / ERP_INQUIRY_PAGE_SIZE);
  if (totalPages <= 1) {
    el.innerHTML = '';
    return;
  }

  let html = '';
  for (let page = 1; page <= totalPages; page += 1) {
    html += `<button type="button" class="${page === config.page ? 'active' : ''}" data-panel-page="${page}">${page}</button>`;
  }
  el.innerHTML = html;
  el.querySelectorAll('button').forEach((button) => {
    button.addEventListener('click', () => {
      const page = Number((button as HTMLElement).dataset.panelPage);
      if (!page || page === config.page) return;
      setInquiryPanelPage(panel, page);
      void loadInquiries(panel);
    });
  });
}

function renderInquiryDetail(panel: InquiryPanelKey = 'general'): void {
  const config = getInquiryPanelConfig(panel);
  const detailEl = document.getElementById(config.detailId);
  if (!detailEl) return;

  const item = config.items.find((entry) => entry.id === config.selectedId);
  if (!item) {
    detailEl.innerHTML = `<div class="erp-empty-state">왼쪽 목록에서 ${config.emptyLabel}을 선택하세요.</div>`;
    return;
  }

  detailEl.innerHTML = `
    <div class="erp-detail-stack">
      <section class="erp-detail-card">
        <h5>${config.detailTitle} 기본 정보</h5>
        <dl>
          <div class="erp-key-value"><dt>${panel === 'partnership' ? '제휴 번호' : '문의 번호'}</dt><dd>#${item.id}</dd></div>
          <div class="erp-key-value"><dt>유형</dt><dd>${escapeHtml(getCategoryLabel(item.category))} / ${config.typeLabel}</dd></div>
          <div class="erp-key-value"><dt>상태</dt><dd>${item.status === 'completed' ? '답변완료' : '답변대기'}</dd></div>
          <div class="erp-key-value"><dt>등록일</dt><dd>${formatDate(item.created_at)}</dd></div>
        </dl>
      </section>
      <section class="erp-detail-card">
        <h5>문의자 정보</h5>
        <dl>
          <div class="erp-key-value"><dt>이름</dt><dd>${escapeHtml(item.user_name || '-')}</dd></div>
          <div class="erp-key-value"><dt>닉네임</dt><dd>${escapeHtml(item.user_nickname || '-')}</dd></div>
          <div class="erp-key-value"><dt>이메일</dt><dd>${escapeHtml(item.user_email || '-')}</dd></div>
          <div class="erp-key-value"><dt>전화번호</dt><dd>${escapeHtml(item.user_phone_number || '-')}</dd></div>
          <div class="erp-key-value"><dt>생년월일</dt><dd>${escapeHtml(formatDateOnly(item.user_birth_date))}</dd></div>
          <div class="erp-key-value"><dt>성별</dt><dd>${escapeHtml(getGenderLabel(item.user_gender_label || item.user_gender))}</dd></div>
        </dl>
      </section>
      <section class="erp-detail-card">
        <h5>${config.contentTitle}</h5>
        <p class="erp-detail-copy">${escapeHtml(item.content)}</p>
      </section>
      <section class="erp-detail-card">
        <h5>답변</h5>
        <p class="erp-detail-copy">${escapeHtml(item.admin_reply || '아직 등록된 답변이 없습니다.')}</p>
      </section>
      ${item.status === 'completed' ? `
        <section class="erp-detail-card">
          <h5>답변 상태</h5>
          <div class="erp-inquiry-actions">
            <button type="button" class="erp-primary-btn" disabled>답변 완료</button>
          </div>
        </section>
      ` : `
        <section class="erp-detail-card">
          <h5>답변 작성</h5>
          <div class="erp-detail-reply">
            <textarea id="${config.replyTextareaId}" placeholder="운영자가 사용자에게 전달할 답변을 작성하세요."></textarea>
            <div class="erp-inquiry-actions">
              <button type="button" class="erp-primary-btn" id="${config.replySubmitId}" data-inquiry-id="${item.id}">답변 저장</button>
            </div>
          </div>
        </section>
      `}
    </div>
  `;

  if (item.status !== 'completed') {
    const submitBtn = document.getElementById(config.replySubmitId);
    submitBtn?.addEventListener('click', () => {
      void submitInquiryReply(item.id, panel);
    });
  }
}

function renderBetaSurveySummary(stats: BetaSurveyStatsResponse): void {
  const el = document.getElementById('erpBetaSummaryGrid');
  if (!el) return;

  const cards = [
    ['전체 설문', stats.total, '현재까지 제출된 전체 응답'],
    ['매일 사용', stats.daily, '고빈도 이용자 응답'],
    ['주간 3회 이상', stats.weekly, '중간 빈도 이용자 응답'],
    ['처음 사용', stats.first, '신규 체험 사용자 응답'],
  ];

  el.innerHTML = cards.map(([label, value, sub]) => `
    <article class="erp-card">
      <p class="erp-card-label">${label}</p>
      <p class="erp-card-value">${value}</p>
      <p class="erp-card-sub">${sub}</p>
    </article>
  `).join('');
}

function renderBetaSurveyList(): void {
  const listEl = document.getElementById('erpBetaList');
  if (!listEl) return;

  listEl.innerHTML = erpState.betaSurveys.length
    ? erpState.betaSurveys.map((item) => `
        <article class="erp-inquiry-item ${item.item_key === erpState.selectedBetaSurveyId ? 'active' : ''}" data-beta-id="${item.item_key}">
          <div class="erp-item-top">
            <h5 class="erp-item-title">${escapeHtml(item.item_type === 'survey' ? item.nickname : getBetaFeedbackDisplayTitle(item.title))}</h5>
            <span class="erp-badge ${item.item_type === 'survey' ? 'completed' : 'pending'}">${item.item_type === 'survey' ? `객관식 설문 · 만족도 ${item.satisfaction}/5` : '자유 의견'}</span>
          </div>
          <div class="erp-fact-row">
            ${renderFact('실명', item.user_name || '-')}
            ${renderFact('닉네임', item.user_nickname || '-')}
            ${renderFact('이메일', item.user_email || '-')}
            ${renderFact(item.item_type === 'survey' ? '사용 빈도' : '유형', item.item_type === 'survey' ? getUsageLevelLabel(item.usage_level) : '베타 자유 의견')}
          </div>
          <div class="erp-fact-row" style="margin-top:10px;">
            ${renderFact('전화번호', item.user_phone_number || '-')}
            ${renderFact('생년월일', formatDateOnly(item.user_birth_date))}
            ${renderFact('성별', getGenderLabel(item.user_gender_label || item.user_gender))}
          </div>
          <p class="erp-item-copy">${item.item_type === 'survey' ? formatDate(item.created_at) : `${escapeHtml(getBetaFeedbackDisplayContent(item.content).slice(0, 120))} · ${formatDate(item.created_at)}`}</p>
        </article>
      `).join('')
    : '<div class="erp-empty-state">조회된 베타 설문 및 자유 의견이 없습니다.</div>';

  listEl.querySelectorAll('.erp-inquiry-item').forEach((item) => {
    item.addEventListener('click', () => {
      const id = (item as HTMLElement).dataset.betaId;
      if (!id) return;
      erpState.selectedBetaSurveyId = id;
      renderBetaSurveyList();
      renderBetaSurveyDetail();
    });
  });
}

function renderBetaSurveyPagination(): void {
  const el = document.getElementById('erpBetaPagination');
  if (!el) return;
  const totalPages = Math.ceil(erpState.betaTotal / ERP_INQUIRY_PAGE_SIZE);
  if (totalPages <= 1) {
    el.innerHTML = '';
    return;
  }

  let html = '';
  for (let page = 1; page <= totalPages; page += 1) {
    html += `<button type="button" class="${page === erpState.betaPage ? 'active' : ''}" data-beta-page="${page}">${page}</button>`;
  }
  el.innerHTML = html;
  el.querySelectorAll('button[data-beta-page]').forEach((button) => {
    button.addEventListener('click', () => {
      const page = Number((button as HTMLElement).dataset.betaPage);
      if (!page || page === erpState.betaPage) return;
      erpState.betaPage = page;
      void loadBetaSurveys();
    });
  });
}

function renderBetaSurveyDetail(): void {
  const detailEl = document.getElementById('erpBetaDetail');
  if (!detailEl) return;

  const item = erpState.betaSurveys.find((entry) => entry.item_key === erpState.selectedBetaSurveyId);
  if (!item) {
    detailEl.innerHTML = '<div class="erp-empty-state">왼쪽 목록에서 설문 또는 자유 의견을 선택하세요.</div>';
    return;
  }

  if (item.item_type === 'feedback') {
    detailEl.innerHTML = `
      <div class="erp-detail-stack">
        <section class="erp-detail-card">
          <h5>작성자 정보</h5>
          <dl>
            <div class="erp-key-value"><dt>의견 번호</dt><dd>#${item.id}</dd></div>
            <div class="erp-key-value"><dt>실명</dt><dd>${escapeHtml(item.user_name || '-')}</dd></div>
            <div class="erp-key-value"><dt>닉네임</dt><dd>${escapeHtml(item.user_nickname || '-')}</dd></div>
            <div class="erp-key-value"><dt>이메일</dt><dd>${escapeHtml(item.user_email || '-')}</dd></div>
            <div class="erp-key-value"><dt>전화번호</dt><dd>${escapeHtml(item.user_phone_number || '-')}</dd></div>
            <div class="erp-key-value"><dt>생년월일</dt><dd>${escapeHtml(formatDateOnly(item.user_birth_date))}</dd></div>
            <div class="erp-key-value"><dt>성별</dt><dd>${escapeHtml(getGenderLabel(item.user_gender_label || item.user_gender))}</dd></div>
            <div class="erp-key-value"><dt>작성일</dt><dd>${formatDate(item.created_at)}</dd></div>
          </dl>
        </section>
        <section class="erp-detail-card">
          <h5>제목</h5>
          <p class="erp-detail-copy">${escapeHtml(getBetaFeedbackDisplayTitle(item.title))}</p>
        </section>
        <section class="erp-detail-card">
          <h5>의견 내용</h5>
          <p class="erp-detail-copy">${escapeHtml(getBetaFeedbackDisplayContent(item.content))}</p>
        </section>
      </div>
    `;
    return;
  }

  detailEl.innerHTML = `
    <div class="erp-detail-stack">
      <section class="erp-detail-card">
        <h5>응답자 정보</h5>
        <dl>
          <div class="erp-key-value"><dt>설문 번호</dt><dd>#${item.id}</dd></div>
          <div class="erp-key-value"><dt>닉네임</dt><dd>${escapeHtml(item.nickname)}</dd></div>
          <div class="erp-key-value"><dt>실명</dt><dd>${escapeHtml(item.user_name || '-')}</dd></div>
          <div class="erp-key-value"><dt>이메일</dt><dd>${escapeHtml(item.user_email || '-')}</dd></div>
          <div class="erp-key-value"><dt>전화번호</dt><dd>${escapeHtml(item.user_phone_number || '-')}</dd></div>
          <div class="erp-key-value"><dt>생년월일</dt><dd>${escapeHtml(formatDateOnly(item.user_birth_date))}</dd></div>
          <div class="erp-key-value"><dt>성별</dt><dd>${escapeHtml(getGenderLabel(item.user_gender_label || item.user_gender))}</dd></div>
          <div class="erp-key-value"><dt>사용 빈도</dt><dd>${escapeHtml(getUsageLevelLabel(item.usage_level))}</dd></div>
          <div class="erp-key-value"><dt>만족도</dt><dd>${item.satisfaction}/5</dd></div>
          <div class="erp-key-value"><dt>제출일</dt><dd>${formatDate(item.created_at)}</dd></div>
        </dl>
      </section>
      <section class="erp-detail-card">
        <h5>설문 응답 미리보기</h5>
        ${renderBetaSurveyPreview(item, {
          id: 0,
          name: item.user_name || '사용자',
          nickname: item.user_nickname || item.nickname || null,
          email: item.user_email || '',
          phone_number: item.user_phone_number || null,
          birth_date: item.user_birth_date || null,
          gender: item.user_gender || null,
          gender_label: item.user_gender_label || null,
          profile_image: null,
          oauth_provider: 'local',
          is_admin: false,
          is_active: true,
          created_at: null,
          updated_at: null,
          last_activity_at: null,
          consents: {
            email_notice: false,
            sms_notice: false,
            marketing_notice: false,
            personalization_status: '-',
          },
          taste_profile: {
            ready: false,
            summary: null,
            confidence_score: 0,
            updated_at: null,
          },
          activity_counts: {
            inquiries: 0,
            recommendations: 0,
            discussions: 0,
            sentence_posts: 0,
            sentence_comments: 0,
            sentence_actions: 0,
          },
          ai_token_usage: {
            estimated_total: 0,
            estimated_30d: 0,
            estimated_total_cost_krw: 0,
            estimated_30d_cost_krw: 0,
          },
        })}
      </section>
    </div>
  `;
}

async function submitInquiryReply(inquiryId: number, panel: InquiryPanelKey = 'general'): Promise<void> {
  const textarea = document.getElementById(getInquiryPanelConfig(panel).replyTextareaId) as HTMLTextAreaElement | null;
  const reply = textarea?.value.trim() || '';
  if (!reply) {
    setStatus('답변 내용을 입력해주세요.', true);
    return;
  }

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/inquiries/admin/${inquiryId}/reply`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ admin_reply: reply }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(payload?.detail || '답변 저장에 실패했습니다.');
  }

  setStatus(`${getInquiryPanelConfig(panel).detailTitle} #${inquiryId} 답변을 저장했습니다.`);
  await Promise.all([loadSummary(), loadInquiries('general'), loadInquiries('partnership')]);
}

async function submitAdminNote(): Promise<void> {
  const textarea = document.getElementById('erpNoteTextarea') as HTMLTextAreaElement | null;
  const content = textarea?.value.trim() || '';
  if (!content) {
    setStatus('메모 내용을 입력해주세요.', true);
    return;
  }

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/notes`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ content }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(payload?.detail || '운영 메모 등록에 실패했습니다.');
  }

  if (textarea) textarea.value = '';
  setStatus('운영 메모를 등록했습니다.');
  await loadAdminNotes();
}

async function submitAdminNoteComment(noteId: number): Promise<void> {
  const textarea = document.querySelector(`[data-note-comment-id="${noteId}"]`) as HTMLTextAreaElement | null;
  const content = textarea?.value.trim() || '';
  if (!content) {
    setStatus('댓글 내용을 입력해주세요.', true);
    return;
  }

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/notes/${noteId}/comments`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ content }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(payload?.detail || '운영 메모 댓글 등록에 실패했습니다.');
  }

  setStatus(`운영 메모 #${noteId} 댓글을 등록했습니다.`);
  await loadAdminNotes();
}

async function updateAdminNote(noteId: number): Promise<void> {
  const note = erpState.notes.find((entry) => entry.id === noteId);
  if (!note) return;
  const content = window.prompt('메모 내용을 수정하세요.', note.content)?.trim() || '';
  if (!content) return;

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/notes/${noteId}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ content }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(payload?.detail || '운영 메모 수정에 실패했습니다.');
  }

  setStatus(`운영 메모 #${noteId} 수정이 완료되었습니다.`);
  await loadAdminNotes();
}

async function deleteAdminNote(noteId: number): Promise<void> {
  if (!window.confirm('이 메모를 삭제하시겠습니까?')) return;

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/notes/${noteId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(payload?.detail || '운영 메모 삭제에 실패했습니다.');
  }

  setStatus(`운영 메모 #${noteId} 삭제가 완료되었습니다.`);
  await loadAdminNotes();
}

async function updateAdminNoteComment(commentId: number): Promise<void> {
  const comment = erpState.notes.flatMap((note) => note.comments).find((entry) => entry.id === commentId);
  if (!comment) return;
  const content = window.prompt('댓글 내용을 수정하세요.', comment.content)?.trim() || '';
  if (!content) return;

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/notes/comments/${commentId}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ content }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(payload?.detail || '운영 메모 댓글 수정에 실패했습니다.');
  }

  setStatus(`운영 메모 댓글 #${commentId} 수정이 완료되었습니다.`);
  await loadAdminNotes();
}

async function deleteAdminNoteComment(commentId: number): Promise<void> {
  if (!window.confirm('이 댓글을 삭제하시겠습니까?')) return;

  const response = await fetch(`${ERP_API_BASE_URL}/api/v1/admin/erp/notes/comments/${commentId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(payload?.detail || '운영 메모 댓글 삭제에 실패했습니다.');
  }

  setStatus(`운영 메모 댓글 #${commentId} 삭제가 완료되었습니다.`);
  await loadAdminNotes();
}

function bindEvents(): void {
  document.querySelectorAll('[data-scroll-target]').forEach((button) => {
    button.addEventListener('click', () => {
      const targetId = (button as HTMLElement).dataset.scrollTarget;
      if (!targetId) return;
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.getElementById('erpRefreshBtn')?.addEventListener('click', () => {
    void initializeData();
  });

  document.getElementById('erpNoteSubmitBtn')?.addEventListener('click', () => {
    void submitAdminNote();
  });

  document.getElementById('erpUserSearchBtn')?.addEventListener('click', () => {
    const input = document.getElementById('erpUserSearchInput') as HTMLInputElement | null;
    erpState.userSearch = input?.value.trim() || '';
    erpState.userPage = 1;
    void loadUsers();
  });

  document.getElementById('erpInquirySearchBtn')?.addEventListener('click', () => {
    const input = document.getElementById('erpInquirySearchInput') as HTMLInputElement | null;
    erpState.inquirySearch = input?.value.trim() || '';
    erpState.inquiryPage = 1;
    void loadInquiries('general');
  });

  document.getElementById('erpPartnershipSearchBtn')?.addEventListener('click', () => {
    const input = document.getElementById('erpPartnershipSearchInput') as HTMLInputElement | null;
    erpState.partnershipSearch = input?.value.trim() || '';
    erpState.partnershipPage = 1;
    void loadInquiries('partnership');
  });

  document.getElementById('erpBetaSearchBtn')?.addEventListener('click', () => {
    const input = document.getElementById('erpBetaSearchInput') as HTMLInputElement | null;
    erpState.betaSearch = input?.value.trim() || '';
    erpState.betaPage = 1;
    void loadBetaSurveys();
  });

  document.getElementById('erpBetaCodeCreateBtn')?.addEventListener('click', () => {
    void createBetaAccessCode().catch((error) => {
      console.error(error);
      setStatus(error instanceof Error ? error.message : '베타 코드 생성에 실패했습니다.', true);
    });
  });

  document.getElementById('erpInquiryStatusFilter')?.addEventListener('change', (event) => {
    erpState.inquiryStatus = (event.target as HTMLSelectElement).value;
    erpState.inquiryPage = 1;
    void loadInquiries('general');
  });

  document.getElementById('erpPartnershipStatusFilter')?.addEventListener('change', (event) => {
    erpState.partnershipStatus = (event.target as HTMLSelectElement).value;
    erpState.partnershipPage = 1;
    void loadInquiries('partnership');
  });
}

async function initializeData(): Promise<void> {
  setStatus('ERP 데이터를 불러오는 중입니다...');
  await Promise.all([loadSummary(), loadUsers(), loadInquiries('general'), loadInquiries('partnership'), loadBetaSurveys(), loadBetaAccessCodes(), loadAdminNotes()]);
  setStatus('ERP 데이터가 최신 상태로 갱신되었습니다.');
}

async function initErpPage(): Promise<void> {
  const currentUser = await fetchCurrentUser();
  if (!currentUser) {
    renderAuthRequired('로그인이 필요합니다.');
    return;
  }

  if (!currentUser.is_admin) {
    renderAuthRequired('관리자 권한이 필요한 페이지입니다.');
    return;
  }

  document.body.classList.remove('erp-locked');
  erpState.currentAdminUserId = currentUser.id;

  bindEvents();

  try {
    await initializeData();
  } catch (error) {
    console.error(error);
    setStatus(error instanceof Error ? error.message : 'ERP 초기화에 실패했습니다.', true);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  void initErpPage();
});

export {};
