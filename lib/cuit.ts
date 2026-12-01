export function normalizeCuitDigits(value?: string | null): string {
  return (value || "").replace(/\D/g, "");
}

export function hasValidCuit(value?: string | null): boolean {
  const digits = normalizeCuitDigits(value);
  if (digits.length !== 11) return false;
  // Rechazar todos los dígitos iguales (ej. 00000000000, 11111111111)
  if (/^(\d)\1{10}$/.test(digits)) return false;
  return true;
}

export function formatCuitInput(raw: string): string {
  const digits = normalizeCuitDigits(raw).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 10) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`;
}

export function formatCuitDisplay(value?: string | null): string {
  const digits = normalizeCuitDigits(value);
  if (digits.length === 11) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`;
  }
  return value?.trim() || "-";
}
