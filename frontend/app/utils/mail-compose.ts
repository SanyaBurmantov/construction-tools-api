import type { MailDraft, Mailbox, MailFolder, MailMessage, MailPerson } from '../types/mail'

const FOLDERS = [
  ['inbox', 'Входящие'],
  ['sent', 'Отправленные'],
  ['drafts', 'Черновики у хостера'],
  ['archive', 'Архив'],
  ['junk', 'Спам'],
  ['trash', 'Корзина'],
] as const

export const mailFolderLabel = (folder: MailFolder) =>
  FOLDERS.find(([use]) => use === folder.use)?.[1] ?? folder.name

/** Свои папки ящика — после служебных. */
export function mailFolderOrder(folder: MailFolder) {
  const index = FOLDERS.findIndex(([use]) => use === folder.use)
  return index < 0 ? FOLDERS.length : index
}

export const personLabel = (person: MailPerson | undefined) =>
  person?.name || person?.address || 'без отправителя'

/** «a@b.by, c@d.by» → адреса; разделители — запятая, точка с запятой, пробел. */
export const parseAddresses = (value: string) =>
  [...new Set(value.split(/[\s,;]+/).filter(Boolean))]

export function formatBytes(size: number) {
  if (size < 1024) return `${size} Б`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} КБ`
  return `${(size / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`
}

const withPrefix = (prefix: string, subject: string) =>
  new RegExp(`^${prefix}:`, 'i').test(subject) ? subject : `${prefix}: ${subject}`

const signatureBlock = (mailbox: Mailbox) =>
  mailbox.signature ? `\n\n${mailbox.signature}` : ''

export const newMail = (mailbox: Mailbox, to: string[] = []): MailDraft => ({
  mailboxId: mailbox.id,
  to,
  cc: [],
  subject: '',
  body: signatureBlock(mailbox),
  branded: false,
})

/** `text` — текст исходного письма: у письма из одного HTML его достаёт экран. */
export function replyMail(
  mailbox: Mailbox,
  message: MailMessage,
  text: string,
  when: string,
  all = false,
): MailDraft {
  const own = mailbox.address.toLowerCase()
  const unique = (list: MailPerson[]) =>
    [...new Set(list.map(person => person.address).filter(Boolean))]
  // Ответ на своё же письмо из «Отправленных» идёт его получателям.
  const mine = message.from[0]?.address.toLowerCase() === own
  const to = unique(mine ? message.to : message.replyTo.length ? message.replyTo : message.from)
  const cc = all
    ? unique([...(mine ? [] : message.to), ...message.cc])
        .filter(address => address.toLowerCase() !== own && !to.includes(address))
    : []
  const quote = text.trim().split('\n').map(line => `> ${line}`).join('\n')
  return {
    mailboxId: mailbox.id,
    to,
    cc,
    subject: withPrefix('Re', message.subject),
    body: `${signatureBlock(mailbox)}\n\n${when}, ${personLabel(message.from[0])} пишет:\n${quote}`,
    branded: false,
    inReplyTo: message.messageId ?? undefined,
    references: [message.references, message.messageId].filter(Boolean).join(' ') || undefined,
  }
}

export function forwardMail(
  mailbox: Mailbox,
  message: MailMessage,
  folder: string,
  text: string,
  when: string,
): MailDraft {
  const from = message.from[0]
  return {
    ...newMail(mailbox),
    subject: withPrefix('Fwd', message.subject),
    body: [
      signatureBlock(mailbox),
      '',
      '---------- Пересылаемое письмо ----------',
      `От: ${[from?.name, from?.address].filter(Boolean).join(' ')}`,
      `Дата: ${when}`,
      `Тема: ${message.subject}`,
      '',
      text.trim(),
    ].join('\n'),
    attachFrom: message.files.length
      ? { mailboxId: mailbox.id, folder, uid: message.uid }
      : undefined,
  }
}

/** Значение для `<input type="datetime-local">` по местному времени. */
export function toLocalInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
