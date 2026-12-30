import { cartProducts, ecommerce, reachGoal } from '~/utils/metrika'
import { useCartStore } from '~/stores/cart'
import { knownUpsellSource, type DeliveryMethod, type Order } from '~/types/api'

export type OrderDetails = {
  customerName: string
  customerPhone: string
  customerEmail?: string
  comment?: string
  deliveryMethod: DeliveryMethod
  deliveryAddress?: string
  payerName: string
  payerTaxId: string
}

/**
 * Отправка корзины заказом — общая для оформления и «Счёта без регистрации».
 * `false` — цены изменились (409): корзина уже перечитана, покупатель должен
 * подтвердить новую сумму. Остальные отказы — исключение.
 */
export function usePlaceOrder() {
  const cart = useCartStore()
  const promo = usePromoCode()
  const cartValidation = useCartValidation()
  const { user, authFetch } = useAuth()

  return async function placeOrder(details: OrderDetails, onPlaced: () => void): Promise<boolean> {
    // Пока ответ идёт, корзину могут пополнить из другой вкладки.
    const items = cart.items.map(item => ({ ...item }))
    const total = cart.totalPrice
    const lines = items.map(item => `${item.productId}:${item.quantity}`).join(',')
    let order: Pick<Order, 'id'>
    try {
      order = await authFetch<Pick<Order, 'id'>>('/orders', {
        method: 'POST',
        body: {
          ...details,
          items: items.map(item => ({
            productId: item.productId,
            quantity: item.quantity,
            upsellSource: knownUpsellSource(item.upsellSource),
          })),
          paymentMethod: 'INVOICE',
          promoCode: promo.appliedCode.value || undefined,
          attribution: getAttribution(),
          // Same key on a retry → the order already created, not a second one.
          idempotencyKey: checkoutAttemptKey(`${user.value?.id ?? 'guest'}|${lines}`),
          // Lets the API refuse the order rather than charge a total the
          // customer never saw.
          expectedItemsTotal: total,
        },
      })
    } catch (error) {
      if ((error as { data?: { code?: string } }).data?.code !== 'CART_PRICE_CHANGED') throw error
      // Re-validate so the warning block shows exactly what changed.
      await cartValidation.validate()
      return false
    }
    onPlaced()
    reachGoal('order', { order_price: total, currency: 'BYN' })
    reachGoal('order_invoice', { order_price: total, currency: 'BYN' })
    ecommerce('purchase', cartProducts(items), order.id)
    cart.removeOrdered(items)
    promo.clear()
    // The id never enters the URL — analytics records URLs (utils/private-query.ts).
    finishCheckoutAttempt()
    stashPrivateParam('/checkout/success', 'id', order.id)
    await navigateTo('/checkout/success')
    return true
  }
}
