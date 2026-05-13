/**
 * Helper de autenticación para las páginas estáticas de Finanzas IA.
 *
 * Funcionalidad:
 *  - Al cargar, intenta usar el access token guardado en localStorage.
 *  - Si no hay token o expiró, hace POST /auth/dev-login y guarda los tokens.
 *  - Monkey-patchea window.fetch para inyectar `Authorization: Bearer <token>` automáticamente.
 *  - Si recibe 401, intenta /auth/refresh y reintenta la petición original una vez.
 *
 * Uso desde una página HTML:
 *  <script src="/auth.js"></script>
 *  <script>
 *    (async () => {
 *      await window.finanzasAuth.ensureAuth();
 *      // ahora todas las llamadas fetch ya llevan el token
 *      ...
 *    })();
 *  </script>
 */
(() => {
  const STORAGE_KEY = 'finanzas-ia-auth';
  const originalFetch = window.fetch.bind(window);

  function read() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
  }
  function write(v) { localStorage.setItem(STORAGE_KEY, JSON.stringify(v)); }
  function clear() { localStorage.removeItem(STORAGE_KEY); }

  async function devLogin() {
    const r = await originalFetch('/auth/dev-login', { method: 'POST' });
    if (!r.ok) throw new Error(`dev-login fallo (${r.status})`);
    const data = await r.json();
    write(data);
    return data;
  }

  async function refresh() {
    const state = read();
    if (!state?.refreshToken) return null;
    const r = await originalFetch('/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: state.refreshToken }),
    });
    if (!r.ok) return null;
    const data = await r.json();
    write({ ...state, accessToken: data.accessToken, accessTokenExpiresIn: data.accessTokenExpiresIn });
    return data;
  }

  async function ensureAuth() {
    let state = read();
    if (!state?.accessToken) {
      try {
        state = await devLogin();
      } catch (e) {
        console.error('Auto-login falló', e);
        throw e;
      }
    }
    return state;
  }

  function isSameOrigin(url) {
    try {
      const u = new URL(url, window.location.origin);
      return u.origin === window.location.origin;
    } catch {
      return typeof url === 'string' && url.startsWith('/');
    }
  }

  window.fetch = async function patchedFetch(input, init = {}) {
    const url = typeof input === 'string' || input instanceof URL ? input.toString() : input.url;
    if (!isSameOrigin(url)) return originalFetch(input, init);

    // No interferir con /auth/* (login/register/refresh/logout)
    if (url.startsWith('/auth/') || url.startsWith(window.location.origin + '/auth/')) {
      return originalFetch(input, init);
    }

    const state = read();
    if (state?.accessToken) {
      init.headers = { ...(init.headers || {}), Authorization: `Bearer ${state.accessToken}` };
    }
    let resp = await originalFetch(input, init);
    if (resp.status === 401) {
      const refreshed = await refresh();
      if (refreshed) {
        init.headers = { ...(init.headers || {}), Authorization: `Bearer ${refreshed.accessToken}` };
        resp = await originalFetch(input, init);
      } else {
        // Refresh falló — probar dev-login y reintentar
        try {
          const newState = await devLogin();
          init.headers = { ...(init.headers || {}), Authorization: `Bearer ${newState.accessToken}` };
          resp = await originalFetch(input, init);
        } catch {
          clear();
        }
      }
    }
    return resp;
  };

  window.finanzasAuth = {
    ensureAuth,
    devLogin,
    refresh,
    clear,
    state: read,
  };
})();
