import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useProfile } from '../auth/ProfileContext';
import { authErrorMessage } from '../lib/neon';
import { isBuyerReturn, loginExitTo, recuperarHref, safeReturnTo, withReturnTo } from '../lib/returnTo';
import { OnboardingShell } from './onboarding/OnboardingShell';
import { PasswordField } from '../components/PasswordField';

export function LoginPage() {
  const { signIn, userId, loading, profile } = useProfile();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeReturnTo(params.get('siguiente'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !userId || !profile) return;
    navigate(next ?? (profile.isAdmin ? '/admin' : '/cuenta'), { replace: true });
  }, [loading, userId, profile?.isAdmin, next, navigate]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const signedIn = await signIn(email.trim(), password);
      navigate(next ?? (signedIn?.isAdmin ? '/admin' : '/cuenta'), { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const buyerReturn = isBuyerReturn(next);
  const createTo = buyerReturn
    ? withReturnTo('/onboarding/consumidor', next)
    : withReturnTo('/onboarding', next);

  return (
    <OnboardingShell
      eyebrow="Cuenta"
      title="Entra a De La Mata"
      subtitle="Usa el correo y la contraseña de tu cuenta."
      exitTo={loginExitTo(next)}
    >
      <form onSubmit={onSubmit} className="onboarding-field-grid">
        <div className="field">
          <label className="field-label" htmlFor="login-email">Correo</label>
          <input
            id="login-email"
            className="field-input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="login-password">Contraseña</label>
          <PasswordField
            id="login-password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            required
            minLength={8}
          />
        </div>
        {error && <p style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
          <Link to={recuperarHref(next)} className="text-link">Olvidé mi contraseña</Link>
        </p>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
          ¿No tienes cuenta? <Link to={createTo} className="text-link">Crear una</Link>
        </p>
      </form>
    </OnboardingShell>
  );
}
