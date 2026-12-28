import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../auth/ProfileContext';
import { useCart } from '../../cart/CartContext';
import { signOutMessage } from '../../lib/neon';

export function SessionSection() {
  const { email, clear } = useProfile();
  const { clear: clearCart } = useCart();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    setBusy(true);
    setError(null);
    try {
      await clear();
      clearCart();
      navigate('/', { replace: true });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(signOutMessage(err));
      setBusy(false);
    }
  };

  return (
    <section className="container" style={{ marginBottom: 80 }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Sesión</h2>
      <div className="card card-pad" style={{ padding: 16 }}>
        <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--muted)', overflowWrap: 'anywhere' }}>
          {email ? `Estás en ${email}.` : 'La sesión está abierta en este teléfono.'}
        </p>
        {error && <p role="alert" style={{ color: 'var(--tierra)', margin: '0 0 12px' }}>{error}</p>}
        <button type="button" className="btn btn-ghost" onClick={() => void leave()} disabled={busy}>
          {busy ? 'Saliendo…' : 'Salir'}
        </button>
      </div>
    </section>
  );
}
