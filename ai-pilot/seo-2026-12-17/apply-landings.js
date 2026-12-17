#!/usr/bin/env node
// Publish category x brand landings through POST /admin/ai/assist/landings.
//   NODE_USE_ENV_PROXY=1 node ai-pilot/seo-2026-12-17/apply-landings.js PLAN.json [--only=N]
const fs = require('fs');
const { api, sleep } = require('../../.claude/skills/claude-edit-products/scripts/https/lib');

const [PLAN] = process.argv.slice(2);
const only = Number((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)) || Infinity;
if (!PLAN) {
  console.error('Usage: node apply-landings.js PLAN.json [--only=N]');
  process.exit(1);
}

const items = JSON.parse(fs.readFileSync(PLAN, 'utf8')).slice(0, only);
(async () => {
  let ok = 0, failed = 0;
  for (const item of items) {
    try {
      const res = await api('POST', 'admin/ai/assist/landings', {
        categorySlug: item.categorySlug,
        brandSlug: item.brandSlug,
        h1: item.h1,
        description: item.description,
        seoTitle: item.seoTitle,
        seoDescription: item.seoDescription,
        isPublished: true,
        model: item.model || 'agy-codex-2026-12-17',
      });
      console.log('OK', `/catalog/${item.categorySlug}/${item.brandSlug}`, `count=${res.productCount}`);
      ok++;
    } catch (e) {
      console.log('FAIL', `${item.categorySlug}/${item.brandSlug}`, e.message);
      failed++;
    }
    await sleep(300);
  }
  console.log(JSON.stringify({ ok, failed, total: items.length }));
  if (failed) process.exitCode = 1;
})();
