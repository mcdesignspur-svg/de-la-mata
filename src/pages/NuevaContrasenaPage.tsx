import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { OnboardingShell } from './onboarding/OnboardingShell';
import { authErrorMessage, neon } from '../lib/neon';
import { PasswordField } from '../components/PasswordField';
import { useProfile } from '../auth/ProfileContext';
import { isBuyerReturn, loginHref, recuperarHref, safeReturnTo, withReturnTo } from '../lib/returnTo';

export function NuevaContrasenaPage() {
  const { profile, userId, loading } = useProfile();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const next = safeReturnTo(params.get('siguiente'));
  const entrarTo = loginHref(next ?? '');
  const recuperarTo = recuperarHref(next);
  const finishTo = isBuyerReturn(next)
    ? withReturnTo('/onboarding/consumidor', next)
    : withReturnTo('/onboarding', next);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [rejectedToken, setRejectedToken] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const invalidLink = !token || rejectedToken === token;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyRef.current) return;
    setError(null);
    if (password.length < 8) {
      setError('La contraseña tiene que tener al menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const { error: resetError } = await neon.auth.resetPassword({
        newPassword: password,
        token,
      });
      if (resetError) throw resetError;
      setSaved(true);
    } catch (err) {
      const message = authErrorMessage(err);
      if (/invalid token|invalid or expired|token expired|user not found/i.test(message)) {
        setRejectedToken(token);
        return;
      }
      setError(err && typeof err === 'object' && 'message' in err && message === err.message
        ? 'No se pudo guardar la contraseña. Inténtalo de nuevo.'
        : message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (!token && loading) {
    return (
      <OnboardingShell eyebrow="Cuenta" title="Cargando tu cuenta…" exitTo={entrarTo}>
        <p style={{ margin: 0, color: 'var(--muted)' }}>Un momento.</p>
      </OnboardingShell>
    );
  }
  if (!token && profile) return <Navigate to="/cuenta" replace />;
  if (!token && userId) return <Navigate to={finishTo} replace />;

  return (
    <OnboardingShell
      eyebrow="Cuenta"
      title={invalidLink ? 'Este enlace ya no sirve' : 'Crea una contraseña nueva'}
      subtitle={invalidLink
        ? 'Pide un enlace nuevo para crear otra contraseña.'
        : 'Usa al menos 8 caracteres. Después puedes entrar con ella.'}
      exitTo={profile ? '/cuenta' : entrarTo}
    >
      {invalidLink ? (
        <div className="card card-pad">
          <p role="alert" style={{ margin: 0 }}>Este enlace no es válido o ya venció. Pide uno nuevo.</p>
          <Link to={recuperarTo} className="btn btn-primary" style={{ marginTop: 16 }}>Pedir otro enlace</Link>
        </div>
      ) : saved ? (
        <div className="card card-pad">
          <p role="status" style={{ margin: 0 }}>La contraseña quedó cambiada. Ya puedes entrar.</p>
          <Link to={entrarTo} className="btn btn-primary" style={{ marginTop: 16 }}>Entrar</Link>
        </div>
      ) : (
        <form onSubmit={event => void onSubmit(event)} className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="nueva-password">Contraseña nueva</label>
            <PasswordField
              disabled={busy}
              id="nueva-password"
              autoComplete="new-password"
              value={password}
              onChange={setPassword}
              required
              minLength={8}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="nueva-confirm">Repite la contraseña</label>
            <PasswordField
              disabled={busy}
              id="nueva-confirm"
              autoComplete="new-password"
              value={confirm}
              onChange={setConfirm}
              required
              minLength={8}
            />
          </div>
          {error && <p role="alert" style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      )}
    </OnboardingShell>
  );
}
