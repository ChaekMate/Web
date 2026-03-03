export interface LoginBlurGuardOptions {
  targets: Array<string | HTMLElement | null | undefined>;
  message: string;
  overlayContainer?: string | HTMLElement | null;
  title?: string;
  loginButtonText?: string;
  fixedOverlay?: boolean;
}

const ACCESS_TOKEN_KEY = 'access_token';
const TOKEN_FALLBACK_KEY = 'token';
const AUTH_GUARD_STYLE_ID = 'chaekmate-auth-guard-style';
const AUTH_GUARD_OVERLAY_ID = 'chaekmate-auth-guard-overlay';

function normalizeToken(raw: string | null): string | null {
  if (!raw) return null;
  const token = raw.replace(/^Bearer\s+/i, '').replace(/^\"|\"$/g, '').trim();
  return token || null;
}

export function getAccessToken(): string | null {
  return normalizeToken(localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem(TOKEN_FALLBACK_KEY));
}

export function isAuthenticated(): boolean {
  return Boolean(getAccessToken());
}

export function getLoginRedirectUrl(path?: string): string {
  const redirectPath = path || `${window.location.pathname}${window.location.search}`;
  return `/login.html?redirect=${encodeURIComponent(redirectPath)}`;
}

function ensureAuthGuardStyle(): void {
  if (document.getElementById(AUTH_GUARD_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = AUTH_GUARD_STYLE_ID;
  style.textContent = `
    .auth-guard-blur-target {
      filter: blur(8px);
      opacity: 0.55;
      pointer-events: none !important;
      user-select: none;
      transition: filter 0.18s ease, opacity 0.18s ease;
    }
    .auth-guard-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1200;
      background: rgba(255, 255, 255, 0.5);
      backdrop-filter: blur(2px);
      -webkit-backdrop-filter: blur(2px);
      padding: 20px;
    }
    .auth-guard-overlay.is-fixed {
      position: fixed;
    }
    .auth-guard-card {
      width: min(92vw, 420px);
      background: #fff;
      border: 2px solid #000;
      box-shadow: 8px 8px 0 #000;
      padding: 20px;
      text-align: center;
    }
    .auth-guard-title {
      font-size: 20px;
      font-weight: 900;
      margin: 0 0 10px;
    }
    .auth-guard-message {
      font-size: 14px;
      color: #333;
      margin: 0 0 16px;
      line-height: 1.5;
      word-break: keep-all;
    }
    .auth-guard-login-btn {
      border: 2px solid #000;
      background: #000;
      color: #fff;
      font-weight: 700;
      font-size: 14px;
      padding: 10px 14px;
      cursor: pointer;
      transition: all 0.18s ease;
    }
    .auth-guard-login-btn:hover {
      background: #fff;
      color: #000;
    }
  `;
  document.head.appendChild(style);
}

function resolveElements(targets: Array<string | HTMLElement | null | undefined>): HTMLElement[] {
  const resolved: HTMLElement[] = [];

  targets.forEach((target) => {
    if (!target) return;
    if (typeof target === 'string') {
      document.querySelectorAll<HTMLElement>(target).forEach((el) => resolved.push(el));
      return;
    }
    resolved.push(target);
  });

  return Array.from(new Set(resolved));
}

function resolveOverlayContainer(container?: string | HTMLElement | null): HTMLElement {
  if (!container) return document.body;
  if (typeof container === 'string') {
    return document.querySelector<HTMLElement>(container) || document.body;
  }
  return container;
}

export function applyLoginBlurGuard(options: LoginBlurGuardOptions): boolean {
  if (isAuthenticated()) return false;

  ensureAuthGuardStyle();

  const targets = resolveElements(options.targets);
  targets.forEach((el) => el.classList.add('auth-guard-blur-target'));

  const overlay = document.createElement('div');
  overlay.className = `auth-guard-overlay${options.fixedOverlay ? ' is-fixed' : ''}`;
  overlay.id = AUTH_GUARD_OVERLAY_ID;

  overlay.innerHTML = `
    <div class="auth-guard-card" role="dialog" aria-modal="true" aria-label="로그인 필요 안내">
      <h2 class="auth-guard-title">${options.title || '로그인이 필요합니다'}</h2>
      <p class="auth-guard-message">${options.message}</p>
      <button type="button" class="auth-guard-login-btn">${options.loginButtonText || '로그인하고 계속하기'}</button>
    </div>
  `;

  const loginBtn = overlay.querySelector('.auth-guard-login-btn') as HTMLButtonElement | null;
  loginBtn?.addEventListener('click', () => {
    window.location.href = getLoginRedirectUrl();
  });

  const container = resolveOverlayContainer(options.overlayContainer);
  if (!options.fixedOverlay) {
    const computed = window.getComputedStyle(container);
    if (computed.position === 'static') {
      container.style.position = 'relative';
    }
  }

  const existingOverlay = container.querySelector(`#${AUTH_GUARD_OVERLAY_ID}`);
  if (!existingOverlay) {
    container.appendChild(overlay);
  }

  return true;
}
