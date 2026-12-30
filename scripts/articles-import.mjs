#!/usr/bin/env node
/**
 * Imports `content/articles/*.md` into the articles section (backend
 * `articles/`) through the admin API — the admin form's own path, so the
 * same checks and the IndexNow ping apply. Upserts by slug: a new file is
 * created, an existing article gets the file's fields. No dependencies.
 *
 *   ADMIN_TOKEN=… node scripts/articles-import.mjs [dir] [--api URL] [--only slug,slug] [--publish] [--dry-run]
 *   Set GOST_ARTICLES_BEARER_TOKEN instead for an authenticated admin session.
 *
 * --api      the backend base URL (default http://localhost:8000 — inside the
 *            API container, as the category-text scripts run on prod)
 * --only     import these slugs and check their links before writing
 * --publish  publish every imported article; without it a new article is a
 *            draft and an existing one keeps its published state
 * --dry-run  parse, resolve categories, check relative catalogue, product and
 *            article links, print the plan, write nothing
 *
 * File format: a `---` header of `key: value` lines (slug, section =
 * REFERENCE | GUIDE, title, seoTitle, seoDescription, lead, categories =
 * comma-separated category slugs), then the body in the markup of
 * `frontend/app/utils/article-markup.ts`.
 */
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback)
const dir = args.find((a, i) => !a.startsWith('--') && !['--api', '--only'].includes(args[i - 1])) ?? 'content/articles'
const api = option('--api', process.env.API_URL || 'http://localhost:8000').replace(/\/+$/, '')
const only = option('--only', '')
const publish = flag('--publish')
const dryRun = flag('--dry-run')
const token = process.env.ADMIN_TOKEN
const bearer = process.env.GOST_ARTICLES_BEARER_TOKEN

const REQUIRED = ['slug', 'section', 'title', 'seoTitle', 'seoDescription', 'lead']

export function parseFile(text) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replace(/\r\n?/g, '\n'))
  if (!match) throw new Error('no --- header')
  const meta = {}
  for (const line of match[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const at = line.indexOf(':')
    if (at < 0) throw new Error(`bad header line: ${line}`)
    // A value may be quoted (YAML habit) — the quotes are not part of it.
    meta[line.slice(0, at).trim()] = line.slice(at + 1).trim().replace(/^"(.*)"$/, '$1')
  }
  const missing = REQUIRED.filter((key) => !meta[key])
  if (missing.length) throw new Error(`header lacks ${missing.join(', ')}`)
  if (!['REFERENCE', 'GUIDE'].includes(meta.section)) throw new Error(`section must be REFERENCE or GUIDE`)
  return {
    ...meta,
    categories: (meta.categories ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    body: match[2].trim() + '\n',
  }
}

async function call(method, url, body) {
  const res = await fetch(`${api}${url}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(bearer ? { authorization: `Bearer ${bearer}` } : { 'x-admin-token': token }),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : null
}

async function main() {
  if (flag('--only') && (!only?.trim() || only.startsWith('--'))) {
    throw new Error('--only needs one or more comma-separated slugs')
  }
  if (!token && !bearer && !dryRun) throw new Error('Set ADMIN_TOKEN or GOST_ARTICLES_BEARER_TOKEN')
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()
  const articles = files.map((file) => {
    try {
      return { file, ...parseFile(fs.readFileSync(path.join(dir, file), 'utf8')) }
    } catch (error) {
      throw new Error(`${file}: ${error.message}`)
    }
  })
  const slugs = new Set(only.split(',').map((slug) => slug.trim()).filter(Boolean))
  if (only && !slugs.size) throw new Error('--only did not select any articles')
  const byFileSlug = new Map(articles.map((article) => [article.slug, article]))
  const selected = only
    ? [...slugs].map((slug) => {
        const article = byFileSlug.get(slug)
        if (!article) throw new Error(`Unknown article slug: ${slug}`)
        return article
      })
    : articles

  // Category slugs → ids from the storefront tree (visible, non-empty ones:
  // a link to any other would not render anyway).
  const tree = await fetch(`${api}/categories/tree`).then((r) => r.json())
  const ids = new Map()
  const walk = (nodes) => nodes.forEach((n) => { ids.set(n.slug, n.id); walk(n.children ?? []) })
  walk(tree)

  const STATIC = new Set(['/', '/catalog', '/sales', '/brand', '/delivery', '/organizaciyam', '/zayavka', '/snabzhenie-predpriyatii', '/podbor', '/podbor/rezhimy-rezaniya', '/podbor/ves-krepezha', '/masterskaya', '/masterskaya/birki', '/masterskaya/boks-podemnik', '/masterskaya/kalibr', '/masterskaya/lineika', '/masterskaya/markirovka', '/masterskaya/moment', '/masterskaya/profili', '/masterskaya/shtangencirkul', '/contacts', '/about', '/garantiya', '/usloviya', '/privacy', '/spravochnik', '/stati'])
  // Страницы «по размеру» собираются из наличия: распродан размер — ссылка битая.
  const sizes = await fetch(`${api}/size-pages`).then((r) => r.json())
  for (const page of sizes.flatMap((family) => family.pages)) STATIC.add(`/podbor/${page.slug}`)
  const PREFIX = { REFERENCE: '/spravochnik', GUIDE: '/stati' }
  // Ссылка на соседний файл годится, только если статья уже открыта на сайте
  // или импортируется этим же запуском.
  const published = await fetch(`${api}/articles/sitemap`).then((r) => r.json())
  const articlePaths = new Set(
    [...published, ...selected].map((a) => `${PREFIX[a.section]}/${a.slug}`))
  const checkedProducts = new Map()
  async function hasProduct(slug) {
    if (checkedProducts.has(slug)) return checkedProducts.get(slug)
    const response = await fetch(`${api}/products/${slug}`)
    if (!response.ok && response.status !== 404) throw new Error(`Product ${slug}: HTTP ${response.status}`)
    const found = response.ok && (await response.json()).slug === slug
    checkedProducts.set(slug, found)
    return found
  }

  const brokenLinks = async (body) => {
    const broken = []
    const links = [...body.matchAll(/\]\((\/[^)\s]*)\)/g)].map((m) => m[1].split('#')[0].split('?')[0])
    const blockCategories = [...body.matchAll(/^::products.*\bcategory=([a-z0-9-]+)/gm)].map((m) => `/catalog/${m[1]}`)
    for (const link of new Set([...links, ...blockCategories])) {
      if (STATIC.has(link) || articlePaths.has(link)) continue
      const catalog = /^\/catalog\/([a-z0-9-]+)$/.exec(link)
      if (catalog && ids.has(catalog[1])) continue
      const product = /^\/product\/([a-z0-9-]+)$/.exec(link)
      if (product && await hasProduct(product[1])) continue
      broken.push(link)
    }
    return broken
  }

  const existing = dryRun ? [] : await call('GET', '/admin/articles')
  const bySlug = new Map(existing.map((a) => [a.slug, a]))
  const writes = []
  const report = []
  for (const article of selected) {
    const unknown = article.categories.filter((slug) => !ids.has(slug))
    const payload = {
      slug: article.slug,
      section: article.section,
      title: article.title,
      seoTitle: article.seoTitle,
      seoDescription: article.seoDescription,
      lead: article.lead,
      body: article.body,
      categoryIds: article.categories.filter((slug) => ids.has(slug)).map((slug) => ids.get(slug)),
      ...(publish ? { isPublished: true } : {}),
    }
    const current = bySlug.get(article.slug)
    const action = current ? 'update' : 'create'
    const row = {
      file: article.file,
      action,
      categories: payload.categoryIds.length,
      unknownCategories: unknown,
      brokenLinks: await brokenLinks(article.body),
    }
    report.push(row)
    writes.push({ current, payload, healthy: !row.unknownCategories.length && !row.brokenLinks.length })
  }
  const problems = report.filter((r) => r.unknownCategories.length || r.brokenLinks.length)
  // Выбранные --only пишутся все вместе или никак; общий импорт пропускает
  // только статьи с битыми ссылками и неизвестными категориями.
  if (!dryRun && (!only || !problems.length)) {
    for (const { current, payload, healthy } of writes) {
      if (!healthy) continue
      if (current) await call('PATCH', `/admin/articles/${current.id}`, payload)
      else await call('POST', '/admin/articles', payload)
    }
  }
  console.log(JSON.stringify({ api, dryRun, publish, articles: report }, null, 1))
  if (problems.length) {
    console.error(`${problems.length} article(s) with unknown categories or broken links — not written`)
    process.exitCode = 2
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
