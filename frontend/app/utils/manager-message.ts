/**
 * Тексты, которые покупатель отправляет менеджеру в Viber или Telegram: товар,
 * список, поиск. Без импортов — тесты гоняются на голом Node.
 */
export type MessageItem = {
  name: string
  sku?: string | null
  quantity?: number
  /** Единица из заявки покупателя: «5 кг» не должно стать «5 уп.». */
  unit?: string
  url?: string
}

/** Длиннее ссылка с черновиком не открывается в части приложений. */
const MAX_DRAFT = 1200

/** «(5 шт в зип-локе)», «(уп. 20 кг)» в названии: продаётся упаковкой (как `packs.ts` на бэкенде). */
const PACK = /\(\s*(?:к-т|компл\.?|упак\.?|уп\.?)?\s*\d+(?:[.,]\d+)?\s*(?:шт|кг)(?![а-яё])/iu

export const packUnit = (name: string) => (PACK.test(name) ? 'уп.' : 'шт.')

function itemLine(item: MessageItem): string {
  const sku = item.sku?.trim()
  const parts = [
    item.name.trim(),
    sku && !item.name.toLowerCase().includes(sku.toLowerCase()) ? `, арт. ${sku}` : '',
    item.quantity ? ` — ${item.quantity} ${item.unit ?? packUnit(item.name)}` : '',
  ]
  return parts.join('')
}

export function productMessage(item: MessageItem): string {
  return ['Здравствуйте! Интересует товар:', itemLine(item), item.url].filter(Boolean).join('\n')
}

/** `missing` — строки заявки, которых в каталоге не нашлось: менеджер подберёт. */
export function listMessage(items: MessageItem[], missing: string[] = []): string {
  const lines = ['Здравствуйте! Прошу посчитать список:']
  items.forEach((item, i) => {
    lines.push(`${i + 1}. ${itemLine(item)}`)
    // Без артикула менеджер найдёт товар только по ссылке.
    if (!item.sku && item.url) lines.push(item.url)
  })
  if (missing.length) {
    lines.push('', 'Не нашёл на сайте, подберите, пожалуйста:')
    missing.forEach(line => lines.push(`— ${line}`))
  }
  return lines.join('\n')
}

export function searchMessage(term: string): string {
  return term
    ? `Здравствуйте! Ищу и не могу найти на сайте: «${term}». Сможете подобрать?`
    : 'Здравствуйте! Помогите подобрать товар:'
}

/**
 * Ссылки с готовым черновиком. Длинный список в адрес не помещается — тогда в
 * чат уходит короткая фраза, а сам список кнопка кладёт в буфер обмена.
 */
export function messengerLinks(text: string, viberHref: string, telegramHref: string) {
  const fits = text.length <= MAX_DRAFT
  const draft = encodeURIComponent(fits ? text : 'Здравствуйте! Прошу посчитать список:')
  return {
    fits,
    viber: `${viberHref}&draft=${draft}`,
    telegram: `${telegramHref}?text=${draft}`,
  }
}

/** Письмо с тем же черновиком: снабженцу привычнее почта. */
export function mailLink(text: string, mailHref: string, subject: string): string {
  return `${mailHref}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`
}
