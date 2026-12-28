import { Link } from 'react-router-dom';
import { loginHref } from '../../lib/returnTo';

export function SignupError({ error, email, returnTo }: { error: string | null; email: string; returnTo: string }) {
  if (!error) return null;
  const exists = error === 'Ya existe una cuenta con ese correo.';
  return (
    <div role="alert" style={{ color: 'var(--tierra)' }}>
      <p style={{ margin: 0 }}>{error}</p>
      {exists && (
        <Link to={loginHref(returnTo)} state={{ email: email.trim() }} className="text-link">
          Entrar con ese correo
        </Link>
      )}
    </div>
  );
}
