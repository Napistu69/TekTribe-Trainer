const PKCE_VERIFIER_KEY = 'tektribe.pkce.verifier';
const PKCE_STATE_KEY = 'tektribe.pkce.state';

const DEFAULT_ISSUER = 'https://id.overseer.ae';
const DEFAULT_CLIENT_ID = 'tektribe-trainer';

export interface ExchangeResult {
  user_id: string;
  session_token: string;
  is_new_user: boolean;
  lockdown_state?: { is_active?: boolean };
  email?: string | null;
  tektribe_id?: string | null;
  passkey_pubkey?: string | null;
  display_name?: string | null;
}

export interface CallbackExchange {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  result: ExchangeResult;
}

function viteEnv(name: 'VITE_OVERSEER_ID_ISSUER' | 'VITE_OVERSEER_ID_CLIENT_ID' | 'VITE_API_URL'): string | undefined {
  const env = import.meta.env as Record<string, string | undefined>;
  return env[name];
}

export function getOverseerIssuer(): string {
  return (viteEnv('VITE_OVERSEER_ID_ISSUER') || DEFAULT_ISSUER).replace(/\/$/, '');
}

export function getOverseerClientId(): string {
  return viteEnv('VITE_OVERSEER_ID_CLIENT_ID') || DEFAULT_CLIENT_ID;
}

function getApiUrl(): string {
  return viteEnv('VITE_API_URL') || 'http://localhost:8000';
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const value of bytes) {
    binary += String.fromCharCode(value);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomUrlSafe(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function generateCodeVerifier(): string {
  return randomUrlSafe(32);
}

export async function computeCodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return bytesToBase64Url(new Uint8Array(digest));
}

export function generateState(): string {
  return randomUrlSafe(24);
}

export function callbackRedirectUri(origin = window.location.origin): string {
  return `${origin}/callback`;
}

export function buildAuthorizeUrl(params: {
  issuer?: string;
  clientId?: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
}): string {
  const issuer = (params.issuer || getOverseerIssuer()).replace(/\/$/, '');
  const clientId = params.clientId || getOverseerClientId();
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: params.redirectUri,
    code_challenge: params.codeChallenge,
    code_challenge_method: 'S256',
    state: params.state,
  });
  return `${issuer}/authorize?${query.toString()}`;
}

export async function startPasskeyLogin(): Promise<void> {
  const verifier = generateCodeVerifier();
  const state = generateState();
  const redirectUri = callbackRedirectUri();
  const challenge = await computeCodeChallenge(verifier);

  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(PKCE_STATE_KEY, state);

  window.location.assign(
    buildAuthorizeUrl({
      redirectUri,
      codeChallenge: challenge,
      state,
    }),
  );
}

function clearPkceState(): void {
  sessionStorage.removeItem(PKCE_VERIFIER_KEY);
  sessionStorage.removeItem(PKCE_STATE_KEY);
}

export async function consumeCallbackParams(search: string): Promise<CallbackExchange> {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const error = params.get('error');
  if (error) {
    clearPkceState();
    throw new Error(params.get('error_description') || error);
  }

  const code = params.get('code');
  const returnedState = params.get('state');
  const expectedState = sessionStorage.getItem(PKCE_STATE_KEY);
  const codeVerifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
  const redirectUri = callbackRedirectUri();

  if (!code || !returnedState || !expectedState || returnedState !== expectedState || !codeVerifier) {
    clearPkceState();
    throw new Error('Passkey login state mismatch. Please try signing in again.');
  }

  clearPkceState();

  const response = await fetch(`${getApiUrl()}/api/auth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    }),
  });

  if (!response.ok) {
    let detail = 'Authentication failed';
    try {
      const body = await response.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // Keep the generic message when the backend body is not JSON.
    }
    throw new Error(detail);
  }

  const result = (await response.json()) as ExchangeResult;
  return { code, codeVerifier, redirectUri, result };
}

export function buildOverseerLogoutUrl(redirectUri: string): string {
  return `${getOverseerIssuer()}/logout?redirect_uri=${encodeURIComponent(redirectUri)}`;
}

export async function revokeTrainerSession(sessionToken: string | null): Promise<void> {
  if (!sessionToken) return;
  try {
    await fetch(`${getApiUrl()}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
  } catch {
    // Local logout still proceeds if the session revoke request fails.
  }
}
