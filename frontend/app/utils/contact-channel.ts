/** Каким каналом свяжется посетитель, нажав на ссылку; null — обычная ссылка. */
export type ContactChannel = 'phone' | 'viber' | 'telegram' | 'whatsapp' | 'email'

const CHANNELS: Array<[RegExp, ContactChannel]> = [
  [/^tel:/i, 'phone'],
  [/^mailto:/i, 'email'],
  [/^viber:|^https?:\/\/invite\.viber\.com\//i, 'viber'],
  [/^tg:|^https?:\/\/t\.me\//i, 'telegram'],
  [/^whatsapp:|^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i, 'whatsapp'],
]

/** Кнопки «Поделиться» (`useShare`): адресат — знакомый посетителя, а не менеджер. */
const SHARE = /^viber:\/\/forward|^https?:\/\/t\.me\/share\/|^https?:\/\/wa\.me\/\?|^mailto:\?/i

export const contactChannel = (href: string): ContactChannel | null =>
  SHARE.test(href) ? null : CHANNELS.find(([pattern]) => pattern.test(href))?.[1] ?? null
