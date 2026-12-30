// Pages Google already shows in its top 20, for a text run (read-only).
//   GSC_MEMORY=<gsc-service-account memory file> node gsc-top.mjs product|category MIN MAX OUTDIR [--days=28] [--max-pos=20] [--exclude=REGEX]
// Writes OUTDIR/gsc.json (every page and page×query row of the window — the format
// claude-edit-products/scripts/https/gsc-pages.mjs writes, so export.js reads it) and OUTDIR/list.txt:
// «slug<TAB>why» for each page of the kind with MIN ≤ impressions ≤ MAX and an average position
// ≤ max-pos, most impressions first. Query-string variants of a page (filters, ?page=) are folded into
// it for products and left out for categories (they carry a canonical to the bare page).
// --exclude (a slug regex) defaults to used goods: «b-u» as a word of the slug.
import fs from 'node:fs'; import crypto from 'node:crypto'
const [KIND, MIN, MAX, OUT] = process.argv.slice(2)
const opt = (name, dflt) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=') || dflt
if (!['product', 'category'].includes(KIND) || !OUT) { console.error(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(0, 8).join('\n')); process.exit(1) }
const DAYS = Number(opt('days', 28)), MAXPOS = Number(opt('max-pos', 20)), EXCLUDE = new RegExp(opt('exclude', '(^|-)b-u(-|$)'))
const SITE = 'sc-domain:gost.by'
const key = JSON.parse(fs.readFileSync(process.env.GSC_MEMORY, 'utf8').match(/```json\n([\s\S]*?)\n```/)[1])
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const now = Math.floor(Date.now() / 1000)
const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: key.token_uri, iat: now, exp: now + 3600 })}`
const jwt = `${unsigned}.${crypto.createSign('RSA-SHA256').update(unsigned).sign(key.private_key).toString('base64url')}`
const tok = (await (await fetch(key.token_uri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}` })).json()).access_token
const day = (o) => new Date(Date.now() - o * 86400000).toISOString().slice(0, 10)
async function q(dimensions) {
  const out = []
  for (let startRow = 0; ; startRow += 25000) {
    const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' },
      body: JSON.stringify({ startDate: day(DAYS + 2), endDate: day(3), dimensions, rowLimit: 25000, startRow }) })
    const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j))
    out.push(...(j.rows || [])); if (!j.rows || j.rows.length < 25000) break
  }
  return out
}
const pages = await q(['page']); const pq = await q(['page', 'query'])
fs.mkdirSync(OUT, { recursive: true })
fs.writeFileSync(`${OUT}/gsc.json`, JSON.stringify({ from: day(DAYS + 2), to: day(3), pages, pq }))
const prefix = KIND === 'product' ? '/product/' : '/catalog/'
const agg = new Map()
for (const r of pages) {
  const url = r.keys[0]; const at = url.indexOf(prefix); if (at < 0) continue
  const tail = decodeURIComponent(url.slice(at + prefix.length))
  if (KIND === 'category' && /[?#]/.test(tail)) continue
  const slug = tail.replace(/[?#].*$/, '').replace(/\/$/, ''); if (!slug || slug.includes('/') || EXCLUDE.test(slug)) continue
  const a = agg.get(slug) || { imp: 0, cl: 0, pos: 0 }
  // Average over the page's URLs, weighted by impressions.
  a.pos = (a.pos * a.imp + r.position * r.impressions) / (a.imp + r.impressions); a.imp += r.impressions; a.cl += r.clicks; agg.set(slug, a)
}
const rows = [...agg].filter(([, a]) => a.pos <= MAXPOS && a.imp >= Number(MIN) && a.imp <= Number(MAX)).sort((x, y) => y[1].imp - x[1].imp || x[1].pos - y[1].pos)
fs.writeFileSync(`${OUT}/list.txt`, rows.map(([s, a]) => `${s}\tGoogle топ-${MAXPOS}: ${a.imp} показов, ${a.cl} кликов, поз. ${a.pos.toFixed(1)}\n`).join(''))
console.log(day(DAYS + 2), '…', day(3), `${KIND} pages in top ${MAXPOS} with ${MIN}–${MAX} impressions:`, rows.length, '→', `${OUT}/list.txt`)
