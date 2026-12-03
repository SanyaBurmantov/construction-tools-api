// Runs INSIDE the API container: uploads each brand's logo through the admin
// upload (our S3, resized to webp) and writes description, SEO title/description,
// country and logo through the admin brand PATCH — the admin form's own path.
// Prints the previous values: keep that output, it is the rollback.
//   node /tmp/brands-apply.js brands.json logos-dir
// brands.json = [{ slug, description, seoTitle, seoDescription, country, logo }],
// logo = a file name in logos-dir (`<slug>.png`) or null to keep the current one.
const fs = require('fs');
const path = require('path');
const API = 'http://localhost:8000';
const headers = { 'x-admin-token': process.env.ADMIN_TOKEN };
const [file, logosDir] = process.argv.slice(2);
const items = JSON.parse(fs.readFileSync(file, 'utf8'));

(async () => {
  const all = await fetch(`${API}/admin/brands`, { headers }).then((r) => r.json());
  const list = Array.isArray(all) ? all : all.items ?? all.data ?? [];
  const previous = [];
  const failed = [];
  let ok = 0;
  for (const t of items) {
    const brand = list.find((b) => b.slug === t.slug);
    if (!brand) { failed.push({ slug: t.slug, why: 'brand not found' }); continue; }
    const patch = {
      description: t.description,
      seoTitle: t.seoTitle,
      seoDescription: t.seoDescription,
      ...(t.country ? { country: t.country } : {}),
    };
    if (t.logo) {
      const form = new FormData();
      const bytes = fs.readFileSync(path.join(logosDir, `${t.slug}.png`));
      form.append('file', new Blob([bytes], { type: 'image/png' }), `${t.slug}.png`);
      const up = await fetch(`${API}/admin/media/upload`, { method: 'POST', headers, body: form });
      if (!up.ok) { failed.push({ slug: t.slug, why: `upload ${up.status}`, body: (await up.text()).slice(0, 200) }); continue; }
      patch.logo = (await up.json()).url;
    }
    const r = await fetch(`${API}/admin/brands/${brand.id}`, {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!r.ok) { failed.push({ slug: t.slug, status: r.status, body: (await r.text()).slice(0, 200) }); continue; }
    ok++;
    previous.push({
      slug: t.slug, id: brand.id, description: brand.description ?? null, seoTitle: brand.seoTitle,
      seoDescription: brand.seoDescription, country: brand.country ?? null, logo: brand.logo ?? null,
      newLogo: patch.logo ?? null,
    });
  }
  console.log(JSON.stringify({ written: ok, of: items.length, failed, previous }));
})();
