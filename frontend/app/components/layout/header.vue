<script setup lang="ts">
import { useCartStore } from '~/stores/cart'
import { useWishlistStore } from '~/stores/wishlist'
import { useCompareStore } from '~/stores/compare'
import { company } from '~/data/company'
import type { HeaderCategoryLink } from '~/composables/useStorefrontPicks'

type SuggestProduct = {
  id: string
  name: string
  slug: string
  sku?: string | null
  priceValue?: number | null
  priceCurrency?: string | null
  image?: string | null
}
type SuggestLink = { id: string, name: string, slug: string }
type SuggestResponse = {
  products: SuggestProduct[]
  categories: SuggestLink[]
  brands: SuggestLink[]
}

const NAV_CATEGORY_LIMIT = 7

const route = useRoute()
const { apiBase } = useSite()

const cart = useCartStore()
const wishlist = useWishlistStore()
const compare = useCompareStore()
// Accounts are optional on the storefront: guests still check out. The header
// only shows who is signed in — and, for an ADMIN, the way into /admin.
const { user, canUseAdmin, isAuthenticated } = useAuth()
const { formatPrice } = useFormatPrice()

// Two small SSR fetches, started together.
const [{ data: tree }, { data: curatedStrip }] = await Promise.all([
  useCategoryTree(),
  useHeaderCategories(),
])
// The menu's subcategories are not in the SSR payload (see useCategoryTree):
// they load once the page is idle, or sooner on any sign of intent.
const { tree: menuTree, load: loadMenu } = useCategoryMenu()
onNuxtReady(loadMenu)

const topCategories = computed(() => (tree.value || []).slice(0, NAV_CATEGORY_LIMIT))

/**
 * The strip under the header: the admin's list from `/admin/storefront` when
 * there is one (any level, own order, some highlighted), otherwise the first
 * root categories as before.
 */
const stripCategories = computed<HeaderCategoryLink[]>(() =>
  curatedStrip.value?.length
    ? curatedStrip.value
    : topCategories.value.map(({ id, name, slug }) => ({ id, name, slug, highlight: false }))
)
const stripHasMore = computed(() =>
  Boolean(curatedStrip.value?.length) || (tree.value || []).length > topCategories.value.length
)

const navLinks = [
  { label: 'Каталог', to: '/catalog' },
  { label: 'Заявка списком', to: '/zayavka' },
  { label: 'Акции', to: '/sales' },
  { label: 'Бренды', to: '/brand' },
  { label: 'Справочник', to: '/spravochnik' },
  { label: 'Статьи', to: '/stati' },
  { label: 'Мастерская', to: '/masterskaya' },
  { label: 'Организациям', to: '/organizaciyam' },
  { label: 'Доставка', to: '/delivery' },
  { label: 'Контакты', to: '/contacts' },
]

/**
 * The guest lists start empty on the server and during hydration (the stores
 * load from localStorage in `onNuxtReady`), so their counters need no
 * <ClientOnly>: both renders agree, and the badge appears on the next tick.
 */
const listActions = computed(() => [
  { to: '/compare', label: 'Сравнение', icon: 'compare' as const, count: compare.count },
  { to: '/favorites', label: 'Избранное', icon: 'heart' as const, count: wishlist.count },
])

/* ---- Search + live suggestions ---------------------------------------- */
/**
 * The box shows a query only where its results are on screen: the
 * catalogue's `?search=` is the box's text (a shared /catalog?search=дрель
 * opens with the word in it — set on the server too, so it is there in the
 * first paint). Any other page clears it: a query left in the box after the
 * visitor had moved on to a product or the home page read as if a search
 * were still applied (owner, 2026-11-06). «Назад» to the results brings the
 * word back with them.
 */
function routeSearch(): string {
  const onCatalog = route.path === '/catalog' || route.path.startsWith('/catalog/')
  const value = route.query.search
  return onCatalog && typeof value === 'string' ? value : ''
}
const search = ref(routeSearch())
/** The box was filled from the address, not typed: no suggestions panel. */
let fromRoute = false
watch(() => [route.path, route.query.search], () => {
  const value = routeSearch()
  if (value === search.value) return
  fromRoute = true
  search.value = value
})
const suggest = ref<SuggestResponse | null>(null)
const suggestOpen = ref(false)
/** A request is in flight: the panel shows a skeleton, or dims the last answer. */
const suggestLoading = ref(false)
/** The query the panel's content answers — «ничего не найдено по …». */
const suggestQuery = ref('')
const searchForm = ref<HTMLElement | null>(null)
let suggestTimer: ReturnType<typeof setTimeout> | undefined
let suggestAbort: AbortController | undefined

const hasSuggestions = computed(() =>
  Boolean(
    suggest.value
    && (suggest.value.products.length
      || suggest.value.categories.length
      || suggest.value.brands.length)
  )
)

function closeSuggest() {
  suggestOpen.value = false
}

const searchLog = useSearchLog()

/** A product picked from the dropdown: a click in the search journal. */
function onSuggestPick(productId: string, index: number) {
  searchLog.logClick(suggestQuery.value || search.value, productId, index + 1, 'suggest')
  closeSuggest()
}

function submitSearch() {
  const query = search.value.trim()
  closeSuggest()
  navigateTo({ path: '/catalog', query: query ? { search: query } : undefined })
}

/**
 * The panel opens as soon as there is something to search for — with a
 * skeleton the first time, and with the previous answer dimmed while a
 * refined query loads — instead of popping up whole once the API answers.
 * A newer keystroke aborts the older request.
 */
watch(search, (value) => {
  if (suggestTimer) clearTimeout(suggestTimer)
  const query = value.trim()
  if (fromRoute) {
    fromRoute = false
    suggestAbort?.abort()
    suggestOpen.value = false
    suggestLoading.value = false
    return
  }
  if (query.length < 2) {
    suggestAbort?.abort()
    suggest.value = null
    suggestOpen.value = false
    suggestLoading.value = false
    return
  }
  suggestLoading.value = true
  suggestOpen.value = true
  suggestTimer = setTimeout(async () => {
    suggestAbort?.abort()
    const controller = new AbortController()
    suggestAbort = controller
    try {
      const result = await $fetch<SuggestResponse>(
        `${apiBase}/products/suggest`,
        { params: { q: query }, signal: controller.signal }
      )
      // The response may be stale if the user kept typing.
      if (search.value.trim() === query) {
        suggest.value = result
        suggestQuery.value = query
      }
    } catch {
      if (controller.signal.aborted) return
      suggest.value = null
      suggestQuery.value = query
    } finally {
      if (suggestAbort === controller) suggestLoading.value = false
    }
  }, 250)
})

/* ---- Menus ------------------------------------------------------------- */
const mobileNavOpen = ref(false)
watch(mobileNavOpen, (open) => {
  if (open) loadMenu()
})
const catalogOpen = ref(false)
const catalogTrigger = ref<{ $el?: HTMLElement } | null>(null)
const megaInner = ref<HTMLElement | null>(null)

/**
 * The catalogue menu shows one root's subcategories at a time instead of
 * printing every root with six of its children: with ~20 roots that grid ran
 * off the bottom of the screen, and the six children it did show were an
 * arbitrary slice. Hovering or tabbing a root swaps the panel, so every
 * subcategory is reachable without leaving the menu.
 */
const activeRootId = ref<string | null>(null)
const activeRoot = computed(() => {
  const roots = menuTree.value
  return roots.find(node => node.id === activeRootId.value) || roots[0] || null
})

/** How many subcategories the panel lists before linking to the rest. */
const MEGA_CHILD_LIMIT = 14

const megaChildren = computed(() => (activeRoot.value?.children || []).slice(0, MEGA_CHILD_LIMIT))
const megaChildrenRest = computed(
  () => Math.max(0, (activeRoot.value?.children.length || 0) - MEGA_CHILD_LIMIT)
)

function toggleCatalog() {
  catalogOpen.value = !catalogOpen.value
  if (catalogOpen.value) {
    loadMenu()
    activeRootId.value = menuTree.value[0]?.id ?? null
  }
}

/** Mobile menu: categories drill down in place rather than scrolling flat. */
const expandedMobile = ref<Set<string>>(new Set())
function toggleMobileCategory(id: string) {
  const next = new Set(expandedMobile.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedMobile.value = next
}

const {
  menuOpen: shareMenu,
  share,
  copyLink,
  channels: shareChannels,
  close: closeShare,
} = useShare()
const shareBox = ref<HTMLElement | null>(null)

// Any navigation closes whatever is open.
watch(() => route.fullPath, () => {
  closeShare()
  mobileNavOpen.value = false
  catalogOpen.value = false
  expandedMobile.value = new Set()
  closeSuggest()
})

/** A click outside closes the search suggestions and the catalogue menu. */
function onDocumentClick(event: MouseEvent) {
  const target = event.target as Node
  if (shareBox.value && !shareBox.value.contains(target)) closeShare()
  if (searchForm.value && !searchForm.value.contains(target)) closeSuggest()
  // The trigger toggles the menu itself; counting it as "outside" would
  // reopen-then-close it on the same click.
  if (
    catalogOpen.value
    && !megaInner.value?.contains(target)
    && !catalogTrigger.value?.$el?.contains(target)
  ) {
    catalogOpen.value = false
  }
}

// Escape closes whatever floats over the page — the catalogue menu covers it,
// so a keyboard user needs a way out that isn't "find the trigger again".
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  catalogOpen.value = false
  closeSuggest()
  closeShare()
}

/* ---- Compact header ----------------------------------------------------
 * The header is sticky, and at full height it keeps three rows on screen for
 * the whole page. Past the fold only the working row is worth that space:
 * logo, «Каталог», search and the account/cart actions. The promo strip and
 * the category row fold away and come back at the top of the page.
 *
 * Two thresholds rather than one: collapsing shortens the document, and a
 * single threshold sitting exactly at the boundary flips back and forth as a
 * result. 140 down / 60 up is wider than anything the collapse itself can
 * shift.
 */
const COMPACT_FROM = 140
const COMPACT_UNTIL = 60
const compact = ref(false)
let scrollQueued = false

function syncCompact() {
  const offset = window.scrollY
  if (compact.value) {
    if (offset < COMPACT_UNTIL) compact.value = false
  } else if (offset > COMPACT_FROM) {
    compact.value = true
  }
}

function onScroll() {
  if (scrollQueued) return
  scrollQueued = true
  requestAnimationFrame(() => {
    scrollQueued = false
    syncCompact()
  })
}

onMounted(() => {
  // A reload halfway down a product page must not start expanded and then
  // jump on the first wheel tick.
  syncCompact()
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
  if (suggestTimer) clearTimeout(suggestTimer)
})
</script>

<template>
  <header class="site-header" :class="{ 'is-compact': compact }">
    <div class="topbar">
      <div class="container topbar-inner">
        <span class="topbar-note">Каталог инструмента от первого импортера в РБ — обновляется ежедневно</span>
        <div class="topbar-links">
          <a :href="company.phoneHref" class="phone">{{ company.phone }}</a>
          <NuxtLink to="/zayavka">Заявка списком</NuxtLink>
          <NuxtLink to="/spravochnik">Справочник</NuxtLink>
          <NuxtLink to="/stati">Статьи</NuxtLink>
          <NuxtLink to="/masterskaya">Мастерская</NuxtLink>
          <NuxtLink to="/delivery">Доставка и оплата</NuxtLink>
          <NuxtLink to="/contacts">Контакты</NuxtLink>
          <!-- The session is an HttpOnly cookie SSR never sees, so this can
               only be decided on the client. -->
          <ClientOnly>
            <NuxtLink v-if="canUseAdmin" to="/admin" class="admin-link">Админка</NuxtLink>
          </ClientOnly>
        </div>
      </div>
    </div>

    <div class="mainbar">
      <div class="container mainbar-inner">
        <button
          type="button"
          class="burger"
          aria-label="Меню"
          :aria-expanded="mobileNavOpen"
          @click="mobileNavOpen = true"
        >
          <UiIcon name="menu" :size="22" :stroke-width="1.8" />
        </button>

        <NuxtLink to="/" class="logo" aria-label="Gost.by — на главную">
          <BrandLogo />
        </NuxtLink>

        <UiButton
          ref="catalogTrigger"
          class="catalog-trigger"
          variant="primary"
          :aria-expanded="catalogOpen"
          @pointerenter="loadMenu"
          @focus="loadMenu"
          @click="toggleCatalog"
        >
          <template #leading>
            <UiIcon name="menu" :size="18" :stroke-width="2" />
          </template>
          Каталог
        </UiButton>

        <div ref="searchForm" class="search">
          <form role="search" @submit.prevent="submitSearch">
            <UiInput
              v-model="search"
              type="search"
              placeholder="Поиск по названию, бренду или артикулу"
              size="lg"
              aria-label="Поиск по каталогу"
              @focus="suggestOpen = search.trim().length >= 2"
            >
              <template #leading>
                <span v-if="suggestLoading" class="search-spinner" role="status" aria-label="Ищем" />
                <UiIcon v-else name="search" :size="18" :stroke-width="1.8" />
              </template>
              <template #trailing>
                <button type="submit" class="search-submit">Найти</button>
              </template>
            </UiInput>
          </form>

          <Transition name="suggest-pop">
            <div
              v-if="suggestOpen"
              class="suggest u-scroll u-scroll--fade"
              :class="{ 'is-refreshing': suggestLoading && hasSuggestions }"
              :aria-busy="suggestLoading"
            >
              <span v-if="suggestLoading" class="suggest-progress" aria-hidden="true" />

              <!-- First answer still on its way: the shape of one, not a blank. -->
              <div v-if="suggestLoading && !hasSuggestions" class="suggest-skeleton">
                <p class="suggest-title">Ищем…</p>
                <div v-for="i in 3" :key="i" class="suggest-product is-skeleton">
                  <UiSkeleton width="44px" height="44px" radius="var(--radius-xs)" />
                  <span class="suggest-body">
                    <UiSkeleton :width="`${90 - i * 15}%`" height="14px" />
                    <UiSkeleton width="35%" height="11px" />
                  </span>
                  <UiSkeleton width="64px" height="14px" />
                </div>
              </div>

              <div v-else-if="!hasSuggestions" class="suggest-empty">
                <p>По запросу «{{ suggestQuery }}» ничего не нашлось.</p>
                <p class="suggest-empty-hint">Проверьте написание или поищите по артикулу или штрихкоду.</p>
              </div>

              <template v-else>
              <div v-if="suggest?.products.length" class="suggest-group">
                <p class="suggest-title">Товары</p>
                <NuxtLink
                  v-for="(item, index) in suggest.products"
                  :key="item.id"
                  :to="`/product/${item.slug}`"
                  class="suggest-product"
                  :style="{ '--stagger': index }"
                  @click="onSuggestPick(item.id, index)"
                >
                  <img v-if="item.image" :src="mediaSrc(item.image, 40, 2)" :alt="item.name" loading="lazy">
                  <span v-else class="suggest-thumb" aria-hidden="true" />
                  <span class="suggest-body">
                    <span class="suggest-name">{{ item.name }}</span>
                    <span v-if="item.sku" class="suggest-sku">Арт. {{ item.sku }}</span>
                  </span>
                  <span class="suggest-price">
                    {{ formatPrice(item.priceValue, item.priceCurrency) }}
                  </span>
                </NuxtLink>
              </div>

              <div v-if="suggest?.categories.length" class="suggest-group">
                <p class="suggest-title">Категории</p>
                <div class="suggest-chips">
                  <NuxtLink
                    v-for="item in suggest.categories"
                    :key="item.id"
                    :to="`/catalog/${item.slug}`"
                    @click="closeSuggest"
                  >
                    {{ item.name }}
                  </NuxtLink>
                </div>
              </div>

              <div v-if="suggest?.brands.length" class="suggest-group">
                <p class="suggest-title">Бренды</p>
                <div class="suggest-chips">
                  <NuxtLink
                    v-for="item in suggest.brands"
                    :key="item.id"
                    :to="`/brand/${item.slug}`"
                    @click="closeSuggest"
                  >
                    {{ item.name }}
                  </NuxtLink>
                </div>
              </div>

              <button type="button" class="suggest-all" @click="submitSearch">
                Показать все результаты
              </button>
              </template>
            </div>
          </Transition>
        </div>

        <nav class="actions" aria-label="Аккаунт, избранное, сравнение и корзина">
          <!-- «Поделиться» on every page: the system sheet on a phone, a menu
               of messengers on a computer (composables/useShare.ts). -->
          <div ref="shareBox" class="share-box">
            <button
              type="button"
              class="action"
              :class="{ 'is-active': shareMenu }"
              aria-label="Поделиться"
              title="Поделиться ссылкой на эту страницу"
              aria-haspopup="menu"
              :aria-expanded="shareMenu"
              @click="share"
            >
              <UiIcon name="share" />
              <span class="action-label">Поделиться</span>
            </button>
            <div v-if="shareMenu" class="share-menu" role="menu">
              <a
                v-for="channel in shareChannels"
                :key="channel.id"
                :href="channel.href"
                target="_blank"
                rel="noopener"
                role="menuitem"
                class="share-item"
                @click="closeShare"
              >
                {{ channel.label }}
              </a>
              <button type="button" role="menuitem" class="share-item is-copy" @click="copyLink">
                <UiIcon name="copy" :size="16" />
                Скопировать ссылку
              </button>
              <p class="share-hint">Instagram и другие — вставьте скопированную ссылку</p>
            </div>
          </div>

          <!-- The server renders the guest link in its place: an empty slot
               that fills in after hydration pushed the icons onto another
               row on phones (CLS 0.25 on the home page). -->
          <ClientOnly>
            <NuxtLink
              :to="isAuthenticated ? '/account' : '/login'"
              class="action is-account-action"
              :class="{ 'is-active': isAuthenticated }"
            >
              <UiIcon name="user" />
              <span class="action-label is-account">
                {{ isAuthenticated ? (user?.name || user?.login) : 'Войти' }}
              </span>
            </NuxtLink>
            <template #fallback>
              <NuxtLink to="/login" class="action is-account-action">
                <UiIcon name="user" />
                <span class="action-label is-account">Войти</span>
              </NuxtLink>
            </template>
          </ClientOnly>

          <NuxtLink
            v-for="action in listActions"
            :key="action.to"
            :to="action.to"
            class="action"
            :class="{ 'is-active': action.count }"
          >
            <UiIcon :name="action.icon" />
            <span class="action-label">{{ action.label }}</span>
            <span v-if="action.count" class="counter">{{ action.count }}</span>
          </NuxtLink>

          <NuxtLink to="/cart" class="action" :class="{ 'is-active': cart.count }">
            <UiIcon name="cart" />
            <span class="action-label">
              {{ cart.count ? formatPrice(cart.totalPrice, cart.currency) : 'Корзина' }}
            </span>
            <span v-if="cart.count" class="counter">{{ cart.count }}</span>
          </NuxtLink>
        </nav>
      </div>
    </div>

    <nav class="navbar" aria-label="Основная навигация">
      <UiScroller class="container navbar-inner" label="Категории каталога">
        <NuxtLink
          v-for="category in stripCategories"
          :key="category.id"
          :to="`/catalog/${category.slug}`"
          class="nav-link"
          :class="{ 'is-accent': category.highlight }"
        >
          {{ category.name }}
        </NuxtLink>
        <NuxtLink v-if="stripHasMore" to="/catalog" class="nav-link is-more">
          Все категории
        </NuxtLink>
        <NuxtLink to="/sales" class="nav-link is-sale">Акции</NuxtLink>
      </UiScroller>
    </nav>

    <!-- Catalog mega menu: roots on the left, the selected root's
         subcategories on the right. -->
    <Transition name="fade">
      <div v-if="catalogOpen" class="mega">
        <div ref="megaInner" class="container mega-inner">
          <div v-if="!menuTree.length" class="mega-empty">
            Каталог пока пуст.
          </div>

          <template v-else>
            <nav class="mega-roots u-scroll u-scroll--fade" aria-label="Категории каталога">
              <NuxtLink
                v-for="category in menuTree"
                :key="category.id"
                :to="`/catalog/${category.slug}`"
                class="mega-root"
                :class="{ 'is-active': activeRoot?.id === category.id }"
                @mouseenter="activeRootId = category.id"
                @focus="activeRootId = category.id"
              >
                <span class="mega-root-name">{{ category.name }}</span>
                <span class="mega-root-count">{{ category.productCount }}</span>
              </NuxtLink>
            </nav>

            <div v-if="activeRoot" class="mega-panel u-scroll u-scroll--fade">
              <NuxtLink :to="`/catalog/${activeRoot.slug}`" class="mega-panel-head">
                <strong>{{ activeRoot.name }}</strong>
                <span>{{ pluralize(activeRoot.productCount, 'product') }} →</span>
              </NuxtLink>

              <div v-if="megaChildren.length" class="mega-children">
                <NuxtLink
                  v-for="child in megaChildren"
                  :key="child.id"
                  :to="`/catalog/${child.slug}`"
                  class="mega-child"
                >
                  <span>{{ child.name }}</span>
                  <small>{{ child.productCount }}</small>
                </NuxtLink>
              </div>
              <p v-else class="mega-note">
                Подкатегорий нет — все товары на странице категории.
              </p>

              <NuxtLink
                v-if="megaChildrenRest"
                :to="`/catalog/${activeRoot.slug}`"
                class="mega-rest"
              >
                Ещё {{ pluralize(megaChildrenRest, 'subcategory') }} →
              </NuxtLink>
            </div>
          </template>
        </div>
      </div>
    </Transition>

    <!-- Mobile navigation -->
    <UiDrawer v-model:open="mobileNavOpen" title="Меню">
      <div class="mobile-nav">
        <NuxtLink v-for="link in navLinks" :key="link.to" :to="link.to" class="mobile-link">
          {{ link.label }}
        </NuxtLink>

        <ClientOnly>
          <NuxtLink :to="isAuthenticated ? '/account' : '/login'" class="mobile-link">
            {{ isAuthenticated ? 'Личный кабинет' : 'Вход и регистрация' }}
          </NuxtLink>
          <NuxtLink v-if="canUseAdmin" to="/admin" class="mobile-link">Админка</NuxtLink>
        </ClientOnly>

        <p class="mobile-heading">Категории</p>
        <div v-for="category in menuTree" :key="category.id" class="mobile-category">
          <div class="mobile-category-row">
            <NuxtLink :to="`/catalog/${category.slug}`" class="mobile-link is-sub">
              {{ category.name }}
              <span>{{ category.productCount }}</span>
            </NuxtLink>
            <button
              v-if="category.children.length"
              type="button"
              class="mobile-expand"
              :aria-expanded="expandedMobile.has(category.id)"
              :aria-label="`Подкатегории: ${category.name}`"
              @click="toggleMobileCategory(category.id)"
            >
              <UiIcon
                name="chevron-down"
                :stroke-width="1.8"
                :class="{ 'is-open': expandedMobile.has(category.id) }"
              />
            </button>
          </div>

          <div v-if="expandedMobile.has(category.id)" class="mobile-children">
            <NuxtLink
              v-for="child in category.children"
              :key="child.id"
              :to="`/catalog/${child.slug}`"
              class="mobile-link is-child"
            >
              {{ child.name }}
              <span>{{ child.productCount }}</span>
            </NuxtLink>
          </div>
        </div>

        <a :href="company.phoneHref" class="mobile-phone">{{ company.phone }}</a>
      </div>
    </UiDrawer>
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  z-index: var(--z-header);
  top: 0;
  background: var(--surface-card);
  border-bottom: 1px solid var(--border-subtle);
  transition: box-shadow var(--duration-base) var(--ease-out);
}

/* Scrolled state: the folded rows are gone, so the header needs an edge of
   its own against the content sliding under it. */
.site-header.is-compact {
  box-shadow: var(--shadow-md);
}

/* The two collapsible rows. `max-height` is the only property that animates a
   row of unknown height; the values are generous caps, not real heights. */
.topbar,
.navbar {
  overflow: hidden;
  max-height: 80px;
  transition:
    max-height var(--duration-base) var(--ease-out),
    opacity var(--duration-fast) var(--ease-out),
    visibility 0s;
}

.is-compact .topbar,
.is-compact .navbar {
  max-height: 0;
  border-width: 0;
  opacity: 0;
  /* A folded row is still in the DOM — `visibility` keeps it out of the tab
     order and away from the pointer, switched only once the row has finished
     folding so the fold itself still animates. */
  visibility: hidden;
  pointer-events: none;
  transition:
    max-height var(--duration-base) var(--ease-out),
    opacity var(--duration-fast) var(--ease-out),
    visibility 0s linear var(--duration-base);
}

/* ---- Top bar ---- */
.topbar {
  border-bottom: 1px solid var(--border-subtle);
  background: var(--surface-sunken);
  font-size: var(--text-xs);
}

.topbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 34px;
  gap: var(--space-4);
}

.topbar-note {
  color: var(--text-muted);
}

.topbar-links {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  color: var(--text-muted);
}

.topbar-links a:hover {
  color: var(--text-link);
}

.phone {
  color: var(--text-strong);
  font-weight: 700;
}

/* ---- Main bar ---- */
.mainbar-inner {
  display: flex;
  align-items: center;
  min-height: var(--header-height);
  gap: var(--space-4);
}

.burger {
  display: none;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-sm);
  color: var(--text-strong);
  place-items: center;
}

.logo {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: var(--space-2);
}


.catalog-trigger {
  flex-shrink: 0;
}

/* ---- Search ---- */
.search {
  position: relative;
  flex: 1;
  min-width: 0;
}

.search-submit {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-xs);
  background: var(--surface-sunken);
  color: var(--text-strong);
  font-size: var(--text-sm);
  font-weight: 700;
}

.search-submit:hover {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
}

.suggest {
  position: absolute;
  z-index: var(--z-dropdown);
  top: calc(100% + var(--space-2));
  right: 0;
  left: 0;
  max-height: min(70vh, 560px);
  overflow-y: auto;
  padding: var(--space-3);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  box-shadow: var(--shadow-lg);
}

.suggest {
  transition: opacity var(--duration-base) var(--ease-out);
}

/* A refined query is loading: keep the last answer, quieter. */
.suggest.is-refreshing > :not(.suggest-progress) {
  opacity: 0.55;
  transition: opacity var(--duration-base) var(--ease-out);
}

/* Thin indeterminate bar along the top edge while a request is in flight. */
.suggest-progress {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 2px;
  overflow: hidden;
  border-radius: var(--radius-md) var(--radius-md) 0 0;
}

.suggest-progress::after {
  position: absolute;
  inset: 0;
  width: 40%;
  background: var(--brand);
  animation: suggest-progress 1.1s var(--ease-out) infinite;
  content: '';
}

@keyframes suggest-progress {
  from { transform: translateX(-100%); }
  to { transform: translateX(260%); }
}

/* Results arrive one after another, not as a block. */
.suggest-group,
.suggest-empty,
.suggest-all {
  animation: suggest-in var(--duration-slow) var(--ease-out) both;
}

.suggest-product:not(.is-skeleton) {
  animation: suggest-in var(--duration-slow) var(--ease-out) both;
  animation-delay: calc(var(--stagger, 0) * 40ms);
}

@keyframes suggest-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}

.suggest-empty p {
  margin: 0;
  padding: var(--space-2);
  color: var(--text-default);
}

.suggest-empty .suggest-empty-hint {
  padding-top: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.suggest-product.is-skeleton .suggest-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

/* The panel itself: fades in and settles, rather than appearing whole. */
.suggest-pop-enter-active {
  transition:
    opacity var(--duration-base) var(--ease-out),
    transform var(--duration-base) var(--ease-out);
}

.suggest-pop-leave-active {
  transition: opacity var(--duration-fast) ease-in;
}

.suggest-pop-enter-from {
  opacity: 0;
  transform: translateY(-6px) scale(0.985);
}

.suggest-pop-leave-to {
  opacity: 0;
}

.search-spinner {
  display: inline-block;
  width: 18px;
  height: 18px;
  border: 2px solid var(--border-subtle);
  border-top-color: var(--brand);
  border-radius: 50%;
  animation: search-spin 0.7s linear infinite;
}

@keyframes search-spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .suggest-group,
  .suggest-empty,
  .suggest-all,
  .suggest-product:not(.is-skeleton),
  .suggest-progress::after {
    animation: none;
  }

  .search-spinner {
    animation-duration: 2s;
  }

  .suggest-pop-enter-active,
  .suggest-pop-leave-active {
    transition: none;
  }
}

.suggest-group + .suggest-group {
  margin-top: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--border-subtle);
}

.suggest-title {
  margin-bottom: var(--space-2);
  color: var(--text-subtle);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.suggest-product {
  display: flex;
  align-items: center;
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  gap: var(--space-3);
}

.suggest-product:hover {
  background: var(--surface-hover);
}

.suggest-product img,
.suggest-thumb {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: var(--radius-xs);
  background: var(--surface-sunken);
  object-fit: contain;
}

.suggest-body {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
}

.suggest-name {
  overflow: hidden;
  color: var(--text-strong);
  font-size: var(--text-sm);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.suggest-sku {
  color: var(--text-subtle);
  font-size: var(--text-xs);
}

.suggest-price {
  flex-shrink: 0;
  color: var(--text-strong);
  font-size: var(--text-sm);
  font-weight: 700;
}

.suggest-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.suggest-chips a {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  background: var(--surface-sunken);
  color: var(--text-default);
  font-size: var(--text-sm);
}

.suggest-chips a:hover {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
}

.suggest-all {
  width: 100%;
  padding: var(--space-3);
  margin-top: var(--space-3);
  border-top: 1px solid var(--border-subtle);
  color: var(--text-link);
  font-size: var(--text-sm);
  font-weight: 700;
}

/* ---- Actions ---- */
.actions {
  display: flex;
  flex-shrink: 0;
  gap: var(--space-1);
}

.action {
  position: relative;
  display: flex;
  min-width: 62px;
  flex-direction: column;
  align-items: center;
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  gap: 2px;
  transition: color var(--duration-fast) var(--ease-out);
}

.action:hover,
.action.is-active {
  color: var(--brand);
}

.action svg {
  width: 22px;
  height: 22px;
}

.action-label {
  font-size: 11px;
  font-weight: 600;
}

/* A login can be an e-mail address — keep it from stretching the header. */
.action-label.is-account {
  max-width: 92px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.counter {
  position: absolute;
  top: 0;
  right: 8px;
  display: grid;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--radius-full);
  background: var(--sale);
  color: var(--text-inverse);
  font-size: 11px;
  font-weight: 700;
  place-items: center;
}

/* ---- Nav bar ---- */
.navbar {
  border-top: 1px solid var(--border-subtle);
}

.navbar-inner :deep(.viewport) {
  gap: var(--space-1);
}

.nav-link {
  padding: var(--space-3) var(--space-3);
  border-bottom: 2px solid transparent;
  color: var(--text-muted);
  font-size: var(--text-sm);
  font-weight: 600;
  white-space: nowrap;
  transition: color var(--duration-fast) var(--ease-out);
}

.nav-link:hover,
.nav-link.router-link-active {
  border-bottom-color: var(--brand);
  color: var(--text-strong);
}

.nav-link.is-sale {
  color: var(--sale);
  font-weight: 700;
}

.nav-link.is-more {
  color: var(--text-link);
}

/* A category the admin chose to highlight in /admin/storefront. */
.nav-link.is-accent {
  color: var(--brand);
  font-weight: 700;
}

/* ---- Mega menu ---- */
.mega {
  position: absolute;
  z-index: var(--z-dropdown);
  top: 100%;
  right: 0;
  left: 0;
  border-bottom: 1px solid var(--border-subtle);
  background: var(--surface-card);
  box-shadow: var(--shadow-lg);
}

.mega-inner {
  display: grid;
  max-height: 70vh;
  padding: var(--space-4) 0;
  gap: var(--space-6);
  grid-template-columns: minmax(220px, 280px) minmax(0, 1fr);
}

/* The two panes scroll independently: a long list of roots must not push the
   subcategories off the screen. */
.mega-roots {
  display: flex;
  overflow-y: auto;
  max-height: calc(70vh - var(--space-8));
  flex-direction: column;
  padding-right: var(--space-2);
  border-right: 1px solid var(--border-subtle);
  gap: 2px;
}

.mega-root {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  color: var(--text-default);
  font-size: var(--text-sm);
  gap: var(--space-2);
}

.mega-root.is-active {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
}

.mega-root-name {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mega-root-count {
  color: var(--text-subtle);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
}

.mega-root.is-active .mega-root-count {
  color: inherit;
}

.mega-panel {
  display: flex;
  overflow-y: auto;
  max-height: calc(70vh - var(--space-8));
  flex-direction: column;
  gap: var(--space-3);
}

.mega-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--border-subtle);
  gap: var(--space-3);
}

.mega-panel-head strong {
  color: var(--text-strong);
  font-size: var(--text-lg);
}

.mega-panel-head span {
  color: var(--text-link);
  font-size: var(--text-sm);
  font-weight: 600;
  white-space: nowrap;
}

.mega-children {
  display: grid;
  gap: var(--space-1) var(--space-5);
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
}

.mega-child {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  font-size: var(--text-sm);
  gap: var(--space-2);
}

.mega-child:hover {
  background: var(--surface-hover);
  color: var(--text-link);
}

.mega-child small {
  color: var(--text-subtle);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
}

.mega-rest,
.mega-note {
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.mega-rest {
  color: var(--text-link);
  font-weight: 600;
}

.mega-empty {
  padding: var(--space-8);
  color: var(--text-muted);
  grid-column: 1 / -1;
  text-align: center;
}

/* ---- Mobile drawer ---- */
.mobile-nav {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.admin-link {
  color: var(--brand);
  font-weight: 700;
}

.mobile-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  color: var(--text-strong);
  font-weight: 600;
}

.mobile-link:hover {
  background: var(--surface-hover);
}

.mobile-link.is-sub {
  color: var(--text-muted);
  font-weight: 500;
}

.mobile-link span {
  color: var(--text-subtle);
  font-size: var(--text-xs);
}

.mobile-category-row {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.mobile-category-row .mobile-link {
  flex: 1;
  min-width: 0;
}

.mobile-expand {
  display: grid;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  place-items: center;
}

.mobile-expand:hover {
  background: var(--surface-hover);
}

.mobile-expand svg {
  width: 18px;
  height: 18px;
  transition: transform var(--duration-fast) var(--ease-out);
}

.mobile-expand svg.is-open {
  transform: rotate(180deg);
}

.mobile-children {
  display: flex;
  flex-direction: column;
  padding-left: var(--space-3);
  border-left: 1px solid var(--border-subtle);
  margin-left: var(--space-3);
}

.mobile-link.is-child {
  padding: var(--space-2) var(--space-3);
  color: var(--text-muted);
  font-size: var(--text-sm);
  font-weight: 500;
}

.mobile-heading {
  padding: var(--space-4) var(--space-3) var(--space-2);
  color: var(--text-subtle);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.mobile-phone {
  padding: var(--space-4) var(--space-3);
  color: var(--brand);
  font-size: var(--text-lg);
  font-weight: 800;
}

/* ---- Transitions ---- */
.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--duration-fast) var(--ease-out);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* ---- Share ---- */
.share-box {
  position: relative;
}

.share-menu {
  position: absolute;
  z-index: var(--z-dropdown);
  top: calc(100% + var(--space-2));
  right: 0;
  display: flex;
  width: 240px;
  flex-direction: column;
  padding: var(--space-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  box-shadow: var(--shadow-lg);
}

.share-item {
  display: flex;
  align-items: center;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  color: var(--text-default);
  font-size: var(--text-sm);
  font-weight: 600;
  gap: var(--space-2);
  text-align: left;
  text-decoration: none;
}

.share-item:hover,
.share-item:focus-visible {
  background: var(--surface-hover);
  color: var(--brand);
}

.share-item.is-copy {
  margin-top: var(--space-1);
  border-top: 1px solid var(--border-subtle);
  border-radius: 0 0 var(--radius-sm) var(--radius-sm);
  padding-top: var(--space-3);
}

.share-hint {
  margin: var(--space-1) var(--space-3) var(--space-1);
  color: var(--text-muted);
  font-size: var(--text-xs);
}

/* ---- Responsive ---- */
@media (max-width: 1080px) {
  .action-label {
    display: none;
  }

  .action {
    min-width: 44px;
  }

  .mega-inner {
    gap: var(--space-4);
    grid-template-columns: minmax(170px, 220px) minmax(0, 1fr);
  }
}

@media (max-width: 960px) {
  /* `.mainbar-inner` raises the specificity over UiButton's own
     `display: inline-flex`: at equal weight the stylesheet order decides, and
     in the server HTML UiButton's comes later, so the button showed until
     hydration and then vanished, shifting the whole header. */
  .topbar,
  .navbar,
  .mainbar-inner .catalog-trigger {
    display: none;
  }

  .burger {
    display: grid;
  }

  .mainbar-inner {
    flex-wrap: wrap;
    padding: var(--space-3) 0;
    gap: var(--space-3);
  }

  .search {
    order: 3;
    flex-basis: 100%;
  }

  .logo {
    margin-right: auto;
  }
}

/* On these widths the account is in the burger menu: without it here the
   actions fit beside the logo instead of taking a row. */
@media (max-width: 860px) {
  .is-account-action {
    display: none;
  }
}

@media (max-width: 480px) {
  .search-submit {
    display: none;
  }

  /* Four icons (share, compare, favourites, cart) beside the burger and the
     logo on a 360–390px phone: without this they fell onto a row of their
     own once «Поделиться» joined them. */
  .mainbar-inner {
    gap: var(--space-2);
  }

  .actions {
    gap: 0;
  }

  .action {
    min-width: 40px;
    padding: var(--space-2) var(--space-1);
  }
}
</style>
