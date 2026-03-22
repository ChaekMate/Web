(function () {
  const STORAGE_KEY = 'chaekmate_api_origin_override';
  const BETA_PENDING_CODE_STORAGE_KEY = 'chaekmate_pending_beta_code';
  const PAGES_DEV_API_ORIGIN = 'https://chaekmate-backend.onrender.com';
  const host = window.location.hostname || '';
  const isPagesDev = host.endsWith('.pages.dev');
  const params = new URLSearchParams(window.location.search);
  const queryOrigin = (params.get('__api_origin') || '').trim();
  const storedOrigin = (sessionStorage.getItem(STORAGE_KEY) || '').trim();
  const currentPath = window.location.pathname || '/';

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

  const clearAuthStorage = () => {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('userInfo');
    localStorage.removeItem('access_token');
    localStorage.removeItem('token');
    localStorage.removeItem('refresh_token');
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

    const token = getAccessToken();
    const apiOrigin = window.__CHAEKMATE_CONFIG__?.apiOrigin || '';

    if (!token || !apiOrigin) {
      redirectToBetaEntry(true);
      return;
    }

    try {
      const response = await fetch(`${apiOrigin}/beta-access/status`, {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        clearAuthStorage();
        redirectToBetaEntry(true);
        return;
      }

      if (!response.ok) {
        redirectToBetaEntry(true);
        return;
      }

      const payload = await response.json().catch(() => null);
      if (payload?.has_beta_access === true) {
        return;
      }

      redirectToBetaEntry(true);
    } catch {
      redirectToBetaEntry(true);
    }
  };

  void enforceAccessGate();
})();
