// Runs INSIDE the API container, after the night of 2026-12-10 (the merges and
// moves of ff71631 must have run first — these texts describe the tree after them).
// Writes description + seoDescription through the admin PATCH and prints the
// previous values: keep that output, it is the rollback file (same script).
// node /tmp/apply.js final.json rollback.json
// A category whose text changed since 09.12 (someone edited it) is skipped, not
// overwritten: the brand fixes are built on the 09.12 text.
const fs = require('fs');
const items = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const expected = new Map(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).map((t) => [t.id, t]));
(async () => {
  const previous = []; const failed = []; let ok = 0;
  for (const t of items) {
    const before = await fetch(`http://localhost:8000/categories/${t.slug}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!before || before.id !== t.id) { failed.push({ id: t.id, slug: t.slug, why: 'category not found by slug' }); continue; }
    const was = expected.get(t.id);
    if (was && ((before.description ?? '') !== (was.description ?? '') || (before.seoDescription ?? '') !== (was.seoDescription ?? ''))) {
      failed.push({ id: t.id, slug: t.slug, why: 'text changed since 09.12, skipped' }); continue;
    }
    const r = await fetch(`http://localhost:8000/admin/categories/${t.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'x-admin-token': process.env.ADMIN_TOKEN },
      body: JSON.stringify({ description: t.description, seoDescription: t.seoDescription }),
    });
    if (r.ok) { ok++; previous.push({ id: t.id, slug: t.slug, description: before.description, seoDescription: before.seoDescription }); }
    else failed.push({ id: t.id, slug: t.slug, status: r.status, body: (await r.text()).slice(0, 200) });
  }
  console.log(JSON.stringify({ written: ok, of: items.length, failed, previous }));
})();
