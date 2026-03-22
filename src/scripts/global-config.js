(function () {
  const STORAGE_KEY = 'chaekmate_api_origin_override';
  const PAGES_DEV_API_ORIGIN = 'https://chaekmate-backend.onrender.com';
  const host = window.location.hostname || '';
  const isPagesDev = host.endsWith('.pages.dev');
  const params = new URLSearchParams(window.location.search);
  const queryOrigin = (params.get('__api_origin') || '').trim();
  const storedOrigin = (sessionStorage.getItem(STORAGE_KEY) || '').trim();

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
})();
