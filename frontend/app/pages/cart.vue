<script setup lang="ts">
import { useCartStore } from '~/stores/cart'
import { useWishlistStore } from '~/stores/wishlist'

const cart = useCartStore()
const wishlist = useWishlistStore()
const toast = useAppToast()
const { formatPrice } = useFormatPrice()
const cartValidation = useCartValidation()
const { ensureAuthenticated } = useCheckoutAuth()
const { isAuthenticated } = useAuth()
const { terms } = useOrderTerms()
/** Organisations and ИП only (2026-11-06): their minimum is the only one. */
const belowMinimum = computed(() => !cart.isEmpty && cart.totalPrice < terms.minCompany)

/** The main way to buy: an invoice without an account (owner, 2026-12-24). */
const invoiceOpen = ref(false)
const goingToCheckout = ref(false)

/**
 * Checkout requires an account. The cart is in localStorage, so the detour to
 * the login screen keeps every line — `redirect` brings them back here.
 */
async function goToCheckout() {
  goingToCheckout.value = true
  try {
    if (await ensureAuthenticated('/checkout')) await navigateTo('/checkout')
  } finally {
    goingToCheckout.value = false
  }
}

onMounted(async () => {
  cart.load()
  wishlist.load()
  // Re-price against the API before the customer looks at the total.
  await cartValidation.validate()
})

function moveToWishlist(productId: string) {
  const item = cart.items.find((i) => i.productId === productId)
  if (!item) return
  wishlist.add({
    productId: item.productId,
    slug: item.slug,
    name: item.name,
    image: item.image,
    price: item.price,
    oldPrice: null,
    currency: item.currency,
  })
  cart.remove(productId)
  toast.info('Перенесено в избранное')
}

useHead({
  title: 'Корзина | Gost.by',
  meta: [{ name: 'robots', content: 'noindex,nofollow' }],
})
</script>

<template>
  <div class="cart-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Корзина' }]" />

    <h1>Корзина</h1>

    <ClientOnly>
      <template #fallback>
        <UiSkeleton height="300px" radius="var(--radius-md)" />
      </template>

      <UiEmpty
        v-if="cart.isEmpty"
        icon="cart"
        title="Корзина пуста"
        description="Добавьте товары из каталога — сохранённое здесь не пропадёт при перезагрузке."
      >
        <UiButton to="/catalog">Перейти в каталог</UiButton>
        <UiButton variant="secondary" to="/zayavka">Собрать списком или из Excel</UiButton>
        <UiButton variant="ghost" to="/favorites">Открыть избранное</UiButton>
      </UiEmpty>

      <div v-else class="layout">
        <CartIssues class="issues" />

        <div class="main">
        <section class="items">
          <header class="items-head">
            <span>{{ pluralize(cart.distinctCount, 'position') }} · {{ cart.count }} шт.</span>
            <UiButton variant="ghost" size="sm" @click="cart.clear()">Очистить корзину</UiButton>
          </header>

          <ul class="item-list">
            <li v-for="item in cart.items" :key="item.productId" class="item">
              <NuxtLink :to="`/product/${item.slug}`" class="item-image">
                <img v-if="item.image" :src="mediaSrc(item.image, 120, 2)" :alt="item.name" loading="lazy">
                <ProductScheme v-else-if="productScheme(item.name)" :name="item.name" width="72" height="72" />
                <span v-else class="image-empty" aria-hidden="true" />
              </NuxtLink>

              <div class="item-body">
                <NuxtLink :to="`/product/${item.slug}`" class="item-name">{{ item.name }}</NuxtLink>
                <span v-if="item.sku" class="item-sku">Арт. {{ item.sku }}</span>
                <span class="item-unit">{{ formatPrice(item.price, item.currency) }} / шт.</span>
                <span v-if="item.note" class="item-unit">{{ item.note }}</span>
              </div>

              <UiQuantity
                :model-value="item.quantity"
                size="sm"
                @update:model-value="cart.setQuantity(item.productId, $event)"
              />

              <strong class="item-total">
                {{ formatPrice(item.price * item.quantity, item.currency) }}
              </strong>

              <div class="item-actions">
                <button type="button" @click="moveToWishlist(item.productId)">В избранное</button>
                <button type="button" class="is-danger" @click="cart.remove(item.productId)">
                  Удалить
                </button>
              </div>
            </li>
          </ul>
        </section>

        <StorefrontSendList :items="cart.items" />
        <CartB2bPanel class="b2b" />
        </div>

        <div class="aside">
        <CartOrderSummary title="Итого" total-label="К оплате">
          <UiAlert v-if="belowMinimum" tone="warning">
            Минимальная сумма заказа — {{ formatPrice(terms.minCompany, 'BYN') }}
            по безналичному расчёту.
          </UiAlert>
          <p class="note">
            Доставка: курьер — {{ formatPrice(terms.courier, 'BYN') }}, почта —
            {{ formatPrice(terms.post, 'BYN') }}, самовывоз бесплатно; организациям
            от {{ formatPrice(terms.freeDeliveryCompanyFrom, 'BYN') }} — бесплатно.
          </p>

          <UiButton size="lg" block @click="invoiceOpen = true">Получить счёт на организацию</UiButton>
          <UiButton variant="secondary" block :loading="goingToCheckout" @click="goToCheckout">
            Оформить через кабинет
          </UiButton>
          <StorefrontRetailNote />
          <p class="note auth-note">
            <template v-if="isAuthenticated">
              Корзина сохранена в аккаунте — она откроется и на другом устройстве.
            </template>
            <template v-else>
              Счёт — без регистрации, по УНП. Вход нужен только для оформления через кабинет.
            </template>
          </p>
          <UiButton variant="ghost" block to="/catalog">Продолжить покупки</UiButton>
        </CartOrderSummary>
        </div>
      </div>

      <CartInvoiceRequest v-model:open="invoiceOpen" />
      <CartSuggestions v-if="!cart.isEmpty" />
    </ClientOnly>
  </div>
</template>

<style scoped>
.cart-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.auth-note {
  text-align: center;
}

.layout {
  display: grid;
  align-items: start;
  gap: var(--space-6);
  grid-template-columns: minmax(0, 1fr) 360px;
}

/* Items, then the panel for organisations under them. The panel used to sit
   under the sticky summary in the right-hand column and scrolled up over it,
   the two cards' texts on top of each other. */
.main {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--space-4);
}

/* The summary alone on the right, stretched to the row so it stays in view
   (it is sticky itself) for the whole length of the cart. */
.aside {
  align-self: stretch;
}

/* Warnings span both columns, above the items and the summary. */
.issues {
  grid-column: 1 / -1;
}

/* ---- Items ---- */
.items {
  overflow: hidden;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
}

.items-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3) var(--space-5);
  border-bottom: 1px solid var(--border-subtle);
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.item-list {
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: 0;
  list-style: none;
}

.item {
  display: grid;
  align-items: center;
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--border-subtle);
  gap: var(--space-4);
  grid-template-columns: 72px minmax(0, 1fr) auto auto;
  grid-template-areas:
    'image body qty total'
    'image actions actions actions';
}

.item:last-child {
  border-bottom: 0;
}

.item-image {
  display: block;
  width: 72px;
  height: 72px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  grid-area: image;
}

.item-image img,
.item-image svg {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.image-empty {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
}

.item-body {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  grid-area: body;
}

.item-name {
  color: var(--text-strong);
  font-weight: 600;
}

.item-name:hover {
  color: var(--text-link);
}

.item-sku,
.item-unit {
  color: var(--text-subtle);
  font-size: var(--text-xs);
}

.item :deep(.ui-quantity) {
  grid-area: qty;
}

.item-total {
  color: var(--text-strong);
  font-size: var(--text-md);
  font-variant-numeric: tabular-nums;
  grid-area: total;
  white-space: nowrap;
}

.item-actions {
  display: flex;
  gap: var(--space-4);
  grid-area: actions;
}

.item-actions button {
  color: var(--text-muted);
  font-size: var(--text-xs);
}

.item-actions button:hover {
  color: var(--text-link);
}

.item-actions .is-danger:hover {
  color: var(--danger);
}

.note {
  color: var(--text-subtle);
  font-size: var(--text-xs);
}

@media (max-width: 1000px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }

  /* One column: items, the total, then the panel for organisations. */
  .main {
    display: contents;
  }

  .b2b {
    order: 1;
  }
}

@media (max-width: 640px) {
  .item {
    grid-template-columns: 60px minmax(0, 1fr);
    grid-template-areas:
      'image body'
      'image qty'
      'total total'
      'actions actions';
  }

  .item-image {
    width: 60px;
    height: 60px;
  }

  .item-total {
    text-align: right;
  }
}
</style>
