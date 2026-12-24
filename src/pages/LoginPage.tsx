import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useProfile } from '../auth/ProfileContext';
import { authErrorMessage } from '../lib/neon';
import { OnboardingShell } from './onboarding/OnboardingShell';

export function LoginPage() {
  const { signIn } = useProfile();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const signedIn = await signIn(email.trim(), password);
      navigate(signedIn?.isAdmin ? '/admin' : '/cuenta', { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Cuenta"
      title="Entra a De La Mata"
      subtitle="Usa el correo y la contraseña de tu cuenta."
      exitTo="/"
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
          <input
            id="login-password"
            className="field-input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            minLength={8}
          />
        </div>
        {error && <p style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
          <Link to="/recuperar">Olvidé mi contraseña</Link>
        </p>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
          ¿No tienes cuenta? <Link to="/onboarding">Crear una</Link>
        </p>
      </form>
    </OnboardingShell>
  );
}
