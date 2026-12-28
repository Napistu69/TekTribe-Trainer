import { useState } from 'react';
import { startPasskeyLogin } from '../../lib/overseerId';

export function LoginScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);

    try {
      await startPasskeyLogin();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed. Please try again.';
      setError(message);
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logo">
          <img
            src="/assets/Overseer & Lore/overseer.png"
            alt="Overseer"
            className="overseer-logo"
          />
          <h1 aria-label="TekTribe Trainer">
            <span className="brand-tek">Tek</span><span className="brand-tribe">Tribe</span>
            <span className="brand-rest">Trainer</span>
          </h1>
          <p className="tagline">Join the Tribe, Raise a Companion.</p>
        </div>

        {error && <div className="error-message">{error}</div>}

        <button
          className="btn-primary"
          onClick={handleLogin}
          disabled={loading}
        >
          {loading ? 'Connecting...' : 'Sign in with TekTribe Passkey'}
        </button>

        <p className="login-hint">
          Sovereign sign-in at id.overseer.ae. Zero seed phrases, self-custody by passkey.
        </p>
      </div>
    </div>
  );
}
