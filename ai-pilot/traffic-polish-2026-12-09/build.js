// node build.js <dir of admin cards> → patches.json [{id, slug, fields, had}]
const fs = require('fs');
const dir = process.argv[2];
const cards = fs.readdirSync(dir).map((f) => JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8')));
const texts = { ...require('./texts'), ...require('./keys') };
const out = [];
for (const [key, fields] of Object.entries(texts)) {
  const hit = cards.filter((c) => c.id.startsWith(key));
  if (hit.length !== 1) throw new Error(key + ': ' + hit.length);
  const c = hit[0];
  const changed = Object.fromEntries(Object.entries(fields).filter(([k, v]) => (c[k] ?? '') !== v));
  out.push({ id: c.id, slug: c.slug, fields: changed, had: Object.fromEntries(Object.keys(changed).map((k) => [k, c[k] ?? null])) });
}
fs.writeFileSync(__dirname + '/patches.json', JSON.stringify(out, null, 1));
console.log(out.length, 'cards,', out.reduce((n, p) => n + Object.keys(p.fields).length, 0), 'fields');
