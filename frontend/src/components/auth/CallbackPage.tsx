import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { consumeCallbackParams } from '../../lib/overseerId';
import { useAuthStore } from '../../stores/authStore';

export function CallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const setAuth = useAuthStore((s) => s.setAuth);

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const { result } = await consumeCallbackParams(window.location.search);

        setAuth({
          userId: result.user_id,
          sessionToken: result.session_token,
          userEmail: result.email ?? null,
          walletAddress: null,
          tektribeId: result.tektribe_id ?? null,
          passkeyPubkey: result.passkey_pubkey ?? null,
          displayName: result.display_name ?? null,
          isNewUser: result.is_new_user,
          lockdownActive: result.lockdown_state?.is_active ?? true,
        });

        navigate('/', { replace: true });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Login callback failed';
        setError(message);
      }
    };
    handleCallback();
  }, [navigate, setAuth]);

  if (error) {
    return (
      <div className="callback-error">
        <p>Login failed: {error}</p>
        <button onClick={() => navigate('/login')}>Back to Login</button>
      </div>
    );
  }

  return (
    <div className="callback-loading">
      <p>Completing login...</p>
    </div>
  );
}
