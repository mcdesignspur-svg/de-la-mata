import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { OnboardingShell } from './onboarding/OnboardingShell';
import { authErrorMessage, neon } from '../lib/neon';
import { loginHref, safeReturnTo } from '../lib/returnTo';

export function RecuperarPage() {
  const [params] = useSearchParams();
  const next = safeReturnTo(params.get('siguiente'));
  const entrarTo = loginHref(next ?? '');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: resetError } = await neon.auth.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/nueva-contrasena`,
      });
      if (resetError) throw new Error(authErrorMessage(resetError));
      setSent(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Cuenta"
      title="Recupera tu contraseña"
      subtitle="Escribe el correo de tu cuenta. Si existe, te enviamos un enlace para crear una contraseña nueva."
      exitTo={entrarTo}
    >
      {sent ? (
        <div className="card card-pad">
          <p style={{ margin: 0 }}>Si ese correo tiene una cuenta, el enlace ya va en camino. Revisa también la carpeta de spam.</p>
          <Link to={entrarTo} className="btn btn-primary" style={{ marginTop: 16 }}>Volver a entrar</Link>
        </div>
      ) : (
        <form onSubmit={event => void onSubmit(event)} className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="recuperar-email">Correo</label>
            <input
              id="recuperar-email"
              className="field-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </div>
          {error && <p style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Enviando…' : 'Enviar enlace'}
          </button>
          <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
            ¿Ya la recordaste? <Link to={entrarTo} className="text-link">Entrar</Link>
          </p>
        </form>
      )}
    </OnboardingShell>
  );
}
