import { useState } from 'react';
import { PasswordField } from '../../components/PasswordField';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

export function isValidAccount(email: string, password: string): boolean {
  return isValidEmail(email) && password.length >= 8;
}

export function AccountFields({
  prefix,
  email,
  password,
  emailPlaceholder,
  onEmail,
  onPassword,
}: {
  prefix: string;
  email: string;
  password: string;
  emailPlaceholder: string;
  onEmail: (value: string) => void;
  onPassword: (value: string) => void;
}) {
  const [emailTouched, setEmailTouched] = useState(false);
  const emailError = emailTouched && email.trim() !== '' && !isValidEmail(email);
  const shortPassword = password.length > 0 && password.length < 8;

  return (
    <>
      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-email`}>Correo</label>
        <input
          id={`${prefix}-email`}
          className="field-input"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={e => onEmail(e.target.value)}
          onBlur={() => setEmailTouched(true)}
          aria-invalid={emailError}
          aria-describedby={emailError ? `${prefix}-email-hint` : undefined}
          placeholder={emailPlaceholder}
        />
        {emailError && (
          <p id={`${prefix}-email-hint`} style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--tierra)' }}>
            Escribe un correo completo, como nombre@correo.com.
          </p>
        )}
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${prefix}-password`}>Contraseña</label>
        <PasswordField
          id={`${prefix}-password`}
          autoComplete="new-password"
          value={password}
          onChange={onPassword}
          placeholder="Mínimo 8 caracteres"
        />
        {shortPassword && (
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
            Usa al menos 8 caracteres.
          </p>
        )}
      </div>
    </>
  );
}
