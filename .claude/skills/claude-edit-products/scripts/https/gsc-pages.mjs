// Product pages Google shows, page and page×query rows (read-only). GSC_MEMORY = the gsc-service-account memory file.
// node gsc-pages.mjs DAYS OUT.json
import fs from 'node:fs'; import crypto from 'node:crypto'
const SITE = 'sc-domain:gost.by'
const block = fs.readFileSync(process.env.GSC_MEMORY, 'utf8').match(/```json\n([\s\S]*?)\n```/); const key = JSON.parse(block[1])
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const now = Math.floor(Date.now() / 1000)
const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: key.token_uri, iat: now, exp: now + 3600 })}`
const jwt = `${unsigned}.${crypto.createSign('RSA-SHA256').update(unsigned).sign(key.private_key).toString('base64url')}`
const tok = (await (await fetch(key.token_uri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}` })).json()).access_token
const day = (o) => new Date(Date.now() - o * 86400000).toISOString().slice(0, 10)
const DAYS = Number(process.argv[2] || 28)
async function q(dimensions) {
  const out = []
  for (let startRow = 0; ; startRow += 25000) {
    const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' },
      body: JSON.stringify({ startDate: day(DAYS + 2), endDate: day(3), dimensions, rowLimit: 25000, startRow, dimensionFilterGroups: [{ filters: [{ dimension: 'page', operator: 'contains', expression: '/product/' }] }] }) })
    const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j))
    out.push(...(j.rows || [])); if (!j.rows || j.rows.length < 25000) break
  }
  return out
}
const pages = await q(['page']); const pq = await q(['page', 'query'])
fs.writeFileSync(process.argv[3], JSON.stringify({ from: day(DAYS + 2), to: day(3), pages, pq }))
console.log(day(DAYS + 2), '…', day(3), 'product pages', pages.length, 'page×query rows', pq.length)
