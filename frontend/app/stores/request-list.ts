import { defineStore } from 'pinia'
import type { RequestLine } from '~/utils/purchase-list'
import { MAX_REQUEST_LINES } from '~/utils/purchase-list'
import { onStorageChange, readArray, readStoredArray, writeJson } from '~/utils/safe-storage'

const STORAGE_KEY = 'request-list:v1'

const same = (a: RequestLine, b: RequestLine) => (a.code ?? a.name) === (b.code ?? b.name)

/**
 * Заявка, которую собирают по каталогу: товар «по запросу» в корзину не
 * положить, а снабженцу нужно спросить сразу десять позиций. Показывает и
 * отправляет её страница `/zayavka`.
 */
export const useRequestListStore = defineStore('request-list', {
  state: () => ({
    items: [] as RequestLine[],
    loaded: false,
  }),
  getters: {
    count: state => state.items.length,
    has: state => (line: RequestLine) => state.items.some(item => same(item, line)),
  },
  actions: {
    load() {
      if (this.loaded || !import.meta.client) return
      this.items = readArray<RequestLine>(STORAGE_KEY)
      this.loaded = true
      onStorageChange(STORAGE_KEY, () => this.refresh())
    },
    /** Другая вкладка могла дописать заявку. */
    refresh() {
      this.items = readStoredArray<RequestLine>(STORAGE_KEY) ?? this.items
    },
    /** false — заявка полна. */
    add(line: RequestLine): boolean {
      this.refresh()
      const known = this.items.find(item => same(item, line))
      if (!known && this.items.length >= MAX_REQUEST_LINES) return false
      if (known) known.quantity += line.quantity
      else this.items.push(line)
      writeJson(STORAGE_KEY, this.items)
      return true
    },
    /**
     * Заявка в том виде, как её правит страница. `known` — что страница видела:
     * строка, добавленная тем временем из каталога в другой вкладке, остаётся.
     */
    replace(items: RequestLine[], known: RequestLine[]) {
      this.refresh()
      const added = this.items.filter(item => ![...known, ...items].some(line => same(line, item)))
      this.items = [...items, ...added]
      writeJson(STORAGE_KEY, this.items)
    },
    clear() {
      this.items = []
      writeJson(STORAGE_KEY, this.items)
    },
  },
})
