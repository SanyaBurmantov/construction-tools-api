---
name: google-top-products
description: Rewrite the product cards of gost.by that Google already shows in its top 20 (Search Console, average position ≤ 20 over 28 days), in waves by impressions — the texts (descriptionShort, descriptionFull, seoTitle, seoDescription) written by Claude from the card's own data, checked with the site's validators, written through the admin API with a rollback and a re-measure date. Use for /google-top-products, «улучши то, что в топ-20 Google», «товары из Search Console», «следующая волна, N–M показов».
---

# /google-top-products — product pages already in Google's top 20

**The point** (owner, 2026-12-15): a page Google shows on the first two pages
is in the index and in the results; a useful, searchable text can lift it to
clicks. Products only — categories are `/google-top-categories` (the
advertised ones bring ad traffic and are left out there by default).

Arguments: `MIN MAX` — the wave by impressions over 28 days (first run: ≥ 10,
then 5–9, then 3–4); `--exclude=REGEX` on the slug (default: used goods,
`b-u`). Steps 1–3 are read-only; step 4 writes to prod and needs the owner's
«да» for the run — a request like «давай следующую волну» is that «да».

`H=.claude/skills/claude-edit-products/scripts/https` (export, check, apply —
shared with every product rewrite), `SK=.claude/skills/google-top-products/scripts`,
`W` = the session scratchpad. Credentials: `GOST_ADMIN_LOGIN/PASS` and `GOST_PROXY` from
`~/.claude/settings.json` → `env` (export them into the shell without
printing). The site is reached only through `GOST_PROXY` (owner, 2026-12-17):
`lib.js` routes every request through it; a manual check is `curl -x "$GOST_PROXY"`; `GSC_MEMORY` = the gsc-service-account memory file.

## 1. Pick (read-only)

```sh
GSC_MEMORY=<memory>/gsc-service-account.md node $SK/gsc-top.mjs product MIN MAX $W   # → $W/gsc.json, $W/list.txt
node $H/export.js list $W/list.txt $W/gsc.json $W/cards.json                          # ~1 s a card
```

On 15.12 (window 15.11–12.12): 7 307 products in the top 20, nearly all with
1–2 impressions; ≥ 10 — 79, 5–9 — 328. `export.js list` keeps every card,
so sort them:

- **Written already** (all four fields in `aiFields`) — **keep**: earlier runs
  are being re-measured, a new text breaks their comparison. 48 of 78 on 15.12.
- **No data** (no description and no specs that say what the item is) — skip
  and list: a long text would be invented. 5 of 30 on 15.12.
- A field an admin or an earlier run wrote well (`locked`, not a supplier
  echo) — keep it: copy its exported value, `check.ts` and `apply.js` skip it.
- The rest is the run. Out of stock is fine — the page is shown either way.

## 2. Write

The brief is [WRITING.md](../claude-edit-products/WRITING.md); the facts are
the card's own (name, specs, supplier text, category path) and general
knowledge of the kind of item. Per card:

- **The query.** `google.queries` first (often empty — Google hides rare
  queries); otherwise how the kind is searched: type + brand + model, the
  vehicle or engine code for service tools, the size for consumables.
  A query for **another** model (Scangrip «sps7» on the MAG lamp) is not ours.
- **What the buyer decides**: will it fit my car or engine (list the models
  and codes the supplier gives, tell them to check the code on the block),
  what lies in the case (only the composition the data names), how long a
  gas heater runs on a cylinder, what the size changes.
- **Twins** — one item under two brands (JBC 7909 / RockFORCE RF-7909) gets
  two different texts, each naming the other.
- **Correct the supplier, don't repeat it**: a wrong code (K9Q for 1.9 dCi)
  is left out, not copied and not «fixed» from memory.
- Never country, warranty, price, stock, «поставщик», «уточняйте».

Up to ~30 cards per part; write them into `$W/texts.json` —
`[{id, descriptionShort, descriptionFull, seoTitle, seoDescription}]`.
Run `check.ts` on `cards.json` limited to the ids written:

```sh
(cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
  npx ts-node --transpile-only ../$H/check.ts $W/cards-w.json $W/texts.json --brief)
```

Fix every FAIL (stock phrases «позволяет», «лучше», «удобство»; «>»
counts as markup; a Latin word or number not in the data — «LED», «PSA»,
«220 В» where the data says 100–240). Read every WARN: years expanded from
«(92-97)», rounded weights, a twin's brand, correct general facts stay.

## 3. Queue

`GET admin/ai/tasks?entity=PRODUCT&page=N` — every page; a task that is not
DONE / CANCELLED would overwrite the new text. None on 15.12.

## 4. Publish

```sh
node $H/apply.js $W/cards-w.json $W/texts.json --only=1   # then open the page: <title>, meta, both texts
node $H/apply.js $W/cards-w.json $W/texts.json            # the rest; the first is skipped as «changed»
```

`apply.js` sends only changed fields (they get locked against the re-parse)
and flags them «изменено ИИ».

## 5. Record

`ai-pilot/google-top-products-<date>-<wave>/`: `list.txt`, `cards.json` (the
ids written — the before and the Google baseline), `final.json`,
`rollback.json` (`[{id, descriptionShort: supplierShort, descriptionFull:
supplierDescription, seoTitle: oldSeoTitle ?? "", seoDescription:
oldSeoDescription ?? ""}]`), `README.md` (picked / kept / skipped and why,
corrections against the data). A row in `ToDo.md` § 2 three weeks out;
commit and push `master` (no deploy — the texts are already live).
**Rollback**: `node $H/apply.js cards.json rollback.json --rollback`.

First run: `ai-pilot/traffic-polish-2026-12-15-gsc-top20/` (≥ 10 impressions, 24 written).
