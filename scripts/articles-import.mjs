#!/usr/bin/env node
/**
 * Imports `content/articles/*.md` into the articles section (backend
 * `articles/`) through the admin API — the admin form's own path, so the
 * same checks and the IndexNow ping apply. Upserts by slug: a new file is
 * created, an existing article gets the file's fields. No dependencies.
 *
 *   ADMIN_TOKEN=… node scripts/articles-import.mjs [dir] [--api URL] [--publish] [--dry-run]
 *
 * --api      the backend base URL (default http://localhost:8000 — inside the
 *            API container, as the category-text scripts run on prod)
 * --publish  publish every imported article; without it a new article is a
 *            draft and an existing one keeps its published state
 * --dry-run  parse, resolve categories, check every site link of the body
 *            (`/catalog/…` in the tree, `/spravochnik|stati/…` among the
 *            files or already on the site), print the plan, write nothing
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
const dir = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--api') ?? 'content/articles'
const api = option('--api', process.env.API_URL || 'http://localhost:8000').replace(/\/+$/, '')
const publish = flag('--publish')
const dryRun = flag('--dry-run')
const token = process.env.ADMIN_TOKEN
if (!token && !dryRun) {
  console.error('ADMIN_TOKEN is not set')
  process.exit(1)
}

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
    headers: { 'content-type': 'application/json', 'x-admin-token': token ?? '' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : null
}

async function main() {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()
  const articles = files.map((file) => {
    try {
      return { file, ...parseFile(fs.readFileSync(path.join(dir, file), 'utf8')) }
    } catch (error) {
      throw new Error(`${file}: ${error.message}`)
    }
  })

  // Category slugs → ids from the storefront tree (visible, non-empty ones:
  // a link to any other would not render anyway).
  const tree = await fetch(`${api}/categories/tree`).then((r) => r.json())
  const ids = new Map()
  const walk = (nodes) => nodes.forEach((n) => { ids.set(n.slug, n.id); walk(n.children ?? []) })
  walk(tree)

  const STATIC = new Set(['/', '/catalog', '/sales', '/brand', '/delivery', '/organizaciyam', '/contacts', '/about', '/garantiya', '/usloviya', '/privacy', '/spravochnik', '/stati'])
  const PREFIX = { REFERENCE: '/spravochnik', GUIDE: '/stati' }
  const articlePaths = new Set(articles.map((a) => `${PREFIX[a.section]}/${a.slug}`))
  const brokenLinks = (body) => {
    const broken = []
    const links = [...body.matchAll(/\]\((\/[^)\s]*)\)/g)].map((m) => m[1].split('#')[0].split('?')[0])
    const blockCategories = [...body.matchAll(/^::products.*\bcategory=([a-z0-9-]+)/gm)].map((m) => `/catalog/${m[1]}`)
    for (const link of [...links, ...blockCategories]) {
      if (STATIC.has(link) || articlePaths.has(link)) continue
      const catalog = /^\/catalog\/([a-z0-9-]+)$/.exec(link)
      if (catalog && ids.has(catalog[1])) continue
      broken.push(link)
    }
    return broken
  }

  const existing = dryRun ? [] : await call('GET', '/admin/articles')
  const bySlug = new Map(existing.map((a) => [a.slug, a]))
  const report = []
  for (const article of articles) {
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
    if (!dryRun) {
      if (current) await call('PATCH', `/admin/articles/${current.id}`, payload)
      else await call('POST', '/admin/articles', payload)
    }
    report.push({
      file: article.file,
      action,
      categories: payload.categoryIds.length,
      unknownCategories: unknown,
      brokenLinks: brokenLinks(article.body),
    })
  }
  console.log(JSON.stringify({ api, dryRun, publish, articles: report }, null, 1))
  const problems = report.filter((r) => r.unknownCategories.length || r.brokenLinks.length)
  if (problems.length) {
    console.error(`${problems.length} article(s) with unknown categories or broken links`)
    process.exitCode = 2
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
