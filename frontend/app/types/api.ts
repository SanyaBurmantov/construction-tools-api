/**
 * Shapes returned by the backend API, declared once.
 *
 * These used to be re-declared in every page that fetched them (five copies of
 * `Brand`, three of `Banner`…), so a new field in the API had to be added in
 * five files and missing one was invisible to the linter and the build. Add a
 * field here; pages import it.
 *
 * `CatalogProduct` deliberately stays in `composables/useProductActions` and
 * `CategoryNode` in `composables/useCategoryTree` — they live next to the logic
 * that consumes them.
 */
import type { CatalogProduct } from '~/composables/useProductActions'

/** Every paged list endpoint answers with this envelope. */
export interface Pagination {
  page: number
  limit: number
  total: number
  pages: number
}

export interface Paginated<T> {
  data: T[]
  pagination: Pagination
}

export type ProductsResponse = Paginated<CatalogProduct>

/** Recommendation blocks — mirrors the backend's `orders/upsell-source.ts`. */
export const UPSELL_SOURCES = ['accessories', 'consumables', 'fits', 'similar', 'cart', 'packs'] as const
export type UpsellSource = (typeof UPSELL_SOURCES)[number]

/** A stored cart line's source, only if the API knows it (else a 400). */
export function knownUpsellSource(value: unknown): UpsellSource | undefined {
  return UPSELL_SOURCES.includes(value as UpsellSource) ? (value as UpsellSource) : undefined
}

/** Products fitting by a standard (disc 125 mm, Makita LXT, SDS-plus…). */
export interface FitmentGroup extends Paginated<CatalogProduct> {
  key: string
  role: 'PART' | 'TOOL'
  title: string
}

/** Another pack of the same item, priced per piece/kg. */
export interface PackOption {
  id: string
  slug: string
  name: string
  image: string | null
  quantity: number
  unit: 'шт' | 'кг'
  priceValue: number
  priceCurrency: string | null
  unitPrice: number
  stockStatus: string | null
  current: boolean
}

/** Another size of the same line, labelled by the sizes that differ. */
export interface VariantOption {
  slug: string
  label: string
  /** In BYN, like every storefront price. */
  priceValue: number | null
  /** «in_stock» or null. */
  stockStatus: string | null
  current: boolean
}

/** Separate from product/list payloads; relation evidence stays server-side. */
export interface ProductRecommendations {
  similar: CatalogProduct[]
  accessories: Paginated<CatalogProduct>
  fits: Paginated<CatalogProduct>
  /** A tool's parts by standard, one group per standard. */
  consumables: FitmentGroup[]
  /** A part's tools by standard. */
  compatibleTools: FitmentGroup[]
  packs: PackOption[]
  /** Other sizes of the same line, the current one marked. */
  variants: VariantOption[]
  /** Державки и пластины вместо напайного резца; null — замены в наличии нет. */
  cutterReplacement: { holders: CatalogProduct[], inserts: CatalogProduct[] } | null
}

export interface CartSuggestion {
  reason: string
  product: CatalogProduct
}

/**
 * A brand as the storefront sees it. Only `id`/`name` are guaranteed: the
 * admin product form, for instance, is served a bare `{ id, name }` list.
 */
export interface Brand {
  id: string
  name: string
  slug?: string | null
  logo?: string | null
  country?: string | null
  _count?: { products: number }
}

/** `/brands/showcase` — a home page brand tile (backend brand-showcase.ts). */
export interface BrandShowcaseTile {
  id: string
  name: string
  slug: string
  logo: string | null
  /** Published products in the core catalogue. */
  count: number
  /** The brand's biggest sections, biggest first. */
  sections: Array<{ name: string, slug: string }>
}

/** `/admin/brands` — the editable row, SEO fields and all. */
export interface AdminBrand extends Brand {
  slug: string
  description: string | null
  country: string | null
  logo: string | null
  seoTitle: string
  seoDescription: string
}

export interface BrandCategory {
  id: string
  name: string
  slug?: string | null
  count: number
  /** A published «категория + бренд» landing: link to `/catalog/<category>/<brand>`. */
  landing?: boolean
}

/** `GET /storefront/landing`: a «категория + бренд» page's own texts. */
export interface CatalogLanding {
  h1: string
  description: string
  seoTitle: string
  seoDescription: string
  brand: { id: string, name: string, slug: string }
}

/** `GET /storefront/landings`: compact published landing row for internal links and sitemap. */
export interface StorefrontLandingLink {
  categorySlug: string
  brandSlug: string
  brandId: string
  brandName: string
  h1: string
  productCount: number
  updatedAt: string
}

export interface BrandCategoriesResponse {
  /** The SEO fields are null until someone (an AI task, an admin) wrote them. */
  brand: Brand & { description?: string | null, seoTitle?: string | null, seoDescription?: string | null }
  categories: BrandCategory[]
}

/** A home-page hero banner, as the public endpoint serves it. */
export interface Banner {
  id: string
  title: string
  subtitle: string | null
  imageUrl: string
  mobileUrl: string | null
  linkUrl: string | null
  buttonText: string | null
  bgColor: string | null
}

/** `/admin/banners` — the same banner plus its scheduling and ordering. */
export interface AdminBanner extends Banner {
  order: number
  isActive: boolean
  startsAt: string | null
  endsAt: string | null
}

/**
 * A promo code the shop advertises: `GET /promo-codes/public` (home page) and
 * `GET /account/promo-codes` (the account) answer with the same list.
 * `endsAt` is the exclusive end — the moment the code stops working.
 */
export interface PromoCodeOffer {
  id: string
  code: string
  description: string | null
  type: 'PERCENT' | 'FIXED'
  value: number
  minOrderTotal: number | null
  freeDelivery: boolean
  endsAt: string | null
  usesLeft: number | null
}

/**
 * Mirrors the Prisma `OrderStatus` enum exactly. It used to carry a
 * `COMPLETED` that the database has never had: filtering by it or setting it
 * was a 400 from the DTO, and the two statuses that do exist (`PROCESSING`,
 * `DELIVERED`) rendered as an empty badge with no way to move an order on.
 */
export type OrderStatus =
  | 'NEW'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'

export type DeliveryMethod = 'PICKUP' | 'COURIER' | 'POST'

export type PaymentMethod = 'CASH' | 'CARD' | 'INVOICE'

/**
 * A line of an order. Name, slug, image and price are a snapshot taken when the
 * order was placed, so they stay readable after the product changes.
 */
export interface OrderItem {
  id: string
  /** Null once the product has been deleted from the catalogue. */
  productId: string | null
  productName: string
  productSlug: string
  productSku: string | null
  productImage: string | null
  unitPrice: number
  /** Absent from the account's own projection of an order. */
  unitOldPrice?: number | null
  quantity: number
  lineTotal: number
}

/** The order fields every consumer gets: the account's history and admin alike. */
export interface Order {
  id: string
  number: number
  status: OrderStatus
  currency: string
  itemsTotal: number
  deliveryCost: number
  discountTotal: number
  total: number
  promoCodeLabel: string | null
  deliveryMethod: DeliveryMethod
  deliveryAddress: string | null
  paymentMethod: PaymentMethod
  /** The organisation billed — a snapshot from checkout; null for a private buyer. */
  payerName?: string | null
  payerTaxId?: string | null
  payerAddress?: string | null
  payerAccount?: string | null
  payerBankName?: string | null
  payerBankBic?: string | null
  comment: string | null
  customerName: string
  customerPhone: string
  customerEmail: string | null
  createdAt: string
  items: OrderItem[]
}

/** Present only when the order was placed from an account, not as a guest. */
export interface OrderAccount {
  id: string
  login: string
  name: string | null
  customerType: 'INDIVIDUAL' | 'COMPANY'
  companyName: string | null
}

/** `/admin/orders` adds who placed it and when it last moved. */
export interface AdminOrder extends Order {
  user: OrderAccount | null
  /** Last non-direct traffic source («yandex / cpc»); null before it was recorded. */
  trafficSource?: string | null
  /** The very first visit's source. */
  firstTrafficSource?: string | null
  updatedAt: string
}

/** One category of a same-named sibling group (`GET /admin/categories/duplicates`). */
export interface DuplicateCategory {
  id: string
  name: string
  slug: string
  isVisible: boolean
  /** Published products in the category and its subtree. */
  productCount: number
  childCount: number
}

/** Same name, same parent: what `POST /admin/categories/duplicates/merge` folds. */
export interface DuplicateCategoryGroup {
  key: string
  name: string
  parent: { id: string, name: string, slug: string } | null
  /** Suggested survivor: the biggest subtree. */
  targetId: string
  categories: DuplicateCategory[]
}

export interface DuplicateCategoriesResponse {
  groups: DuplicateCategoryGroup[]
  totals: { groups: number, redundantCategories: number }
}

/** `GET /admin/stats` — the dashboard figures; the sidebar badges read the same answer. */
export interface AdminStats {
  products: number
  publishedProducts: number
  categories: number
  brands: number
  sources: number
  orders: number
  newOrders: number
  /** Leads (quotes, questions) nobody has picked up yet. */
  newLeads?: number
  pendingReviews: number
  activePromoCodes: number
  priceReviewNeeded: number
  productsWithoutImages: number
  users: number
  admins: number
  /** Server errors of the last 24h — the badge on «Ошибки». */
  recentErrors: number
  /** Duplicate groups the auto-merge left for a human — the badge on «Дубли». */
  mergeConflicts?: number
  revenueTotal: number
  averageOrder: number
  ordersByStatus: Partial<Record<OrderStatus, number>>
  recentOrders: Array<{
    id: string
    number: number
    status: OrderStatus
    customerName: string
    total: number
    currency: string
    createdAt: string
  }>
  salesSeries: Array<{ date: string, orders: number, revenue: number }>
  topProducts: Array<{
    productId: string | null
    name: string
    slug: string
    quantity: number
    revenue: number
  }>
  /** Last 90 days per traffic source («yandex / cpc», «direct»…). */
  bySource?: Array<{ source: string, orders: number, revenue: number, leads: number }>
  /** Last 90 days: what each recommendation block sold (OrderItem.upsellSource). */
  upsell?: {
    totalRevenue: number
    sources: Array<{ source: string, label: string, lines: number, orders: number, revenue: number }>
  }
}

/** An account as `/admin/users` lists it: the profile plus its live session count. */
export type AdminUser = import('~/composables/useAuth').AccountUser & {
  _count?: { sessions: number }
  /** One account's page only: sign-in refused until then after failed attempts. */
  loginLockedUntil?: string | null
}

/* ---- Storefront catalogue (CatalogView, catalogFilters, product, compare) ---- */

/** A brand / supplier row as a catalogue facet lists it. */
export interface FacetItem {
  id: string
  name: string
  slug?: string
  /** Suppliers only: the `?source=` value. */
  code?: string
}

/** A specification facet: its values with filter-aware counts. */
export interface SpecFacet {
  id: string
  name: string
  unit?: string | null
  group?: string | null
  values: Array<{ value: string, count: number }>
}

/** `GET /products` with the facets the catalogue page reads. */
export interface CatalogProductsResponse extends ProductsResponse {
  facets?: {
    specs?: SpecFacet[]
    /** Category id → products under it; categories that match nothing are absent. */
    categories?: Record<string, number>
    brands?: Record<string, number>
    priceRange?: { min: number, max: number } | null
  }
}

/** `GET /categories/:slug` — a category page with its ancestors and children. */
export interface CategoryPage {
  id: string
  name: string
  slug: string
  description?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
  /** false for an admin-hidden branch: its URL works, but it is not indexed */
  isVisible?: boolean
  /** false when hidden itself, under a hidden ancestor, fallback or empty */
  isListable?: boolean
  productCount: number
  image?: string | null
  /** Another category on the storefront has the same name: the title adds the parent. */
  nameShared?: boolean
  ancestors: Array<{ id: string, name: string, slug: string }>
  children: Array<{
    id: string
    name: string
    slug: string
    image?: string | null
    productCount: number
  }>
}

/** `GET /products/:slug` — the product page and the comparison table. */
export type ProductDetail = CatalogProduct & {
  model?: string | null
  descriptionShort?: string | null
  descriptionFull?: string | null
  images?: Array<{ id?: string, url: string, alt?: string | null }>
  /** EAN; suppliers sometimes store a second one as «A (B)». */
  barcode?: string | null
  /** When the price was last checked against a supplier (ISO). */
  priceCheckedAt?: string | null
  /** Ours only (AI task or admin edit); the API nulls a supplier's SEO text. */
  seoTitle?: string | null
  seoDescription?: string | null
  /** The category's parents, root first (for the breadcrumbs). */
  categoryAncestors?: Array<{ id: string, name: string, slug: string }>
  /** Nearest published «категория + бренд» landing for this product, if any. */
  landing?: { path: string, h1: string } | null
  /** Страницы подбора /podbor/<slug>, в которые входит товар. */
  sizePages?: Array<{ slug: string, h1: string }>
  /** Another published product has the same name: title and H1 add brand and SKU. */
  nameShared?: boolean
  /**
   * No supplier carries it right now: the page stays up as «нет в наличии»,
   * without a price (backend products/product-page-visibility.ts).
   */
  unavailable?: boolean
}

/**
 * One breadcrumb. `category` makes it open a list of subcategories on hover:
 * a category's slug, or `''` for «Каталог» (the roots).
 */
export type BreadcrumbItem = { label: string, to?: string, category?: string }

/** A published review as `GET /products/:slug/reviews` returns it (no account link). */
export type Review = {
  id: string
  authorName: string
  rating: number
  title: string | null
  text: string
  /** The author had a non-cancelled order with this product when they wrote it. */
  isVerifiedPurchase: boolean
  createdAt: string
}

/** `/admin/traffic` — the site's own visit statistics (backend `traffic/`). */
export type TrafficDevice = 'mobile' | 'desktop' | 'tablet'
export type TrafficTotals = {
  visits: number
  visitors: number
  views: number
  notFound: number
  devices: Record<TrafficDevice, number>
}
export type TrafficSummary = {
  day: number
  current: TrafficTotals
  previousToDate: TrafficTotals
  previousMonth: TrafficTotals
  last30: TrafficTotals
  change: { visits: number | null, visitors: number | null, views: number | null }
}
export type TrafficMonth = {
  month: string
  visits: number
  visitors: number
  views: number
  notFound: number
  devices: Record<TrafficDevice, number>
}
export type TrafficDay = { day: number, visits: number | null }
export type TrafficPaths = {
  landings: Array<{ path: string, visits: number }>
  pages: Array<{ path: string, views: number }>
  /** Our counter only: from which of our pages people opened a product card. */
  transitions?: Array<{ from: string, path: string, visits: number }>
}
export type TrafficReport = {
  generatedAt: string
  summary: TrafficSummary
  months: TrafficMonth[]
  days: {
    current: { month: string, days: TrafficDay[] }
    previous: { month: string, days: TrafficDay[] }
  }
  sources: Array<{ source: string, visits: number }>
  /** 30 days; `periods` holds the same lists for today and the last 7 days. */
  landings: TrafficPaths['landings']
  pages: TrafficPaths['pages']
  transitions?: TrafficPaths['transitions']
  periods: { today: TrafficPaths, week: TrafficPaths }
  notFound: Array<{ path: string, views: number, visitors: number, referrer: string | null, lastAt: string | null }>
  recentNotFound: Array<{ id: string, createdAt: string, path: string, referrer: string | null, device: TrafficDevice, isEntry: boolean }>
}

/** `/admin/traffic/contacts` — обращения за 30 дней; люди, а не клики. */
export type ContactReport = {
  total: number
  leads: number
  orders: number
  channels: Array<{ key: string, people: number }>
  pages: Array<{ key: string, people: number }>
  sources: Array<{ key: string, people: number }>
}

/** `/admin/traffic/metrika` — the same report read from Yandex Metrika. */
export type MetrikaReport =
  | { configured: false, counterId: string }
  | { configured: true, source: 'metrika', counterId: string, error: string }
  | (TrafficReport & {
    configured: true
    source: 'metrika'
    counterId: string
    warnings: string[]
    /** Visits Metrika marked as robots over 30 days; left out of every number. */
    robotVisits30: number
    /** Address lists cannot be filtered to people (Metrika hides the rows). */
    urlListsIncludeRobots: boolean
  })
export type MetrikaStatus = {
  configured: boolean
  counterId: string
  counterName?: string | null
  tokenHint?: string
  error?: string
}

/** «Планы» (`/admin/plans`, backend `plans/`). */
export type PlanKind = 'GOAL' | 'TASK'
export type PlanStatus = 'TODO' | 'IN_PROGRESS' | 'DONE' | 'DROPPED'
export type PlanArea = 'SALES' | 'SEO' | 'ADS' | 'CATALOG' | 'CONTENT' | 'TECH' | 'OTHER'
export type PlanAttachment = { url: string, name?: string | null }
export type PlanItem = {
  id: string
  kind: PlanKind
  title: string
  description: string | null
  status: PlanStatus
  area: PlanArea
  /** 1 — high, 2 — normal, 3 — low. */
  priority: number
  dueDate: string | null
  assignee: string | null
  metric: string | null
  target: number | null
  goalId: string | null
  attachments: PlanAttachment[]
  doneAt: string | null
  createdByName: string | null
  createdAt: string
  updatedAt: string
  /** A goal's measure, counted live; null without one. */
  value: number | null
  /** value / target, 0…1. */
  progress: number | null
  tasksTotal: number
  tasksDone: number
}
export type PlanMetric = { key: string, label: string, unit: string }
export type PlansResponse = { items: PlanItem[], metrics: PlanMetric[] }

/** `/spravochnik` (REFERENCE) and `/stati` (GUIDE) — backend `articles/`. */
export type ArticleSection = 'REFERENCE' | 'GUIDE'

/** An article in a list: `GET /articles`, never the body. */
export type ArticleSummary = {
  id: string
  slug: string
  section: ArticleSection
  title: string
  lead: string
  publishedAt: string | null
  updatedAt: string
}

/** `GET /articles/:slug`: categories are only the ones a link may point at now. */
export type Article = ArticleSummary & {
  seoTitle: string
  seoDescription: string
  body: string
  categories: Array<{ slug: string, name: string, productCount: number }>
  /** Other published articles in the same categories or section. */
  related?: ArticleSummary[]
  /** Published «категория + бренд» landings matching the article's categories. */
  landings?: Array<{ path: string, h1: string, productCount: number }>
}

/** `GET /admin/articles/:id`. */
export type AdminArticle = Omit<Article, 'categories'> & {
  categoryIds: string[]
  isPublished: boolean
  createdAt: string
}

/** «По размеру»: семейство и его страницы (`GET /size-pages`). */
export interface SizeFamily {
  family: string
  title: string
  pages: Array<{ slug: string, h1: string, count: number }>
}

/** `/podbor/<slug>` — пластины CNMG 1204, метчики М10, болты М10, цанги ER32. */
export interface SizePage extends Paginated<CatalogProduct> {
  slug: string
  h1: string
  family: string
  familyTitle: string
  categorySlug: string
  text: string[]
  table: { head: string[], rows: string[][] } | null
  seoTitle: string
  seoDescription: string
  pair: { title: string, products: CatalogProduct[] } | null
  /** Та же резьба: к болтам М10 — гайки, шайбы и метчики М10. */
  sameThread?: Array<{ slug: string, h1: string }>
  /** Соседние размеры, формы или конусы внутри того же семейства. */
  siblings?: Array<{ slug: string, h1: string }>
}
