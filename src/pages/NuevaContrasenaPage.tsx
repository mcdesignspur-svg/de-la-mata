import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { OnboardingShell } from './onboarding/OnboardingShell';
import { authErrorMessage, neon } from '../lib/neon';

export function NuevaContrasenaPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('La contraseña tiene que tener al menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      const { error: resetError } = await neon.auth.resetPassword({
        newPassword: password,
        token,
      });
      if (resetError) throw new Error(authErrorMessage(resetError));
      setSaved(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Cuenta"
      title="Crea una contraseña nueva"
      subtitle="Usa al menos 8 caracteres. Después puedes entrar con ella."
      exitTo="/entrar"
    >
      {!token ? (
        <div className="card card-pad">
          <p style={{ margin: 0 }}>Este enlace no es válido o ya venció. Pide uno nuevo.</p>
          <Link to="/recuperar" className="btn btn-primary" style={{ marginTop: 16 }}>Pedir otro enlace</Link>
        </div>
      ) : saved ? (
        <div className="card card-pad">
          <p style={{ margin: 0 }}>La contraseña quedó cambiada. Ya puedes entrar.</p>
          <Link to="/entrar" className="btn btn-primary" style={{ marginTop: 16 }}>Entrar</Link>
        </div>
      ) : (
        <form onSubmit={event => void onSubmit(event)} className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="nueva-password">Contraseña nueva</label>
            <input
              id="nueva-password"
              className="field-input"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={8}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="nueva-confirm">Repite la contraseña</label>
            <input
              id="nueva-confirm"
              className="field-input"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              required
              minLength={8}
            />
          </div>
          {error && <p style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      )}
    </OnboardingShell>
  );
}
