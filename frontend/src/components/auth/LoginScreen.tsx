import { useState } from 'react';
import { loginWithPassport } from '../../lib/passport';

export function LoginScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);

    try {
      // Redirect to Passport login page
      await loginWithPassport();
      // No need to handle return - page will redirect
    } catch (err: any) {
      setError(err.message || 'Login failed. Please try again.');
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
          {loading ? 'Connecting...' : 'Sign In'}
        </button>

        <p className="login-hint">
          Sign in with email. No wallet setup required.
        </p>
      </div>
    </div>
  );
}
