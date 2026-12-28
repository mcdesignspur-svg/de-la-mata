import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useProfile, type BonafideProfile, type PatioProfile } from '../../auth/ProfileContext';
import { useCatalog } from '../../catalog/CatalogContext';
import { formatPhone, isValidPhone, PHONE_HINT } from '../../lib/phone';
import { authErrorMessage } from '../../lib/neon';
import { clearProfileDraft, draftText, readProfileDraft, saveProfileDraft } from '../../lib/profileDraft';
import { CUERDAS_MAX, CUERDAS_MIN, isValidCuerdas } from '../../data/farms';

type FarmerProfile = BonafideProfile | PatioProfile;

export function FarmerProfileEditor({ profile }: { profile: FarmerProfile }) {
  const { saveProfile, ensureSession } = useProfile();
  const { reload } = useCatalog();
  const draft = readProfileDraft(profile.userId);
  const restored = draft?.type === profile.type ? draft : null;
  const [editing, setEditing] = useState(Boolean(restored));
  const [name, setName] = useState(draftText(restored?.name, profile.name));
  const [phone, setPhone] = useState(draftText(restored?.phone, formatPhone(profile.phone)));
  const [town, setTown] = useState(draftText(restored?.town, profile.town));
  const [farmName, setFarmName] = useState(draftText(restored?.farmName, profile.type === 'bonafide' ? profile.farmName : ''));
  const [cuerdas, setCuerdas] = useState(draftText(restored?.cuerdas, profile.type === 'bonafide' ? String(profile.cuerdas) : ''));
  const [produces, setProduces] = useState(draftText(restored?.produces, profile.type === 'patio' ? profile.produces : ''));
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) return;
    saveProfileDraft(profile.userId, {
      type: profile.type,
      name,
      phone,
      town,
      farmName,
      cuerdas,
      produces,
    });
  }, [editing, profile.userId, profile.type, name, phone, town, farmName, cuerdas, produces]);

  const startEdit = () => {
    setName(profile.name);
    setPhone(formatPhone(profile.phone));
    setTown(profile.town);
    if (profile.type === 'bonafide') {
      setFarmName(profile.farmName);
      setCuerdas(String(profile.cuerdas));
    } else {
      setProduces(profile.produces);
    }
    setEditing(true);
    setSaved(false);
    setError(null);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRef.current) return;
    setError(null);
    setSaved(false);
    const nextName = name.trim();
    const nextPhone = phone.trim();
    const nextTown = town.trim();
    if (!nextName || !nextTown) {
      setError('Revisa el nombre y el pueblo.');
      return;
    }
    if (!isValidPhone(nextPhone)) {
      setError(PHONE_HINT);
      return;
    }
    if (profile.type === 'bonafide') {
      const nextCuerdas = Number(cuerdas);
      if (!farmName.trim() || !isValidCuerdas(nextCuerdas)) {
        setError('Revisa el nombre de la finca y las cuerdas.');
        return;
      }
    } else if (!produces.trim()) {
      setError('Escribe qué produces en el patio.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      if (!(await ensureSession())) {
        setError('Tu sesión terminó. Entra otra vez para guardar.');
        return;
      }
      if (profile.type === 'bonafide') {
        await saveProfile({
          type: 'bonafide',
          name: nextName,
          email: profile.email,
          phone: nextPhone,
          farmName: farmName.trim(),
          town: nextTown,
          cuerdas: Number(cuerdas),
          bonafideId: profile.bonafideId,
        });
      } else {
        await saveProfile({
          type: 'patio',
          name: nextName,
          email: profile.email,
          phone: nextPhone,
          town: nextTown,
          produces: produces.trim(),
          monthlyEstimate: profile.monthlyEstimate,
          vouchedByName: profile.vouchedByName,
          vouchedByBonafide: profile.vouchedByBonafide,
        });
      }
      await reload();
      clearProfileDraft(profile.userId);
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setError(authErrorMessage(err) || 'No se pudieron guardar los cambios.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <section className="container" style={{ marginBottom: 32 }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Mis datos</h2>
      <div className="card card-pad" style={{ padding: 16 }}>
        {saved && <p role="status" style={{ margin: '0 0 12px', color: 'var(--savia)' }}>Guardamos tus datos.</p>}
        {!editing ? (
          <>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{profile.name}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2, overflowWrap: 'anywhere' }}>{profile.email}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
              {formatPhone(profile.phone)} · {profile.town}
            </div>
            {profile.type === 'bonafide' ? (
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
                {profile.farmName} · {profile.cuerdas} {profile.cuerdas === 1 ? 'cuerda' : 'cuerdas'}
              </div>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{profile.produces}</div>
            )}
            <p style={{ fontSize: 13, color: 'var(--muted)', margin: '12px 0 0' }}>
              {profile.status === 'active'
                ? 'Los cambios de nombre, pueblo y finca se ven en la ficha pública.'
                : 'Cuando se apruebe la cuenta, estos datos pasan a la ficha pública.'}
            </p>
            <button type="button" className="btn btn-ghost" style={{ marginTop: 14 }} onClick={startEdit}>
              Cambiar datos
            </button>
          </>
        ) : (
          <form onSubmit={event => void onSubmit(event)} style={{ display: 'grid', gap: 12 }}>
            <div className="field">
              <label className="field-label" htmlFor="agricultor-name">Nombre</label>
              <input id="agricultor-name" maxLength={80} className="field-input" disabled={saving} value={name} onChange={e => setName(e.target.value)} autoComplete="name" required />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="agricultor-phone">Teléfono</label>
              <input id="agricultor-phone" className="field-input" disabled={saving} type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" required />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="agricultor-town">Pueblo</label>
              <input id="agricultor-town" maxLength={80} className="field-input" disabled={saving} value={town} onChange={e => setTown(e.target.value)} required />
            </div>
            {profile.type === 'bonafide' ? (
              <>
                <div className="field">
                  <label className="field-label" htmlFor="agricultor-farm">Nombre de la finca</label>
                  <input id="agricultor-farm" maxLength={80} className="field-input" disabled={saving} value={farmName} onChange={e => setFarmName(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="agricultor-cuerdas">Cuerdas</label>
                  <input id="agricultor-cuerdas" className="field-input" disabled={saving} type="number" inputMode="decimal" min={CUERDAS_MIN} max={CUERDAS_MAX} step={CUERDAS_MIN} value={cuerdas} onChange={e => setCuerdas(e.target.value)} required />
                </div>
              </>
            ) : (
              <div className="field">
                <label className="field-label" htmlFor="agricultor-produces">Qué produces</label>
                <input id="agricultor-produces" maxLength={200} className="field-input" disabled={saving} value={produces} onChange={e => setProduces(e.target.value)} required />
              </div>
            )}
            {error && <p role="alert" style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
              <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => {
                clearProfileDraft(profile.userId);
                setEditing(false);
              }}>Cancelar</button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
