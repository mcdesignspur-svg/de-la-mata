import { labelCajitaSize, readCajitaSize } from '../../lib/cajita';
import { PickupOptions } from '../../components/PickupOptions';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { OnboardingShell, scrollOnboardingTop } from './OnboardingShell';
import { ConfirmationCard } from './BonafideOnboarding';
import { Icons } from '../../components/primitives';
import { useCatalog } from '../../catalog/CatalogContext';
import { useProfile } from '../../auth/ProfileContext';
import { authErrorMessage } from '../../lib/neon';
import { safeReturnTo } from '../../lib/returnTo';
import { formatPhone, isValidPhone, PHONE_HINT } from '../../lib/phone';
import { formatPickupWhen, formatSchedule, readPickupChoice, savePickupChoice } from '../../lib/pickup';
import { AccountFields, isValidAccount } from './AccountFields';
import { SignupError } from './SignupError';
import { readSignupStep, resumeSignupStep, useSignupDraft, useSignupHistory } from '../../lib/signupDraft';

const TOTAL_STEPS = 4;

type Draft = {
  name: string;
  email: string;
  password: string;
  phone: string;
  town: string;
  householdSize: string;
  pickupId: string;
  cajitaInterested: boolean;
};

const empty: Draft = {
  name: '', email: '', password: '', phone: '', town: '',
  householdSize: '2',
  pickupId: '',
  cajitaInterested: true,
};

export function ConsumidorOnboarding() {
  const { pickupPoints, loading: catalogLoading, error: catalogError, reload: reloadCatalog } = useCatalog();
  const [draft, setDraft, passwordNeeded] = useSignupDraft<Draft>('consumidor', empty);
  const { signUp, saveProfile, userId, email } = useProfile();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const update = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const household = Number(draft.householdSize);
  const householdValid = Number.isInteger(household) && household >= 1 && household <= 20;
  const canStay = (n: number) => {
    if (n <= 1) return true;
    const identity = Boolean(userId) || isValidAccount(draft.email, draft.password);
    if (!draft.name.trim() || !identity || !isValidPhone(draft.phone)) return false;
    if (n <= 2) return true;
    if (!draft.town.trim() || !householdValid) return false;
    if (n <= 3) return true;
    return Boolean(draft.pickupId);
  };
  const { step, params, goTo, goBack } = useSignupHistory('consumidor', TOTAL_STEPS, canStay);
  const returnTo = safeReturnTo(params.get('siguiente'));
  useEffect(() => { scrollOnboardingTop(); }, [step]);

  const returnQuery = new URLSearchParams(returnTo ? returnTo.split('#')[0]?.split('?')[1] ?? '' : '');
  const returnPickup = returnQuery.get('punto') ?? '';
  const returnSize = returnTo?.startsWith('/cajita') ? readCajitaSize(returnQuery.get('tamano')) : null;
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || pickupPoints.length === 0) return;
    prefilled.current = true;
    const chosen = [returnPickup, readPickupChoice()].find(id => id && pickupPoints.some(point => point.id === id));
    setDraft(d => {
      if (d.pickupId && pickupPoints.some(point => point.id === d.pickupId)) return d;
      const pickupId = chosen ?? '';
      return pickupId === d.pickupId ? d : { ...d, pickupId };
    });
  }, [pickupPoints, returnPickup]);

  const stepValid = (() => {
    if (step === 1) {
      const identity = Boolean(userId) || isValidAccount(draft.email, draft.password);
      return Boolean(draft.name.trim()) && identity && isValidPhone(draft.phone);
    }
    if (step === 2) return draft.town.trim() && householdValid;
    if (step === 3) return Boolean(draft.pickupId);
    return true;
  })();

  const stepReadyFor = (n: number) => {
    if (n === 2) return Boolean(draft.town.trim()) && householdValid;
    if (n === 3) return Boolean(draft.pickupId);
    return true;
  };
  const next = () => {
    if (!stepValid || step >= TOTAL_STEPS) return;
    const resume = step === 1 ? resumeSignupStep(readSignupStep('consumidor', TOTAL_STEPS), stepReadyFor) : step + 1;
    goTo(resume);
  };
  const back = () => {
    setError(null);
    goBack();
  };

  const finish = async () => {
    if (savingRef.current) return;
    setError(null);
    if (!draft.pickupId) {
      setError('Escoge un punto de recogido.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      if (!userId) await signUp(draft.email.trim(), draft.password, draft.name.trim());
      await saveProfile({
        type: 'consumidor',
        name: draft.name.trim(),
        email: draft.email.trim(),
        phone: draft.phone.trim(),
        town: draft.town.trim(),
        householdSize: Number(draft.householdSize),
        pickupId: draft.pickupId,
        cajitaInterested: draft.cajitaInterested,
      });
      savePickupChoice(draft.pickupId);
      let destination = returnTo ?? (draft.cajitaInterested ? '/cajita' : '/mercado');
      if (returnPickup) {
        const url = new URL(destination, window.location.origin);
        url.searchParams.set('punto', draft.pickupId);
        destination = `${url.pathname}${url.search}${url.hash}`;
      }
      navigate(destination, { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
      scrollOnboardingTop();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const selectedPickup = pickupPoints.find(p => p.id === draft.pickupId);
  const pickupName = selectedPickup?.name ?? '—';
  const pickupSchedule = selectedPickup ? formatSchedule(selectedPickup.schedule) : '';
  const destinationPath = (returnTo ?? (draft.cajitaInterested ? '/cajita' : '/mercado')).split(/[?#]/)[0] ?? '';
  const destinationName = destinationPath === '/checkout' ? 'tu reserva'
    : destinationPath === '/cajita' ? 'tu primera Cajita Local'
    : destinationPath === '/mercado' ? 'el mercado'
    : destinationPath === '/cuenta' ? 'tu cuenta'
    : destinationPath === '/mapa' ? 'los puntos de recogido'
    : destinationPath === '/agricultores' ? 'la página de agricultores'
    : destinationPath.startsWith('/finca/') ? 'la finca que estabas viendo'
    : 'donde estabas';
  const pickupStep = pickupSchedule
    ? `Recoges ${pickupSchedule.toLowerCase()} en ${pickupName}`
    : 'Recoges en tu punto comunitario el día y el horario de ese punto';
  const nextSteps = destinationPath === '/checkout'
    ? ['Al crear la cuenta volvemos a tu carrito para que confirmes la reserva', 'El cobro todavía no se hace en la app.', pickupStep]
    : destinationPath === '/cajita'
      ? [returnSize
        ? `Al crear la cuenta volvemos a tu cajita ${labelCajitaSize(returnSize)} para que la confirmes`
        : 'Al crear la cuenta te llevamos a escoger el tamaño de tu primera cajita', 'Reservas la cajita ahora. El cobro todavía no se hace en la app.', pickupStep]
      : destinationPath === '/mercado'
        ? ['Al crear la cuenta te llevamos al mercado para escoger producto', 'Añades productos al carrito y reservas el recogido', pickupStep]
        : [`Al crear la cuenta volvemos a ${destinationName}`, 'Añades productos al carrito y reservas el recogido', pickupStep];

  return (
    <OnboardingShell
      step={step}
      onEnter={step < TOTAL_STEPS ? next : undefined}
      totalSteps={TOTAL_STEPS}
      eyebrow="Consumidor"
      exitTo={returnTo ?? '/onboarding'}
      title={
        step === 1 ? '¿Cómo te llamamos?'
        : step === 2 ? 'Tu hogar.'
        : step === 3 ? 'Cajita y recogido.'
        : 'Revisa tus datos.'
      }
      subtitle={
        step === 1
          ? (userId
            ? 'Ya entraste. Completa el nombre y el teléfono de esta cuenta. La finca ve el teléfono en el pedido para el recogido.'
            : 'Nombre, correo, contraseña y teléfono. La finca ve el teléfono en el pedido para el recogido. Todavía no se envía un correo.')
        : step === 2 ? 'Esto nos ayuda a recomendar el tamaño de la cajita.'
        : step === 3 ? 'Escoge tu punto de recogido y decide si reservas la Cajita Local desde el principio.'
        : <>{userId ? 'El perfil se guarda al confirmar.' : 'La cuenta se crea al confirmar.'} Después te llevamos {destinationName.startsWith('el ') ? <>al <strong>{destinationName.slice(3)}</strong></> : <>a <strong>{destinationName}</strong></>}.</>
      }
      footer={
        step < TOTAL_STEPS ? (
          <>
            {step > 1 && (
              <button type="button" className="btn btn-ghost" onClick={back}>Atrás</button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={next}
              disabled={!stepValid}
              style={{ flex: 1 }}
            >
              Continuar {Icons.arrow(16, '#F7F1E3')}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" onClick={back} disabled={saving}>Atrás</button>
            <button type="button" className="btn btn-primary" onClick={() => void finish()} disabled={saving} style={{ flex: 1 }}>
              {saving ? 'Guardando…' : userId ? 'Guardar perfil' : 'Crear cuenta'}
            </button>
          </>
        )
      }
    >
      {step === 1 && (
        <div className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="c-name">Tu nombre</label>
            <input id="c-name" maxLength={80} className="field-input" type="text" autoComplete="name"
              value={draft.name} onChange={e => update({ name: e.target.value })}
              placeholder="Marisol Rivera"/>
          </div>
          {!userId && (
            <AccountFields
              prefix="c"
              email={draft.email}
              password={draft.password}
              emailPlaceholder="tu@correo.pr"
              onEmail={value => update({ email: value })}
              onPassword={password => update({ password })}
            />
          )}
          {!userId && passwordNeeded && !draft.password && (
            <p role="status" style={{ margin: 0, fontSize: 13, color: 'var(--ink-soft)' }}>
              Vuelve a escribir la contraseña. No la guardamos al recargar.
            </p>
          )}

          <div className="field">
            <label className="field-label" htmlFor="c-phone">Teléfono</label>
            <input id="c-phone" className="field-input" type="tel" autoComplete="tel" inputMode="tel"
              value={draft.phone} onChange={e => update({ phone: e.target.value })}
              placeholder="787-555-0100"/>
            {draft.phone.trim() && !isValidPhone(draft.phone) && (
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--tierra)' }}>{PHONE_HINT}</p>
            )}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="c-town">Pueblo</label>
            <input id="c-town" maxLength={80} className="field-input" type="text"
              value={draft.town} onChange={e => update({ town: e.target.value })}
              placeholder="Arecibo"/>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="c-household">Personas en tu hogar</label>
            <input id="c-household" className="field-input" type="number" inputMode="numeric"
              min="1" max="20" step="1"
              value={draft.householdSize} onChange={e => update({ householdSize: e.target.value })}
              placeholder="2"/>
            {householdValid ? (
              <p className="mono" style={{ fontSize: 11, color: 'var(--muted)', margin: '4px 0 0' }}>
                {returnSize ? `Escogiste la cajita ${labelCajitaSize(returnSize)}`
                  : household <= 2 ? 'Sugerimos cajita Pareja · 6 lb'
                  : household <= 4 ? 'Sugerimos cajita Familia · 12 lb'
                  : 'Sugerimos cajita Comunidad · 20 lb'}
              </p>
            ) : (
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--tierra)' }}>
                Escribe un número entero de 1 a 20.
              </p>
            )}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="onboarding-field-grid">
          {pickupPoints.length === 0 ? (
            <div className="field">
              <div className="field-label">Punto de recogido</div>
              {catalogLoading ? (
                <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--muted)' }}>Cargando los puntos de recogido…</p>
              ) : (
                <>
                  <p style={{ margin: '4px 0 4px', fontSize: 14, fontWeight: 600 }}>
                    {catalogError ? 'No pudimos cargar los puntos de recogido.' : 'No hay puntos de recogido disponibles ahora.'}
                  </p>
                  {catalogError && (
                    <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--tierra)' }}>
                      {catalogError.startsWith('No hay conexión') ? catalogError : 'Inténtalo de nuevo en un momento.'}
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ alignSelf: 'flex-start', minHeight: 44, marginTop: catalogError ? 0 : 8 }}
                    onClick={() => void reloadCatalog()}
                  >
                    Intentar de nuevo
                  </button>
                </>
              )}
            </div>
          ) : (
          <div className="field">
            <label className="field-label" htmlFor="c-pickup">Punto de recogido</label>
            <select id="c-pickup" className="field-select"
              value={draft.pickupId} onChange={e => update({ pickupId: e.target.value })}>
              <option value="" disabled>Escoge un punto</option>
              <PickupOptions points={pickupPoints} />
            </select>
            {!draft.pickupId && (
              <p style={{ fontSize: 13, color: 'var(--muted)', margin: '8px 0 0' }}>
                Escoge dónde vas a recoger.
              </p>
            )}
            {pickupPoints.find(p => p.id === draft.pickupId) && (
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>
                {pickupPoints.find(p => p.id === draft.pickupId)?.town}
                {' · '}
                {pickupPoints.find(p => p.id === draft.pickupId)?.street}
                {' · '}
                {formatSchedule(pickupPoints.find(p => p.id === draft.pickupId)?.schedule ?? '')}
                {' · próximo recogido '}
                {formatPickupWhen(pickupPoints.find(p => p.id === draft.pickupId)?.schedule ?? '')}
              </div>
            )}
          </div>
          )}

          <div className="field">
            <div className="field-label" id="c-cajita-label">¿Quieres reservar la Cajita Local?</div>
            <div role="group" aria-labelledby="c-cajita-label" style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                aria-pressed={draft.cajitaInterested}
                onClick={() => update({ cajitaInterested: true })}
                className={`chip ${draft.cajitaInterested ? 'active' : ''}`}
                style={{ cursor: 'pointer' }}
              >
                Sí · empezar con cajita
              </button>
              <button
                type="button"
                aria-pressed={!draft.cajitaInterested}
                onClick={() => update({ cajitaInterested: false })}
                className={`chip ${!draft.cajitaInterested ? 'active' : ''}`}
                style={{ cursor: 'pointer' }}
              >
                Por ahora compras puntuales
              </button>
            </div>
            <p className="mono" style={{ fontSize: 11, color: 'var(--muted)', margin: '8px 0 0' }}>
              Puedes cambiar esto en cualquier momento.
            </p>
          </div>
        </div>
      )}

      <SignupError error={error} email={draft.email} returnTo={returnTo ?? '/cuenta'} />
      {step === 4 && (
        <ConfirmationCard
          tier="Consumidor"
          summary={[
            ['Nombre', draft.name],
            ['Correo', userId ? email : draft.email],
            ['Teléfono', formatPhone(draft.phone)],
            ['Pueblo', draft.town],
            ['Hogar', `${draft.householdSize} persona${Number(draft.householdSize) === 1 ? '' : 's'}`],
            ['Recogido', selectedPickup ? `${pickupName} · ${formatPickupWhen(selectedPickup.schedule)}` : pickupName],
            ['Cajita Local', draft.cajitaInterested ? 'Sí, reserva semanal sin cobro' : 'No por ahora'],
          ]}
          nextSteps={nextSteps}
        />
      )}
    </OnboardingShell>
  );
}
