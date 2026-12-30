import type { UpsellSource } from '~/types/api'
import { CART_FULL, useCartStore, type CartItem } from '~/stores/cart'
import { normalizeCurrency } from '~/composables/useFormatPrice'
import { useWishlistStore } from '~/stores/wishlist'
import { useCompareStore, COMPARE_LIMIT } from '~/stores/compare'

/** The product shape the storefront cards and detail page share. */
export interface CatalogProduct {
  id: string
  slug: string
  name: string
  sku?: string | null
  priceValue?: number | null
  oldPrice?: number | null
  priceCurrency?: string | null
  stockStatus?: string | null
  ratingAvg?: number | null
  ratingCount?: number | null
  brand?: { id?: string, name: string, slug?: string } | null
  category?: { id?: string, name: string, slug?: string } | null
  images?: Array<{ url: string, alt?: string | null }>
  productSpecs?: Array<{ name: string, value: string }>
  stockQuantity?: number | null
  /** Условие цены: «при общем объёме резцов от 100 штук любых». */
  orderNote?: string | null
  /** Offer count as the product *list* returns it. */
  offerCount?: number
  /** Offer summary as the product *detail* endpoint returns it. */
  offers?: { count: number, inStockCount: number }
}

/**
 * A product as a favourites / comparison entry — the fields both lists keep.
 * Prices may be missing: a list remembers a product even when it cannot be bought.
 */
export function toListEntry(product: CatalogProduct) {
  return {
    productId: product.id,
    slug: product.slug,
    name: product.name,
    image: product.images?.[0]?.url ?? null,
    price: product.priceValue ?? null,
    oldPrice: product.oldPrice ?? null,
    currency: normalizeCurrency(product.priceCurrency),
  }
}

/**
 * A product as a cart line, or null when it has no price to sell at — the
 * cart (and POST /orders) never takes an unpriced item.
 */
export function toCartLine(
  product: Pick<CatalogProduct, 'id' | 'slug' | 'name' | 'sku' | 'priceValue' | 'priceCurrency' | 'images' | 'orderNote'>
): Omit<CartItem, 'quantity'> | null {
  if (product.priceValue == null || product.priceValue <= 0) return null
  return {
    productId: product.id,
    slug: product.slug,
    name: product.name,
    sku: product.sku ?? null,
    image: product.images?.[0]?.url ?? null,
    price: product.priceValue,
    note: product.orderNote ?? null,
    currency: normalizeCurrency(product.priceCurrency),
  }
}

/**
 * Cart / wishlist / compare actions plus the derived display state every
 * product surface needs. Keeps toast wording consistent across the storefront.
 */
export function useProductActions(product: MaybeRefOrGetter<CatalogProduct>) {
  const cart = useCartStore()
  const wishlist = useWishlistStore()
  const compare = useCompareStore()
  const toast = useAppToast()

  const item = computed(() => toValue(product))
  const image = computed(() => item.value.images?.[0]?.url ?? null)
  const currency = computed(() => normalizeCurrency(item.value.priceCurrency))

  const canBuy = computed(
    () => item.value.priceValue != null && item.value.priceValue > 0
  )
  const hasDiscount = computed(
    () =>
      item.value.oldPrice != null &&
      item.value.priceValue != null &&
      item.value.oldPrice > item.value.priceValue
  )
  const discountPercent = computed(() =>
    hasDiscount.value
      ? Math.round((1 - item.value.priceValue! / item.value.oldPrice!) * 100)
      : 0
  )
  const inStock = computed(() => item.value.stockStatus === 'in_stock')

  /**
   * Availability with a number when we know one — "В наличии 7 шт." answers the
   * question a bare "В наличии" leaves open, which is what buyers actually
   * check before adding to cart. The number comes from the Excel price list
   * (the owner wants its free stock shown in full) or from an admin; that list
   * counts a multi-pack in packs.
   */
  const availabilityLabel = computed(() => {
    const quantity = item.value.stockQuantity
    if (item.value.stockStatus === 'in_stock') {
      if (quantity != null && quantity > 0) {
        const unit = /\(упаковка/i.test(item.value.name) ? 'уп.' : 'шт.'
        return `В наличии ${quantity} ${unit}`
      }
      return 'В наличии'
    }
    if (item.value.stockStatus === 'out_of_stock') return 'Под заказ'
    return 'Уточняйте наличие'
  })

  /**
   * Several suppliers carry this item, so the shown price is the best of them —
   * rendered as "от X", the convention Belarusian catalogues use.
   */
  // The list and detail endpoints report this differently; accept both so the
  // card and the product page agree.
  const offerCount = computed(
    () => item.value.offerCount ?? item.value.offers?.count ?? 0
  )
  const hasMultipleOffers = computed(() => offerCount.value > 1)

  const isFavourite = computed(() => wishlist.has(item.value.id))
  const isComparing = computed(() => compare.has(item.value.id))
  const inCart = computed(() => cart.items.some((i) => i.productId === item.value.id))

  /** `upsellSource`: the recommendation block the click came from. */
  function addToCart(quantity = 1, upsellSource?: UpsellSource) {
    const line = toCartLine(item.value)
    if (!line) return
    // '' marks «added on its own»: a later add from a block keeps it that way.
    if (cart.add({ ...line, upsellSource: upsellSource ?? '' }, quantity)) toast.success(`«${item.value.name}» в корзине`)
    else toast.warning(CART_FULL)
  }

  function toggleWishlist() {
    const added = wishlist.toggle(toListEntry(item.value))
    toast.push(added ? 'Добавлено в избранное' : 'Удалено из избранного', {
      tone: added ? 'success' : 'info',
    })
  }

  function toggleCompare() {
    const result = compare.toggle({
      ...toListEntry(item.value),
      categorySlug: item.value.category?.slug ?? null,
      categoryName: item.value.category?.name ?? null,
    })

    if (result === 'full') {
      toast.warning(`Можно сравнивать не больше ${COMPARE_LIMIT} товаров`)
    } else {
      toast.push(
        result === 'added' ? 'Добавлено к сравнению' : 'Убрано из сравнения',
        { tone: result === 'added' ? 'success' : 'info' }
      )
    }
  }

  return {
    image,
    currency,
    canBuy,
    inStock,
    availabilityLabel,
    offerCount,
    hasMultipleOffers,
    hasDiscount,
    discountPercent,
    isFavourite,
    isComparing,
    inCart,
    addToCart,
    toggleWishlist,
    toggleCompare,
  }
}

/**
 * Cuts a `GET /products` row down to what a product card renders.
 *
 * The list endpoint returns every column of the product plus the whole brand
 * and category rows (descriptions, SEO fields), every image and every spec —
 * and whatever `useAsyncData` returns is serialised into `__NUXT_DATA__` of
 * the cached HTML. Pages that only render cards (the home rails) pass their
 * rows through this in `transform`. Four specs survive: the list row shows
 * four, the card three. Keep it in step with `CatalogProduct`'s
 * consumers: the card, `useProductActions` and the cart/wishlist/compare
 * entries built from it.
 */
export function toCardProduct(product: CatalogProduct): CatalogProduct {
  const relation = (value?: { id?: string, name: string, slug?: string } | null) =>
    value ? { id: value.id, name: value.name, slug: value.slug } : null
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    sku: product.sku ?? null,
    priceValue: product.priceValue ?? null,
    oldPrice: product.oldPrice ?? null,
    priceCurrency: product.priceCurrency ?? null,
    stockStatus: product.stockStatus ?? null,
    stockQuantity: product.stockQuantity ?? null,
    orderNote: product.orderNote ?? null,
    ratingAvg: product.ratingAvg ?? null,
    ratingCount: product.ratingCount ?? null,
    brand: relation(product.brand),
    category: relation(product.category),
    images: (product.images ?? []).slice(0, 1).map(image => ({ url: image.url, alt: image.alt ?? null })),
    productSpecs: (product.productSpecs ?? []).slice(0, 4).map(spec => ({ name: spec.name, value: spec.value })),
    offerCount: product.offerCount,
    offers: product.offers,
  }
}
