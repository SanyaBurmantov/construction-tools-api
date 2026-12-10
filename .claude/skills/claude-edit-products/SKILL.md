---
name: claude-edit-products
description: Rewrite product cards on gost.by with Claude itself (not DeepSeek) — pick published products (random, a category, or by a signal), write descriptionShort/descriptionFull as an expert seller's advice (not a retelling of the spec table) plus a searchable seoTitle/seoDescription, check them with the site's own validators and uniqueness, and write them to prod through the admin PATCH with a rollback and the «изменено ИИ» flag. Works over SSH or, when the box is closed, over HTTPS. Use when asked to "/claude-edit-products", «перепиши описания товаров», «обработай N товаров», «сделай уникальные описания».
---

# /claude-edit-products — Claude rewrites product cards

Arguments (all optional): `N` (default **100**), a scope — `Category.pathKey` prefixes or category
slugs, comma-separated (empty = the whole catalogue), a seed (default: today's date, so a rerun picks
other products), a stock filter. The advertised categories and the «shown in Google, not clicked»
selection have their own skill, `/random-card-normalize`.

**How to write: `WRITING.md`** (next to this file) — the description is a seller's advice: what the
thing does, how to choose it, what it works with, mistakes and tips; this card's figures only from
its data. **Not** `PRODUCT_BASE_RULES` / the template guides of `ai/ai-templates.ts`: those are
DeepSeek's regulation, and the cards written under them only retold the spec table (owner,
2026-12-10: «эти брифы и регламенты для дипсика, но не для тебя»).

**One writer, not a swarm.** One subagent writes all N cards in parts of 20 and is resumed
(SendMessage) for the next parts; it keeps its lessons that way. On 2026-11-09 ten parallel
subagents burned the 5-hour limit in minutes and left most batches half-done — don't fan out.

**Writing to prod changes the live site** and needs the owner's «да» for the run (memory
`deploy-rules`: a permission for one job does not carry to the next). Everything up to the apply
step is read-only. Within a run the owner does not want a card-by-card review (2026-12-09: «не надо
проверять каждую»): write in batches once they pass, then compare a few on the storefront API.

## What «good» means here (measured, not guessed)

- **Useful**: it answers what the table under it cannot — what for, how to choose, with what, how
  not to get it wrong. A description that is the name split into lines is a fail even when every
  check passes (owner, 2026-12-10).
- **True**: knowledge of the kind of item only when established and certain; the card's own figures
  and model fits only from its data; model-specific engineering (belt vs chain, engine codes, years)
  only from the data (`WRITING.md`).
- **Unique**: shingles of 4 content words by stems against the supplier text — under 50% is refused;
  Claude's texts reach a median of 100%. Supplier texts sit on dozens of shops (21vek, shop.by,
  toolspro.by… 93–100% copies).
- **Detector** (only on the box, often off): noisy on cards (AUC ≈ 0.5 against DeepSeek), a best
  effort, not a goal. Never game it with typos, homoglyphs, odd spacing or slang.

## Two ways to reach prod

- **SSH** (`scripts/cep.sh`: export / check / apply / mark / dequeue / cleanup, via `prod.sh`; an SSH
  key or `PROD_SSH_PASS` from the user's settings env). The box bans our address often.
- **HTTPS** (`scripts/https/`, admin API with `GOST_ADMIN_LOGIN` / `GOST_ADMIN_PASS` from the user's
  settings env; token cached in `$TMPDIR`) — what every run of 09–10.12.2026 used:
  - `export.js sections|core|gsc …` — the card shape of `export.sql`, skipping cards we or an admin
    already wrote (see the file header);
  - `check.ts` — the site's `validateAnswer` and `uniqueness` run locally from `backend/src`
    (no detector);
  - `apply.js CARDS TEXTS [--only=N] [--rollback]` — PATCH of the changed fields (locks them) and
    `POST admin/products/ai-fields` (the AI flag) in one go; skips a card written since the export.

## Steps (HTTPS form; the SSH form is `cep.sh` with the same files)

```sh
H=.claude/skills/claude-edit-products/scripts/https     # W = the session scratchpad
node $H/export.js sections 100 $(date +%F) $W/cards.json <category-slugs>   # 1, read-only; also the rollback
#   2  brief: $W/RULES.md = WRITING.md + this run's goal
#   3  one writer subagent → $W/parts/out-NN.json, [{id, descriptionShort, descriptionFull, seoTitle, seoDescription}]
(cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
  npx ts-node --transpile-only ../$H/check.ts $W/cards.json $W/texts.json --brief)   # 4, read-only
node $H/apply.js $W/cards.json $W/texts.json           # 5, writes + «изменено ИИ»
```

1. **Export.** Each card carries `supplierShort`/`supplierDescription` (what is on the site now —
   the source of facts, never a draft), `specs` (paperwork fields removed), the old SEO pair. The
   file is the **rollback**.
2. **Brief**: `WRITING.md` plus the run's goal (ad keywords, Google queries per card…).
3. **Write** — one subagent, parts of 20, each part to a full pass of the check before the next.
   Cut parts as the export grows (it saves every 25 cards) so the writer starts early. Read two
   finished cards of the first part yourself before it goes far, and the WARN lines of every part;
   ask for a report every five parts.
4. **Check** — all of a batch together (duplicates across parts, and against earlier runs' texts).
   Any card-specific claim the writer «corrected» against the data (another engine, another kind
   of item) — read it against the data before the write.
5. **Apply** in batches of ~100 as parts finish; then compare a few cards on
   `https://gost.by/api/products/<slug>` with the file.
6. **AI tasks**: a queued DeepSeek task ignores `aiLockedFields` and would overwrite the text. Check
   `GET admin/ai/tasks` for anything not `CANCELLED`/`DONE`; dequeue (`cep.sh dequeue`, SSH) if so.
   On 2026-12-10 all 25 were cancelled.
7. **Record** `cards.json`, `final.json` (what was written), `report.json`, `rollback.json` (`[{id,
   descriptionShort: supplierShort, descriptionFull: supplierDescription, seoTitle: oldSeoTitle ??
   "", seoDescription: oldSeoDescription ?? ""}]`), the brief and a README in
   `ai-pilot/<skill>-<date>/` and commit them; a re-measure date in `ToDo.md`.

**Rollback**: `node $H/apply.js cards.json rollback.json --rollback` (writes the supplier text and the
old SEO back, removes the AI flag); the fields stay in `lockedFields` — unlock them in the admin if
the supplier's updates should flow again. A supplier text longer than 3 000 characters comes back
cut (the export keeps 3 000).
