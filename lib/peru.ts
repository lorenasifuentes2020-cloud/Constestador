/** Celular peruano (9 dígitos que empiezan en 9) → "51987654321", el formato que usa WhatsApp. Devuelve undefined si no es válido. */
export function normalizePeruPhone(raw: string): string | undefined {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0051') && digits.length === 13) digits = digits.slice(4);
  else if (digits.startsWith('51') && digits.length === 11) digits = digits.slice(2);
  return /^9\d{8}$/.test(digits) ? `51${digits}` : undefined;
}
