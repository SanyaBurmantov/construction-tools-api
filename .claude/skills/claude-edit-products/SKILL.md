---
name: claude-edit-products
description: Write or audit Russian product descriptions, SEO titles and meta descriptions for gost.by. Use for «SEO-описания товаров», «перепиши карточки», «сделай уникальные описания» and /claude-edit-products. Covers selection, editorial review, local validation and separately approved publication.
---

# /claude-edit-products — Claude rewrites product cards

Arguments (all optional): `N` (default **100**), a scope — `Category.pathKey` prefixes or category
slugs, comma-separated (empty = the whole catalogue), a seed (default: today's date, so a rerun picks
other products), a stock filter. The advertised categories and the «shown in Google, not clicked»
selection have their own skill, `/random-card-normalize`.

Read [WRITING.md](WRITING.md) before writing or reviewing. For a normal card rewrite, deliver
all four fields. Assess existing text for usefulness even when already populated. Respect locks,
preserve sound editorial work and report what was retained. A request to review the skill or
draft examples stops before publication. For a narrower request, keep the patch within scope.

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
- **Verified** — every fact of the model comes from its card (name, brand, specs, old text, photo,
  category path) or, where [WRITING.md](WRITING.md) §1 asks for it (set contents, compatibility,
  exact variant, thin or contradictory data), from the manufacturer's document for the exact
  article, with the evidence or the gap recorded. Never infer a full kit from a partial list.
- **Unique**: shingles of 4 content words by stems against the supplier text — under 50% is refused;
  Claude's texts reach a median of 100%. Supplier texts sit on dozens of shops (21vek, shop.by,
  toolspro.by… 93–100% copies).
- **Detector** (only on the box, often off): noisy on cards (AUC ≈ 0.5 against DeepSeek), a best
  effort, not a goal. Never game it with typos, homoglyphs, odd spacing or slang.

## Two ways to reach prod

- **SSH** (`scripts/cep.sh`: export / check / apply / mark / dequeue / cleanup, via `prod.sh`; an SSH
  key or `PROD_SSH_PASS` from the user's settings env). Closed from Claude's sandbox since
  December 2026 — for a run from the owner's machine only.
- **HTTPS** (`scripts/https/`, admin API with `GOST_ADMIN_LOGIN` / `GOST_ADMIN_PASS` from the user's
  settings env; token cached in `$TMPDIR`) — what every run of 09–10.12.2026 used:
  - `export.js sections|core|gsc|list …` — the card shape of `export.sql` plus `categoryTrail`,
    `photos` and the locks; the first three skip cards we or an admin already wrote, `list` (a given
    list of slugs, `/traffic-polish`) keeps them (see the file header);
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
# After approval and steps 4–5 below
node $H/apply.js $W/cards.json $W/texts.json           # 6, writes + «изменено ИИ»
```

1. **Export.** Each card carries `supplierShort`/`supplierDescription` (what is on the site now —
   the source of facts, never a draft), `specs` (paperwork fields removed), the old SEO pair; over
   HTTPS also `categoryTrail` (the path by names) and up to three `photos` — download and look at one
   when the name and specs leave the form unclear. The file is the **rollback**.
2. **Research and brief** — include `WRITING.md`, the selection goal, the search intent and,
   where one was checked, the manufacturer evidence for each SKU. If official facts extend the export, use a separate
   `check-cards.json` for validation. Keep `cards.json` for publication and rollback.
3. **Write** — one subagent, parts of 20, each part to a full pass of the check before the next.
   Start as the export grows. Review a pair of similar cards against their sources using
   WRITING.md before scaling up. Ask for a report every five parts.
4. **Check** — combine the parts and run the local checker on all four fields per card, even
   when using SSH for publication. Check against earlier runs separately. For partial edits,
   review the merged result and send only approved changes. Resolve failures and inspect every
   warning before publishing. Report missing fields and skipped IDs separately. The checker
   only sees submitted rows and cannot establish that the advice fits the model.
5. **Before writing**, check all pages of `GET admin/ai/tasks`. Pending jobs can overwrite
   locked fields. Resolve conflicts for affected products before proceeding. Recheck live
   texts and locks, including SEO fields. Save full originals if the export truncated them.
6. **Apply** approved changes in batches of ~100. Compare the resulting fields with
   `https://gost.by/api/products/<slug>`, confirm AI flags and spot-check rendered HTML
   including title, meta description and both visible descriptions. Allow for page caching.
7. **Record** `cards.json`, `final.json` (what was written), `report.json`, `rollback.json` (`[{id,
   descriptionShort: supplierShort, descriptionFull: supplierDescription, seoTitle: oldSeoTitle ??
   "", seoDescription: oldSeoDescription ?? ""}]`), per-SKU sources, the brief and a README in
   `ai-pilot/<skill>-<date>/` and commit them; a re-measure date in `ToDo.md`.

**Rollback**: `node $H/apply.js cards.json rollback.json --rollback` (writes the supplier text and the
old SEO back, removes the AI flag); the fields stay in `lockedFields` — unlock them in the admin if
the supplier's updates should flow again. A supplier text longer than 3 000 characters comes back
cut (the export keeps 3 000).
