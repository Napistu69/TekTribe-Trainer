import { createHash } from 'crypto';
import {
  buildAuthorizeUrl,
  buildOverseerLogoutUrl,
  computeCodeChallenge,
  consumeCallbackParams,
  generateCodeVerifier,
  generateState,
  startPasskeyLogin,
} from '../overseerId';

function rfc7636Challenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

function installBrowserStubs() {
  const store = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  const location = {
    origin: 'http://localhost:5173',
    assign: jest.fn(),
  };

  Object.defineProperty(globalThis, 'sessionStorage', { value: sessionStorage, configurable: true });
  Object.defineProperty(globalThis, 'window', {
    value: { location, sessionStorage },
    configurable: true,
  });
  (globalThis as { __VITE_ENV__?: Record<string, string> }).__VITE_ENV__ = {
    VITE_API_URL: 'http://localhost:8000',
    VITE_OVERSEER_ID_ISSUER: 'https://id.overseer.ae',
    VITE_OVERSEER_ID_CLIENT_ID: 'tektribe-trainer',
  };

  return { store, location };
}

describe('overseerId PKCE helpers', () => {
  beforeEach(() => {
    installBrowserStubs();
  });

  it('computes an S256 PKCE challenge that matches SHA-256 base64url', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    await expect(computeCodeChallenge(verifier)).resolves.toBe(rfc7636Challenge(verifier));
  });

  it('generates a high-entropy verifier and state', () => {
    const verifier = generateCodeVerifier();
    const state = generateState();
    expect(verifier).toMatch(/^[A-Za-z0-9\-_]+$/);
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(state).toMatch(/^[A-Za-z0-9\-_]+$/);
    expect(state.length).toBeGreaterThan(16);
  });

  it('builds an authorize URL with PKCE S256 parameters', () => {
    const url = new URL(
      buildAuthorizeUrl({
        redirectUri: 'http://localhost:5173/callback',
        codeChallenge: 'challenge-value',
        state: 'state-value',
      }),
    );

    expect(url.origin).toBe('https://id.overseer.ae');
    expect(url.pathname).toBe('/authorize');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('tektribe-trainer');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5173/callback');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-value');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBe('state-value');
  });

  it('stores PKCE state and redirects to the issuer authorize endpoint', async () => {
    await startPasskeyLogin();
    const assigned = (window.location.assign as jest.Mock).mock.calls[0][0] as string;
    const url = new URL(assigned);
    expect(sessionStorage.getItem('tektribe.pkce.verifier')).toBeTruthy();
    expect(sessionStorage.getItem('tektribe.pkce.state')).toBe(url.searchParams.get('state'));
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5173/callback');
  });

  it('rejects a callback when the returned state does not match sessionStorage', async () => {
    sessionStorage.setItem('tektribe.pkce.verifier', 'verifier');
    sessionStorage.setItem('tektribe.pkce.state', 'expected-state');

    await expect(
      consumeCallbackParams('?code=abc&state=wrong-state'),
    ).rejects.toThrow(/state mismatch/i);
    expect(sessionStorage.getItem('tektribe.pkce.verifier')).toBeNull();
  });

  it('exchanges a valid callback code with the Trainer backend', async () => {
    sessionStorage.setItem('tektribe.pkce.verifier', 'stored-verifier');
    sessionStorage.setItem('tektribe.pkce.state', 'stored-state');

    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        user_id: 'user-1',
        session_token: 'session-1',
        is_new_user: true,
        tektribe_id: 'tt_123',
        display_name: 'Ember',
        email: null,
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const consumed = await consumeCallbackParams('?code=auth-code&state=stored-state');
    expect(consumed.result.user_id).toBe('user-1');
    expect(consumed.codeVerifier).toBe('stored-verifier');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/auth/exchange',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          code: 'auth-code',
          code_verifier: 'stored-verifier',
          redirect_uri: 'http://localhost:5173/callback',
        }),
      }),
    );
    expect(sessionStorage.getItem('tektribe.pkce.state')).toBeNull();
  });

  it('builds the Overseer logout URL with an encoded redirect', () => {
    expect(buildOverseerLogoutUrl('http://localhost:5173/login')).toBe(
      'https://id.overseer.ae/logout?redirect_uri=http%3A%2F%2Flocalhost%3A5173%2Flogin',
    );
  });
});
