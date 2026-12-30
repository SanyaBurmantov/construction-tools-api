/**
 * Правки этого устройства, перенесённые на копию аккаунта. Простое объединение
 * берёт большее количество, поэтому уменьшение и удаление «отменялись», если
 * страницу перезагрузили раньше, чем они ушли на сервер.
 * Без импортов — тесты гоняются на голом Node.
 */
export type Entries = Map<string, number>

/** «id:количество,id» → записи; у списков без количества — единица. */
export const parseEntries = (key: string): Entries =>
  new Map(key.split(',').filter(Boolean).map((entry) => {
    const [id, quantity] = entry.split(':')
    return [id!, Number(quantity ?? 1)]
  }))

/** Что изменилось между `base` и `local`, берётся отсюда, остальное — с сервера. */
export function rebaseEdits(base: Entries, local: Entries, server: Entries): Entries {
  const next = new Map(server)
  for (const id of new Set([...base.keys(), ...local.keys()])) {
    const quantity = local.get(id)
    if (quantity === base.get(id)) continue
    if (quantity === undefined) next.delete(id)
    else next.set(id, quantity)
  }
  return next
}
