export {};

type RuntimeConfig = {
  apiOrigin: string;
  apiBaseUrl: string;
};

declare global {
  interface Window {
    __CHAEKMATE_CONFIG__?: {
      apiOrigin?: string;
    };
    CHAEKMATE_RUNTIME_CONFIG?: RuntimeConfig;
  }
}

const LOCAL_FRONTEND_HOSTS = new Set(['localhost', '127.0.0.1']);

function normalizeOrigin(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    return parsed.origin.replace(/\/$/, '');
  } catch (_error) {
    return null;
  }
}

function inferApiOrigin(): string {
  const windowConfigOrigin = normalizeOrigin(window.__CHAEKMATE_CONFIG__?.apiOrigin);
  if (windowConfigOrigin) return windowConfigOrigin;

  const metaOrigin = normalizeOrigin(
    document.querySelector<HTMLMetaElement>('meta[name="chaekmate-api-origin"]')?.content,
  );
  if (metaOrigin) return metaOrigin;

  const { protocol, hostname, port, origin } = window.location;

  if (LOCAL_FRONTEND_HOSTS.has(hostname) && ['3000', '4173', '5173', '5500', '8080', ''].includes(port)) {
    return `${protocol}//${hostname}:8000`;
  }

  if (hostname.startsWith('app.')) {
    return `${protocol}//api.${hostname.slice(4)}`;
  }

  return origin;
}

export const API_ORIGIN = inferApiOrigin();
export const API_BASE_URL = `${API_ORIGIN}/api/v1`;

window.CHAEKMATE_RUNTIME_CONFIG = {
  apiOrigin: API_ORIGIN,
  apiBaseUrl: API_BASE_URL,
};
