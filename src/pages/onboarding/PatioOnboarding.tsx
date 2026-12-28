import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { OnboardingShell, scrollOnboardingTop } from './OnboardingShell';
import { ConfirmationCard } from './BonafideOnboarding';
import { Icons } from '../../components/primitives';
import { useProfile } from '../../auth/ProfileContext';
import { authErrorMessage } from '../../lib/neon';
import { isValidPhone, PHONE_HINT } from '../../lib/phone';
import { PasswordField } from '../../components/PasswordField';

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
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<Draft>(empty);
  const { signUp, saveProfile, userId, email } = useProfile();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const update = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));

  const stepValid = (() => {
    if (step === 1) {
      const identity = Boolean(userId) || (draft.email.includes('@') && draft.password.length >= 8);
      return Boolean(draft.name.trim()) && identity && isValidPhone(draft.phone);
    }
    if (step === 2) return draft.town.trim() && draft.produces.trim() && draft.monthlyEstimate;
    if (step === 3) return draft.vouchedByName.trim() && /^PR-?\d{3,}$/i.test(draft.vouchedByBonafide.trim());
    return true;
  })();

  const next = () => {
    if (!stepValid || step >= TOTAL_STEPS) return;
    setStep(s => s + 1);
    scrollOnboardingTop();
  };
  const back = () => {
    setError(null);
    if (step > 1) { setStep(s => s - 1); scrollOnboardingTop(); }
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
        vouchedByBonafide: draft.vouchedByBonafide.trim().toUpperCase(),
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
      totalSteps={TOTAL_STEPS}
      eyebrow="Cosecha de Patio · Tier 2"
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
              style={{ flex: 1, opacity: stepValid ? 1 : 0.5 }}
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
            <input id="p-name" className="field-input" type="text" autoComplete="name"
              value={draft.name} onChange={e => update({ name: e.target.value })}
              placeholder="Doña Luisa Padilla"/>
          </div>
          {!userId && (
            <>
              <div className="field">
                <label className="field-label" htmlFor="p-email">Correo</label>
                <input id="p-email" className="field-input" type="email" autoComplete="email" inputMode="email"
                  value={draft.email} onChange={e => update({ email: e.target.value })}
                  placeholder="luisa@correo.pr"/>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="p-password">Contraseña</label>
                <PasswordField
                  id="p-password"
                  autoComplete="new-password"
                  value={draft.password}
                  onChange={password => update({ password })}
                  placeholder="Mínimo 8 caracteres"
                />
              </div>
            </>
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
            <input id="p-town" className="field-input" type="text"
              value={draft.town} onChange={e => update({ town: e.target.value })}
              placeholder="Camuy · Yeguada"/>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="p-produces">¿Qué tienes en el patio?</label>
            <textarea id="p-produces" className="field-textarea" rows={3}
              value={draft.produces} onChange={e => update({ produces: e.target.value })}
              placeholder="Tres árboles de quenepa, un palo de aguacate, gallinas que ponen…"/>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="p-monthly">Estimado mensual de venta</label>
            <select id="p-monthly" className="field-select"
              value={draft.monthlyEstimate} onChange={e => update({ monthlyEstimate: e.target.value })}>
              <option value="">Escoge un rango…</option>
              {monthlyOptions.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
            <p className="mono" style={{ fontSize: 11, color: 'var(--muted)', margin: '4px 0 0' }}>
              El tier Patio tiene un tope mensual para mantener simplicidad legal.
            </p>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="p-vouched">Bonafide que te recomienda</label>
            <input id="p-vouched" className="field-input" type="text"
              value={draft.vouchedByName} onChange={e => update({ vouchedByName: e.target.value })}
              placeholder="Don Tito Feliciano"/>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="p-vouched-id">Su número Bonafide</label>
            <input id="p-vouched-id" className="field-input" type="text"
              value={draft.vouchedByBonafide} onChange={e => update({ vouchedByBonafide: e.target.value })}
              placeholder="PR-10427"
              autoCapitalize="characters" autoCorrect="off" spellCheck={false}/>
          </div>

          <div style={{
            background: 'var(--crema)', borderRadius: 12, padding: 14,
            fontSize: 13, color: 'var(--ink-soft)', lineHeight: 1.5,
          }}>
            <strong>¿Por qué necesitamos esto?</strong> El Tier Patio existe para
            sumar al vecino con árboles del solar sin que tenga que registrarse formalmente.
            Pedimos el nombre y el número de un Bonafide. Al crear la cuenta guardamos esos datos.
            No comprobamos que esa persona esté cerca ni que el número esté en un registro.
          </div>
        </div>
      )}

      {error && <p style={{ color: 'var(--tierra)' }}>{error}</p>}
      {step === 4 && (
        <ConfirmationCard
          tier="Cosecha de Patio"
          summary={[
            ['Nombre', draft.name],
            ['Correo', userId ? email : draft.email],
            ['Pueblo', draft.town],
            ['Produce', draft.produces.length > 60 ? draft.produces.slice(0, 60) + '…' : draft.produces],
            ['Estimado/mes', draft.monthlyEstimate],
            ['Recomendado por', `${draft.vouchedByName} · ${draft.vouchedByBonafide.toUpperCase()}`],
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
