/**
 * Окно «Связаться с менеджером» — одно на сайт (LayoutContactSheet), его
 * открывают нижнее меню и полоска на карточке. `text` — черновик сообщения.
 */
export function useContactSheet() {
  const open = useState('contact-sheet-open', () => false)
  const text = useState('contact-sheet-text', () => '')

  function show(message: string) {
    text.value = message
    open.value = true
  }

  return { open, text, show }
}
