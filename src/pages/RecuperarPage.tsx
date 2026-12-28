import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { OnboardingShell } from './onboarding/OnboardingShell';
import { authErrorMessage, neon } from '../lib/neon';
import { useProfile } from '../auth/ProfileContext';
import { isBuyerReturn, loginHref, nuevaContrasenaHref, safeReturnTo, withReturnTo } from '../lib/returnTo';

const SENT_KEY = 'dlm:recuperar:enviado';
const DRAFT_KEY = 'dlm:recuperar:correo';

function readSentEmail(): string {
  try {
    return window.sessionStorage.getItem(SENT_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

function saveSentEmail(value: string | null) {
  try {
    if (value) window.sessionStorage.setItem(SENT_KEY, value);
    else window.sessionStorage.removeItem(SENT_KEY);
  } catch {
    // sessionStorage may be unavailable
  }
}

function readDraftEmail(): string {
  try {
    return window.sessionStorage.getItem(DRAFT_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

function saveDraftEmail(value: string) {
  try {
    if (value) window.sessionStorage.setItem(DRAFT_KEY, value);
    else window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // sessionStorage may be unavailable
  }
}

export function RecuperarPage() {
  const { profile, userId, loading } = useProfile();
  const [params] = useSearchParams();
  const next = safeReturnTo(params.get('siguiente'));
  const entrarTo = loginHref(next ?? '');
  const location = useLocation();
  const incomingEmail = (location.state as { email?: string } | null)?.email?.trim() ?? '';
  const sentEmail = readSentEmail();
  const [email, setEmail] = useState(() => incomingEmail || sentEmail || readDraftEmail());
  const [error, setError] = useState<string | null>(null);
  // Reload should keep the confirmation, so a second tap does not send another link.
  const [sent, setSent] = useState(() => Boolean(sentEmail) && (!incomingEmail || incomingEmail === sentEmail));
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (incomingEmail && sentEmail && incomingEmail !== sentEmail) saveSentEmail(null);
  }, [incomingEmail, sentEmail]);

  useEffect(() => {
    saveDraftEmail(email.trim());
  }, [email]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const { error: resetError } = await neon.auth.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}${nuevaContrasenaHref(next)}`,
      });
      if (resetError) throw resetError;
      saveSentEmail(email.trim());
      setSent(true);
    } catch (err) {
      const message = authErrorMessage(err);
      setError(err && typeof err === 'object' && 'message' in err && message === err.message
        ? 'No se pudo enviar el enlace. Inténtalo de nuevo.'
        : message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <OnboardingShell eyebrow="Cuenta" title="Cargando tu cuenta…" exitTo={entrarTo}>
        <p style={{ margin: 0, color: 'var(--muted)' }}>Un momento.</p>
      </OnboardingShell>
    );
  }
  if (profile) return <Navigate to="/cuenta" replace />;
  if (userId) {
    const finishTo = isBuyerReturn(next)
      ? withReturnTo('/onboarding/consumidor', next)
      : withReturnTo('/onboarding', next);
    return <Navigate to={finishTo} replace />;
  }

  return (
    <OnboardingShell
      eyebrow="Cuenta"
      title="Recupera tu contraseña"
      subtitle="Escribe el correo de tu cuenta. Si existe, te enviamos un enlace para crear una contraseña nueva."
      exitTo={entrarTo}
    >
      {sent ? (
        <div className="card card-pad">
          <p role="status" style={{ margin: 0, overflowWrap: 'anywhere' }}>
            Si {email.trim()} tiene una cuenta, el enlace ya va en camino. Revisa también la carpeta de spam.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            <Link to={entrarTo} state={{ email: email.trim() }} className="btn btn-primary">Volver a entrar</Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                saveSentEmail(null);
                saveDraftEmail('');
                setEmail('');
                setSent(false);
              }}
            >
              Usar otro correo
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={event => void onSubmit(event)} className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="recuperar-email">Correo</label>
            <input
              id="recuperar-email"
              disabled={busy}
              className="field-input"
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </div>
          {error && <p role="alert" style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Enviando…' : 'Enviar enlace'}
          </button>
          <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
            ¿Ya la recordaste? <Link to={entrarTo} state={{ email: email.trim() }} className="text-link">Entrar</Link>
          </p>
        </form>
      )}
    </OnboardingShell>
  );
}
