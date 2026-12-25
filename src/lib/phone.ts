export const PHONE_HINT = 'Usa 10 dígitos, como 787-555-0100.';

export function phoneDigits(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  return digits;
}

export function isValidPhone(value: string): boolean {
  return phoneDigits(value).length === 10;
}

export function formatPhone(value: string): string {
  const digits = phoneDigits(value);
  if (digits.length !== 10) return value.trim();
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}
