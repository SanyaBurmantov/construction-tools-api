import assert from 'node:assert/strict'
import test from 'node:test'
import { contactChannel } from '../../app/utils/contact-channel.ts'

test('канал связи — по адресу ссылки', () => {
  assert.equal(contactChannel('tel:+375291112233'), 'phone')
  assert.equal(contactChannel('viber://chat?number=%2B375291112233'), 'viber')
  assert.equal(contactChannel('https://t.me/+375291112233?text=x'), 'telegram')
  assert.equal(contactChannel('mailto:a@b.by'), 'email')
  assert.equal(contactChannel('/catalog/krepezh'), null)
  assert.equal(contactChannel('https://example.com/?u=t.me/x'), null)
})

test('«Поделиться» — не обращение к менеджеру', () => {
  for (const href of ['https://t.me/share/url?url=x', 'viber://forward?text=x', 'https://wa.me/?text=x', 'mailto:?subject=x'])
    assert.equal(contactChannel(href), null, href)
})
