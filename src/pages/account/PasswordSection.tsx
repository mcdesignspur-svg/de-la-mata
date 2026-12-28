import { useRef, useState, type FormEvent } from 'react';
import { useProfile } from '../../auth/ProfileContext';
import { authErrorMessage } from '../../lib/neon';
import { PasswordField } from '../../components/PasswordField';

export function PasswordSection() {
  const { changePassword, ensureSession, email } = useProfile();
  const [round, setRound] = useState(0);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyRef.current) return;
    setError(null);
    setSaved(false);
    if (newPassword.length < 8) {
      setError('La contraseña nueva tiene que tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirm) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('La contraseña nueva tiene que ser distinta de la actual.');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      if (!(await ensureSession())) {
        setError('Tu sesión terminó. Entra otra vez para cambiar la contraseña.');
        return;
      }
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirm('');
      setRound(current => current + 1);
      setSaved(true);
    } catch (err) {
      setError(authErrorMessage(err) || 'No se pudo cambiar la contraseña.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <section className="container" style={{ marginBottom: 32 }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Contraseña</h2>
      <form key={round} onSubmit={event => void onSubmit(event)} className="card card-pad" style={{ display: 'grid', gap: 12, padding: 16 }}>
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <div className="field">
          <label className="field-label" htmlFor="password-current">Contraseña actual</label>
          <PasswordField
            disabled={busy}
            id="password-current"
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
            required
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="password-new">Contraseña nueva</label>
          <PasswordField
            disabled={busy}
            id="password-new"
            autoComplete="new-password"
            value={newPassword}
            onChange={setNewPassword}
            required
            minLength={8}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="password-confirm">Repite la contraseña nueva</label>
          <PasswordField
            disabled={busy}
            id="password-confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={setConfirm}
            required
            minLength={8}
          />
        </div>
        {error && <p role="alert" style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
        {saved && <p role="status" style={{ color: 'var(--savia)', margin: 0 }}>Cambiaste la contraseña. Las otras sesiones se cerraron.</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </form>
    </section>
  );
}
