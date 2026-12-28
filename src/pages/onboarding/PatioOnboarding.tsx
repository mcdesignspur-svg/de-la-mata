import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { OnboardingShell, scrollOnboardingTop } from './OnboardingShell';
import { ConfirmationCard } from './BonafideOnboarding';
import { Icons } from '../../components/primitives';
import { useProfile } from '../../auth/ProfileContext';
import { authErrorMessage } from '../../lib/neon';
import { formatPhone, isValidPhone, PHONE_HINT } from '../../lib/phone';
import { formatBonafideId, isValidBonafideId } from '../../data/farms';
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
  produces: string;
  monthlyEstimate: string;
  vouchedByName: string;
  vouchedByBonafide: string;
};

const empty: Draft = {
  name: '', email: '', password: '', phone: '', town: '',
  produces: '', monthlyEstimate: '',
  vouchedByName: '', vouchedByBonafide: '',
};

const monthlyOptions = [
  '$0–$50',
  '$50–$200',
  '$200–$500',
  'No estoy seguro/a',
];

export function PatioOnboarding() {
  const [draft, setDraft, passwordNeeded] = useSignupDraft<Draft>('patio', empty);
  const { signUp, saveProfile, userId, email } = useProfile();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const update = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const canStay = (n: number) => {
    if (n <= 1) return true;
    const identity = Boolean(userId) || isValidAccount(draft.email, draft.password);
    if (!draft.name.trim() || !identity || !isValidPhone(draft.phone)) return false;
    if (n <= 2) return true;
    if (!draft.town.trim() || !draft.produces.trim() || !draft.monthlyEstimate) return false;
    if (n <= 3) return true;
    return Boolean(draft.vouchedByName.trim()) && isValidBonafideId(draft.vouchedByBonafide);
  };
  const { step, goTo, goBack } = useSignupHistory('patio', TOTAL_STEPS, canStay);
  useEffect(() => { scrollOnboardingTop(); }, [step]);

  const stepValid = (() => {
    if (step === 1) {
      const identity = Boolean(userId) || isValidAccount(draft.email, draft.password);
      return Boolean(draft.name.trim()) && identity && isValidPhone(draft.phone);
    }
    if (step === 2) return draft.town.trim() && draft.produces.trim() && draft.monthlyEstimate;
    if (step === 3) return draft.vouchedByName.trim() && isValidBonafideId(draft.vouchedByBonafide);
    return true;
  })();

  const stepReadyFor = (n: number) => {
    if (n === 2) return Boolean(draft.town.trim() && draft.produces.trim() && draft.monthlyEstimate);
    if (n === 3) return Boolean(draft.vouchedByName.trim()) && isValidBonafideId(draft.vouchedByBonafide);
    return true;
  };
  const next = () => {
    if (!stepValid || step >= TOTAL_STEPS) return;
    const resume = step === 1 ? resumeSignupStep(readSignupStep('patio', TOTAL_STEPS), stepReadyFor) : step + 1;
    goTo(resume);
  };
  const back = () => {
    setError(null);
    goBack();
  };

  const finish = async () => {
    if (savingRef.current) return;
    setError(null);
    savingRef.current = true;
    setSaving(true);
    try {
      if (!userId) await signUp(draft.email.trim(), draft.password, draft.name.trim());
      await saveProfile({
        type: 'patio',
        name: draft.name.trim(),
        email: draft.email.trim(),
        phone: draft.phone.trim(),
        town: draft.town.trim(),
        produces: draft.produces.trim(),
        monthlyEstimate: draft.monthlyEstimate,
        vouchedByName: draft.vouchedByName.trim(),
        vouchedByBonafide: formatBonafideId(draft.vouchedByBonafide),
      });
      navigate('/cuenta', { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
      scrollOnboardingTop();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <OnboardingShell
      step={step}
      onEnter={step < TOTAL_STEPS ? next : undefined}
      totalSteps={TOTAL_STEPS}
      eyebrow="Cosecha de Patio · Nivel 2"
      exitTo="/onboarding"
      title={
        step === 1 ? 'Empecemos por ti.'
        : step === 2 ? 'Cuéntanos del solar.'
        : step === 3 ? '¿Quién te recomienda?'
        : 'Revisa tus datos.'
      }
      subtitle={
        step === 1
          ? (userId
            ? 'Ya entraste. Completa el nombre y el teléfono de esta cuenta.'
            : 'Necesitamos cómo contactarte. Nombre, correo, contraseña y teléfono.')
        : step === 2 ? 'Esto nos ayuda a entender qué excedente vamos a manejar.'
        : step === 3 ? 'Al crear la cuenta guardamos el nombre y el número de quien te recomienda. No se consulta un registro.'
        : <>Al crear la cuenta guardamos la recomendación de {draft.vouchedByName || 'quien te recomienda'}. Queda pendiente de revisión. No se envía un correo.</>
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
            <label className="field-label" htmlFor="p-name">Nombre completo</label>
            <input id="p-name" maxLength={80} className="field-input" type="text" autoComplete="name"
              value={draft.name} onChange={e => update({ name: e.target.value })}
              placeholder="Doña Luisa Padilla"/>
          </div>
          {!userId && (
            <AccountFields
              prefix="p"
              email={draft.email}
              password={draft.password}
              emailPlaceholder="luisa@correo.pr"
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
            <label className="field-label" htmlFor="p-phone">Teléfono</label>
            <input id="p-phone" className="field-input" type="tel" autoComplete="tel" inputMode="tel"
              value={draft.phone} onChange={e => update({ phone: e.target.value })}
              placeholder="787-555-0149"/>
            {draft.phone.trim() && !isValidPhone(draft.phone) && (
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--tierra)' }}>{PHONE_HINT}</p>
            )}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="p-town">Pueblo · Barrio</label>
            <input id="p-town" maxLength={80} className="field-input" type="text"
              value={draft.town} onChange={e => update({ town: e.target.value })}
              placeholder="Camuy · Yeguada"/>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="p-produces">¿Qué tienes en el patio?</label>
            <textarea id="p-produces" maxLength={200} className="field-textarea" rows={3}
              value={draft.produces} onChange={e => update({ produces: e.target.value })}
              placeholder="Tres árboles de quenepa, un palo de aguacate, gallinas que ponen…"/>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="p-monthly">Estimado mensual de venta</label>
            <select id="p-monthly" className="field-select"
              value={draft.monthlyEstimate} onChange={e => update({ monthlyEstimate: e.target.value })}>
              <option value="" disabled>Escoge un rango…</option>
              {monthlyOptions.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
            <p className="mono" style={{ fontSize: 11, color: 'var(--muted)', margin: '4px 0 0' }}>
              Cosecha de Patio tiene un tope mensual para mantener simplicidad legal.
            </p>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="p-vouched">Bonafide que te recomienda</label>
            <input id="p-vouched" maxLength={80} className="field-input" type="text"
              value={draft.vouchedByName} onChange={e => update({ vouchedByName: e.target.value })}
              placeholder="Don Tito Feliciano"/>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="p-vouched-id">Su número Bonafide</label>
            <input id="p-vouched-id" maxLength={20} className="field-input" type="text"
              value={draft.vouchedByBonafide} onChange={e => update({ vouchedByBonafide: e.target.value })}
              placeholder="PR-10427"
              autoCapitalize="characters" autoCorrect="off" spellCheck={false}/>
          </div>

          <div style={{
            background: 'var(--crema)', borderRadius: 12, padding: 14,
            fontSize: 13, color: 'var(--ink-soft)', lineHeight: 1.5,
          }}>
            <strong>¿Por qué necesitamos esto?</strong> Cosecha de Patio existe para
            sumar al vecino con árboles del solar sin que tenga que registrarse formalmente.
            Pedimos el nombre y el número de un Bonafide. Al crear la cuenta guardamos esos datos.
            No comprobamos que esa persona esté cerca ni que el número esté en un registro.
          </div>
        </div>
      )}

      <SignupError error={error} email={draft.email} returnTo={'/cuenta'} />
      {step === 4 && (
        <ConfirmationCard
          tier="Cosecha de Patio"
          summary={[
            ['Nombre', draft.name.trim()],
            ['Correo', userId ? email : draft.email.trim()],
            ['Teléfono', formatPhone(draft.phone)],
            ['Pueblo', draft.town.trim()],
            ['Produce', draft.produces.trim()],
            ['Estimado/mes', draft.monthlyEstimate],
            ['Recomendado por', `${draft.vouchedByName.trim()} · ${formatBonafideId(draft.vouchedByBonafide)}`],
          ]}
          nextSteps={[
            `Al crear la cuenta guardamos la recomendación de ${draft.vouchedByName || 'tu recomendante'}. No se envía un correo.`,
            'La cuenta queda pendiente de revisión.',
            'Cuando se apruebe, listas tu primer producto desde el panel',
          ]}
        />
      )}
    </OnboardingShell>
  );
}
