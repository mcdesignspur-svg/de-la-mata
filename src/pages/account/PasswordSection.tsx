import { useState, type FormEvent } from 'react';
import { useProfile } from '../../auth/ProfileContext';

export function PasswordSection() {
  const { changePassword } = useProfile();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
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
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirm('');
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="container" style={{ marginBottom: 80 }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Contraseña</h2>
      <form onSubmit={event => void onSubmit(event)} className="card card-pad" style={{ display: 'grid', gap: 12, padding: 16 }}>
        <div className="field">
          <label className="field-label" htmlFor="password-current">Contraseña actual</label>
          <input
            id="password-current"
            className="field-input"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={e => setCurrentPassword(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="password-new">Contraseña nueva</label>
          <input
            id="password-new"
            className="field-input"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={e => setNewPassword(e.target.value)}
            required
            minLength={8}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="password-confirm">Repite la contraseña nueva</label>
          <input
            id="password-confirm"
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
        {saved && <p style={{ color: 'var(--savia)', margin: 0 }}>Cambiaste la contraseña.</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </form>
    </section>
  );
}
