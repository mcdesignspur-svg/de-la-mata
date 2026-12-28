import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { OnboardingShell, scrollOnboardingTop } from './OnboardingShell';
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
  farmName: string;
  town: string;
  cuerdas: string;
  bonafideId: string;
};

const empty: Draft = {
  name: '', email: '', password: '', phone: '',
  farmName: '', town: '', cuerdas: '',
  bonafideId: '',
};

export function BonafideOnboarding() {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<Draft>(empty);
  const { signUp, saveProfile, userId, email } = useProfile();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const update = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));

  const cuerdas = Number(draft.cuerdas);
  const cuerdasValid = Number.isFinite(cuerdas) && cuerdas > 0;

  const stepValid = (() => {
    if (step === 1) {
      const identity = Boolean(userId) || (draft.email.includes('@') && draft.password.length >= 8);
      return Boolean(draft.name.trim()) && identity && isValidPhone(draft.phone);
    }
    if (step === 2) return draft.farmName.trim() && draft.town.trim() && cuerdasValid;
    if (step === 3) return /^PR-?\d{3,}$/i.test(draft.bonafideId.trim());
    return true;
  })();

  const next = () => {
    if (!stepValid) return;
    if (step < TOTAL_STEPS) {
      setStep(s => s + 1);
      scrollOnboardingTop();
    }
  };

  const back = () => {
    setError(null);
    if (step > 1) {
      setStep(s => s - 1);
      scrollOnboardingTop();
    }
  };

  const finish = async () => {
    if (savingRef.current) return;
    setError(null);
    savingRef.current = true;
    setSaving(true);
    try {
      if (!userId) await signUp(draft.email.trim(), draft.password, draft.name.trim());
      await saveProfile({
        type: 'bonafide',
        name: draft.name.trim(),
        email: draft.email.trim(),
        phone: draft.phone.trim(),
        farmName: draft.farmName.trim(),
        town: draft.town.trim(),
        cuerdas: Number(draft.cuerdas),
        bonafideId: draft.bonafideId.trim().toUpperCase(),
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
      eyebrow="Bonafide · Tier 1"
      exitTo="/onboarding"
      title={
        step === 1 ? 'Empecemos por ti.'
        : step === 2 ? 'Háblanos de la finca.'
        : step === 3 ? 'Tu número Bonafide.'
        : 'Revisa tus datos.'
      }
      subtitle={
        step === 1
          ? (userId
            ? 'Ya entraste. Completa el nombre y el teléfono de esta cuenta.'
            : 'Necesitamos cómo contactarte. Nombre, correo, contraseña y teléfono.')
        : step === 2 ? 'Esto aparece en tu perfil público de finca.'
        : step === 3 ? 'Al crear la cuenta guardamos tu número Bonafide. Queda pendiente hasta que se revise.'
        : <>Al crear la cuenta, queda pendiente de revisión. El panel se abre cuando se apruebe. No se envía un correo.</>
      }
      footer={
        step < TOTAL_STEPS ? (
          <>
            {step > 1 && (
              <button type="button" className="btn btn-ghost" onClick={back}>
                Atrás
              </button>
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
            <label className="field-label" htmlFor="b-name">Nombre completo</label>
            <input id="b-name" className="field-input" type="text" autoComplete="name"
              value={draft.name} onChange={e => update({ name: e.target.value })}
              placeholder="Don Tito Feliciano"/>
          </div>
          {!userId && (
            <>
              <div className="field">
                <label className="field-label" htmlFor="b-email">Correo</label>
                <input id="b-email" className="field-input" type="email" autoComplete="email" inputMode="email"
                  value={draft.email} onChange={e => update({ email: e.target.value })}
                  placeholder="tito@delamata.pr"/>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="b-password">Contraseña</label>
                <PasswordField
                  id="b-password"
                  autoComplete="new-password"
                  value={draft.password}
                  onChange={password => update({ password })}
                  placeholder="Mínimo 8 caracteres"
                />
              </div>
            </>
          )}
          <div className="field">
            <label className="field-label" htmlFor="b-phone">Teléfono</label>
            <input id="b-phone" className="field-input" type="tel" autoComplete="tel" inputMode="tel"
              value={draft.phone} onChange={e => update({ phone: e.target.value })}
              placeholder="787-555-0142"/>
            {draft.phone.trim() && !isValidPhone(draft.phone) && (
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--tierra)' }}>{PHONE_HINT}</p>
            )}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="b-farm">Nombre de la finca</label>
            <input id="b-farm" className="field-input" type="text"
              value={draft.farmName} onChange={e => update({ farmName: e.target.value })}
              placeholder="Hacienda Los Robles"/>
          </div>
          <div className="onboarding-field-grid two-col" style={{ display: 'contents' }}>
            <div className="field">
              <label className="field-label" htmlFor="b-town">Pueblo · Barrio</label>
              <input id="b-town" className="field-input" type="text"
                value={draft.town} onChange={e => update({ town: e.target.value })}
                placeholder="Utuado · Caguana"/>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="b-cuerdas">Cuerdas en producción</label>
              <input id="b-cuerdas" className="field-input" type="number" inputMode="decimal"
                min="0.5" step="0.5"
                value={draft.cuerdas} onChange={e => update({ cuerdas: e.target.value })}
                placeholder="32"/>
              {draft.cuerdas.trim() && !cuerdasValid && (
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--tierra)' }}>
                  Escribe cuántas cuerdas tienes en producción.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="onboarding-field-grid">
          <div className="field">
            <label className="field-label" htmlFor="b-bonafide">Número Bonafide</label>
            <input id="b-bonafide" className="field-input" type="text"
              value={draft.bonafideId} onChange={e => update({ bonafideId: e.target.value })}
              placeholder="PR-10427"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}/>
            <p className="mono" style={{ fontSize: 11, color: 'var(--muted)', margin: '4px 0 0' }}>
              Formato: PR-XXXXX · 3+ dígitos
            </p>
          </div>

          <div style={{
            background: 'var(--crema)', borderRadius: 12, padding: 14,
            fontSize: 13, color: 'var(--ink-soft)', lineHeight: 1.5,
            display: 'flex', gap: 10, alignItems: 'flex-start',
          }}>
            <span style={{ color: 'var(--savia)', flexShrink: 0, marginTop: 2 }}>
              {Icons.check(16, '#225A40')}
            </span>
            <span>
              Si no recuerdas tu número, está en tu carta de registro Bonafide o
              puedes pedirlo a Agricultura. La cuenta queda pendiente hasta la revisión.
              No se envía un correo.
            </span>
          </div>
        </div>
      )}

      {error && <p style={{ color: 'var(--tierra)' }}>{error}</p>}
      {step === 4 && (
        <ConfirmationCard
          tier="Bonafide"
          summary={[
            ['Nombre', draft.name],
            ['Correo', userId ? email : draft.email],
            ['Finca', draft.farmName],
            ['Pueblo', draft.town],
            ['Cuerdas', draft.cuerdas],
            ['Bonafide', draft.bonafideId.toUpperCase()],
          ]}
          nextSteps={[
            'Al crear la cuenta guardamos tu número Bonafide. Todavía no consultamos el registro externo.',
            'La cuenta queda pendiente de revisión. No se envía un correo.',
            'Cuando se apruebe, publicas tu primera cosecha desde el panel',
          ]}
        />
      )}
    </OnboardingShell>
  );
}

export function ConfirmationCard({
  tier, summary, nextSteps,
}: { tier: string; summary: [string, string][]; nextSteps: string[] }) {
  return (
    <>
      <div className="card" style={{
        background: 'rgba(76, 157, 47, 0.08)',
        border: '1px solid rgba(76, 157, 47, 0.3)',
        padding: 20,
      }}>
        <div className="eyebrow" style={{ color: 'var(--cosecha-deep)' }}>Revisa antes de crear la cuenta</div>
        <div className="serif" style={{ fontSize: 22, fontWeight: 500, marginTop: 4 }}>
          Resumen de {tier}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, marginTop: 16 }}>
          {summary.map(([k, v]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, gap: 16 }}>
              <span style={{ color: 'var(--muted)', flexShrink: 0 }}>{k}</span>
              <span style={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{v || '—'}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card card-pad" style={{ padding: 20 }}>
        <div className="eyebrow">Qué sigue</div>
        <ol style={{ paddingLeft: 20, margin: '12px 0 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {nextSteps.map((s, i) => (
            <li key={i} style={{ fontSize: 14, color: 'var(--ink-soft)', lineHeight: 1.55 }}>{s}</li>
          ))}
        </ol>
      </div>
    </>
  );
}
