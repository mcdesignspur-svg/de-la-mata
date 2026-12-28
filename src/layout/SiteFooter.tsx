import { Link } from 'react-router-dom';
import { LeafMark } from '../components/primitives';
import { useProfile } from '../auth/ProfileContext';

export function SiteFooter() {
  const { profile, userId, loading, sessionError } = useProfile();
  const accountTo = profile?.isAdmin ? '/admin' : '/cuenta';
  const accountLabel = profile
    ? (profile.type === 'consumidor' ? 'Mi cuenta' : 'Mi panel')
    : userId ? 'Completar cuenta' : 'Crear cuenta';
  const accountHref = profile ? accountTo : userId ? '/onboarding' : '/onboarding/consumidor';
  const sessionKnown = !loading && !(sessionError && !profile);

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <div className="brand">
            <LeafMark size={28} color="#F7F1E3"/>
            <span className="serif brand-word" style={{ color: '#F7F1E3' }}>De La Mata</span>
          </div>
          <p className="site-footer-mission">
            Mercado agrícola directo de Puerto Rico. Del surco a la mesa,
            sin intermediarios.
          </p>
        </div>

        <div className="site-footer-cols">
          <div>
            <div className="eyebrow" style={{ color: '#E8A33D', marginBottom: 12 }}>Comprar</div>
            <ul className="site-footer-links">
              <li><Link to="/mercado">Mercado</Link></li>
              <li><Link to="/cajita">Cajita Local</Link></li>
              <li><Link to="/mapa">Puntos de recogido</Link></li>
              <li>
                {loading || (sessionError && !profile) ? (
                  <span>Cuenta</span>
                ) : (
                  <Link to={accountHref}>{accountLabel}</Link>
                )}
              </li>
              {sessionKnown && !profile && !userId && <li><Link to="/entrar">Entrar</Link></li>}
            </ul>
          </div>
          <div>
            <div className="eyebrow" style={{ color: '#E8A33D', marginBottom: 12 }}>Vender</div>
            <ul className="site-footer-links">
              <li><Link to="/agricultores">Para agricultores</Link></li>
              {profile ? (
                profile.type !== 'consumidor' && profile.status === 'active' && (
                  <li><Link to="/cuenta#publicar">Publicar cosecha</Link></li>
                )
              ) : sessionKnown && (
                <>
                  <li><Link to="/onboarding/bonafide">Registro Bonafide</Link></li>
                  <li><Link to="/onboarding/patio">Registro de Patio</Link></li>
                </>
              )}
            </ul>
          </div>
          <div>
            <div className="eyebrow" style={{ color: '#E8A33D', marginBottom: 12 }}>Proyecto</div>
            <ul className="site-footer-links">
              <li><Link to="/">Inicio</Link></li>
              <li><Link to="/deck">Deck</Link></li>
              <li><a href="mailto:hola@delamata.pr">hola@delamata.pr</a></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="site-footer-bottom">
        <span className="mono">© {new Date().getFullYear()} De La Mata · Puerto Rico</span>
        <span className="mono" style={{ opacity: 0.6 }}>MVP · reserva sin cobro</span>
      </div>
    </footer>
  );
}
