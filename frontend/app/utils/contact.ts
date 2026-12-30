/** Одно поле «Телефон или e-mail» → то, что понимает API. Не похоже ни на что — null. */
export function parseContact(value: string): { phone: string } | { email: string } | null {
  const text = value.trim()
  if (text.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text) ? { email: text } : null
  const digits = text.replace(/\D/g, '').length
  return digits >= 7 && digits <= 15 && text.length <= 32 && /^[\d\s()+.-]+$/.test(text) ? { phone: text } : null
}
