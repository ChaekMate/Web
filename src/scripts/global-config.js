(function () {
  const STORAGE_KEY = 'chaekmate_api_origin_override';
  const BETA_PENDING_CODE_STORAGE_KEY = 'chaekmate_pending_beta_code';
  const DESKTOP_LAYOUT_WIDTH_STORAGE_KEY = 'chaekmate_desktop_layout_width';
  const DESKTOP_LAYOUT_LOCK_CLASS = 'cm-desktop-layout-lock';
  const DESKTOP_LAYOUT_STYLE_ID = 'chaekmate-desktop-layout-lock-style';
  const DESKTOP_LAYOUT_MIN_WIDTH = 1100;
  const PAGES_DEV_API_ORIGIN = 'https://chaekmate-backend.onrender.com';
  const host = window.location.hostname || '';
  const isPagesDev = host.endsWith('.pages.dev');
  const params = new URLSearchParams(window.location.search);
  const queryOrigin = (params.get('__api_origin') || '').trim();
  const storedOrigin = (sessionStorage.getItem(STORAGE_KEY) || '').trim();
  const currentPath = window.location.pathname || '/';

  const injectDesktopLayoutLockStyle = () => {
    if (document.getElementById(DESKTOP_LAYOUT_STYLE_ID)) {
      return;
    }

    const style = document.createElement('style');
    style.id = DESKTOP_LAYOUT_STYLE_ID;
    style.textContent = `
      html.${DESKTOP_LAYOUT_LOCK_CLASS} {
        min-width: var(--cm-desktop-layout-width);
        overflow-x: auto;
      }

      html.${DESKTOP_LAYOUT_LOCK_CLASS} body {
        min-width: var(--cm-desktop-layout-width);
        overflow-x: auto;
      }
    `;
    document.head.appendChild(style);
  };

  const applyDesktopLayoutLock = () => {
    const isDesktopLike = window.matchMedia('(pointer:fine)').matches
      && Math.max(window.screen.width || 0, window.innerWidth || 0) >= DESKTOP_LAYOUT_MIN_WIDTH;

    if (!isDesktopLike) {
      document.documentElement.classList.remove(DESKTOP_LAYOUT_LOCK_CLASS);
      document.documentElement.style.removeProperty('--cm-desktop-layout-width');
      return;
    }

    const parsedStoredWidth = Number.parseInt(
      sessionStorage.getItem(DESKTOP_LAYOUT_WIDTH_STORAGE_KEY) || '',
      10,
    );
    const lockedWidth = Number.isFinite(parsedStoredWidth) && parsedStoredWidth >= DESKTOP_LAYOUT_MIN_WIDTH
      ? parsedStoredWidth
      : Math.max(window.innerWidth || DESKTOP_LAYOUT_MIN_WIDTH, DESKTOP_LAYOUT_MIN_WIDTH);

    sessionStorage.setItem(DESKTOP_LAYOUT_WIDTH_STORAGE_KEY, String(lockedWidth));
    injectDesktopLayoutLockStyle();
    document.documentElement.classList.add(DESKTOP_LAYOUT_LOCK_CLASS);
    document.documentElement.style.setProperty('--cm-desktop-layout-width', `${lockedWidth}px`);
  };

  applyDesktopLayoutLock();

  if (queryOrigin) {
    sessionStorage.setItem(STORAGE_KEY, queryOrigin);
  }

  window.__CHAEKMATE_CONFIG__ = window.__CHAEKMATE_CONFIG__ || {};

  if (window.__CHAEKMATE_CONFIG__.apiOrigin) {
    return;
  }

  if (queryOrigin) {
    window.__CHAEKMATE_CONFIG__.apiOrigin = queryOrigin;
    return;
  }

  if (storedOrigin) {
    window.__CHAEKMATE_CONFIG__.apiOrigin = storedOrigin;
    return;
  }

  if (isPagesDev && !PAGES_DEV_API_ORIGIN.includes('your-render-service')) {
    window.__CHAEKMATE_CONFIG__.apiOrigin = PAGES_DEV_API_ORIGIN;
  }

  const getPathAliases = (path) => {
    const aliases = new Set([path]);
    if (path.endsWith('.html')) {
      aliases.add(path.slice(0, -5));
    }
    return aliases;
  };

  const pathMatches = (path, targetPath) => getPathAliases(targetPath).has(path);

  const isAllowedPublicPath = (path) => (
    path === '/'
    || pathMatches(path, '/index.html')
    || pathMatches(path, '/chaekmate.html')
    || pathMatches(path, '/login.html')
    || pathMatches(path, '/auth-callback.html')
    || pathMatches(path, '/social-complete.html')
  );

  const isSignupPath = (path) => pathMatches(path, '/signup.html');

  const getAccessToken = () => {
    const raw = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!raw) {
      return null;
    }
    return raw.replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '').trim() || null;
  };

  const hasPendingBetaCode = () => {
    try {
      return Boolean(sessionStorage.getItem(BETA_PENDING_CODE_STORAGE_KEY));
    } catch {
      return false;
    }
  };

  const redirectToBetaEntry = (requireBetaCode = true) => {
    const target = requireBetaCode ? '/chaekmate.html?beta_required=1' : '/chaekmate.html';
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === target) {
      return;
    }
    window.location.replace(target);
  };

  const enforceAccessGate = async () => {
    if (isAllowedPublicPath(currentPath)) {
      return;
    }

    if (isSignupPath(currentPath)) {
      if (hasPendingBetaCode() || getAccessToken()) {
        return;
      }
      redirectToBetaEntry(true);
      return;
    }

    if (!getAccessToken()) {
      redirectToBetaEntry(true);
      return;
    }
  };

  void enforceAccessGate();
})();
