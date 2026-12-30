import assert from 'node:assert/strict'
import { test } from 'node:test'
import { forwardMail, newMail, parseAddresses, replyMail, toLocalInput } from '../../app/utils/mail-compose.ts'
import type { Mailbox, MailMessage } from '../../app/types/mail.ts'

const mailbox = { id: 'box', address: 'support@gost.by', signature: 'gost.by' } as Mailbox
const message = {
  uid: 7,
  subject: 'Фрезы',
  from: [{ name: 'Завод', address: 'zakaz@zavod.by' }],
  to: [{ name: '', address: 'support@gost.by' }, { name: '', address: 'boss@zavod.by' }],
  cc: [{ name: '', address: 'kopiya@zavod.by' }],
  replyTo: [],
  messageId: '<2@zavod.by>',
  references: '<1@gost.by>',
  files: [],
} as unknown as MailMessage

test('ответ идёт отправителю и остаётся в цепочке', () => {
  const draft = replyMail(mailbox, message, 'Есть\nв наличии?', '30 дек')
  assert.deepEqual(draft.to, ['zakaz@zavod.by'])
  assert.deepEqual(draft.cc, [])
  assert.equal(draft.subject, 'Re: Фрезы')
  assert.equal(draft.inReplyTo, '<2@zavod.by>')
  assert.equal(draft.references, '<1@gost.by> <2@zavod.by>')
  assert.match(draft.body, /gost\.by\n\n30 дек, Завод пишет:\n> Есть\n> в наличии\?$/)
})

test('Reply-To важнее отправителя, «Re:» не копится', () => {
  const draft = replyMail(mailbox, { ...message, subject: 'RE: Фрезы', replyTo: [{ name: '', address: 'otvet@zavod.by' }] }, '', '')
  assert.deepEqual(draft.to, ['otvet@zavod.by'])
  assert.equal(draft.subject, 'RE: Фрезы')
})

test('ответ всем не пишет самому себе', () => {
  assert.deepEqual(replyMail(mailbox, message, '', '', true).cc, ['boss@zavod.by', 'kopiya@zavod.by'])
})

test('ответ на своё отправленное идёт получателю', () => {
  const sent = { ...message, from: [{ name: '', address: 'support@gost.by' }], to: [{ name: '', address: 'zakaz@zavod.by' }] }
  assert.deepEqual(replyMail(mailbox, sent, '', '').to, ['zakaz@zavod.by'])
})

test('пересылка берёт вложения исходного письма', () => {
  const draft = forwardMail(mailbox, { ...message, files: [{ part: '2', name: 'a.pdf', type: 'application/pdf', size: 1 }] }, 'INBOX', 'текст', '')
  assert.deepEqual(draft.to, [])
  assert.deepEqual(draft.attachFrom, { mailboxId: 'box', folder: 'INBOX', uid: 7 })
})

test('адреса разбираются из строки без повторов', () => {
  assert.deepEqual(parseAddresses('a@b.by, c@d.by; a@b.by\n'), ['a@b.by', 'c@d.by'])
  assert.deepEqual(newMail(mailbox, ['a@b.by']).to, ['a@b.by'])
})

test('время для поля ввода — местное', () => {
  assert.equal(toLocalInput(new Date(2027, 0, 5, 9, 3)), '2027-01-05T09:03')
})
