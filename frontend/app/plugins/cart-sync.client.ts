import { CART_FULL, useCartStore } from '~/stores/cart'
import { parseEntries, rebaseEdits } from '~/utils/rebase-edits'

/**
 * Restores the cart from localStorage and, for a signed-in account, keeps the
 * stored copy in step (see `utils/server-mirror.ts`). A product in both carts
 * keeps the larger quantity — the server does the merge, so two tabs cannot
 * double a line.
 */
export default defineNuxtPlugin(() => {
  const cart = useCartStore()
  const { mergeLocal, replace, fetchStored } = useServerCart()
  const toast = useAppToast()

  const key = () => cart.items.map(item => `${item.productId}:${item.quantity}`).join(',')

  mirrorToAccount({
    name: 'cart',
    load: () => cart.load(),
    fetch: fetchStored,
    reset: () => cart.clear(),
    key,
    payload: () =>
      cart.items.map(item => ({ productId: item.productId, quantity: item.quantity })),
    merge: mergeLocal,
    replace,
    rebase: (base, stored) => {
      const server = new Map(stored.items.map(line => [line.productId, line.quantity]))
      return [...rebaseEdits(parseEntries(base), parseEntries(key()), server)]
        .map(([productId, quantity]) => ({ productId, quantity }))
    },
    apply(server) {
      cart.applyServerCart(
        server.items.map(line => ({
          productId: line.productId,
          slug: line.slug,
          name: line.name,
          sku: line.sku,
          image: line.image,
          note: line.note,
          // A line with no price is kept at 0 and flagged by the cart screen's
          // own validation, same as any other stale line.
          price: line.price ?? 0,
          currency: line.currency,
          quantity: line.quantity,
        }))
      )
      const unavailable = server.dropped.filter(line => line.reason === 'unavailable')
      if (unavailable.length) {
        toast.warning(
          unavailable.length === 1
            ? `Товар «${unavailable[0]?.name || 'без названия'}» больше не доступен и убран из корзины`
            : `${unavailable.length} товаров больше не доступны и убраны из корзины`
        )
      }
      const overLimit = server.dropped.length - unavailable.length
      if (overLimit) toast.warning(`${CART_FULL}. Не поместилось: ${overLimit}`)
    },
  })
})
