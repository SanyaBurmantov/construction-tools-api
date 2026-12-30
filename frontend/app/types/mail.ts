/** Почта в админке (`/admin/mail`), ответы `backend/src/mailbox`. */
export type MailPerson = { name: string, address: string }

export type Mailbox = {
  id: string
  address: string
  name: string
  signature: string
  unseen: number
  checkedAt: string | null
  lastError: string | null
  /** Ящик, с которого пишет сам сайт: пароль задан на сервере. */
  isSite: boolean
}

export type MailFolder = {
  path: string
  name: string
  use: 'inbox' | 'sent' | 'drafts' | 'junk' | 'trash' | 'archive' | null
  messages: number
  unseen: number
}

export type MailSummary = {
  uid: number
  subject: string
  from: MailPerson[]
  to: MailPerson[]
  date: string | null
  seen: boolean
  flagged: boolean
  answered: boolean
  attachments: number
}

export type MailMessage = MailSummary & {
  cc: MailPerson[]
  replyTo: MailPerson[]
  messageId: string | null
  references: string
  html: string
  text: string
  files: Array<{ part: string, name: string, type: string, size: number }>
}

export type OutgoingMail = {
  id: string
  mailboxId: string
  status: 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'FAILED'
  to: string[]
  cc: string[]
  subject: string
  body: string
  branded: boolean
  inReplyTo: string | null
  references: string | null
  scheduledAt: string | null
  lastError: string | null
  updatedAt: string
  attachments: Array<{ id: string, name: string, size: number }>
}

export type MailTemplate = { id: string, name: string, subject: string, body: string }

/** С чего открыть письмо: пустое, ответ, пересылка или черновик (`id`). */
export type MailDraft = {
  id?: string
  mailboxId: string
  to: string[]
  cc: string[]
  subject: string
  body: string
  branded: boolean
  inReplyTo?: string
  references?: string
  attachments?: OutgoingMail['attachments']
  /** Пересылка: чьи вложения приложить. */
  attachFrom?: { mailboxId: string, folder: string, uid: number }
}
