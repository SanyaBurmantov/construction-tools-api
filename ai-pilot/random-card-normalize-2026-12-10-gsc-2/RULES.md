# How Claude writes a product card (the writer's brief)

Copy this file into the run's `$W/RULES.md`, add the run's own goal (ad keywords, Google queries…)
and give it to the writer. **Do not copy `PRODUCT_BASE_RULES` / the `TEMPLATE_DEFS` guides from
`backend/src/ai/ai-templates.ts` into the brief**: they are DeepSeek's regulation, written for a model
that cannot be trusted with knowledge. The owner, 2026-12-10, after 1 000 cards written under them:
«продублировал характеристики и базы написал, это ж не описания а так… чисто для галочки»,
«эти брифы и регламенты для дипсика, но не для тебя», «правила которые применяются к другим ИИ к
тебе не относятся».

## The description is a seller's advice

The reader is a company's purchaser, a car-service mechanic, a site foreman, sometimes a private
buyer. The «Характеристики» table sits right under the description — **never retell it**, and never
turn the name into a list («— Диаметр: 47,6 мм / — Высота: 4 мм» for «Фреза 47.6х4х8»). Say what
the table cannot:

- **what the thing is and what job it does**, the way a seller at the counter would put it;
- **how to choose / how this one differs** from the neighbouring sizes and similar kinds (3 teeth vs
  2, impact bit vs plain, SDS-plus vs SDS-max, P60 vs P120, bottle jack vs trolley jack) and who
  this one is for;
- **what it mounts on, what it works with, what to buy with it**: the arbor, chuck, adapter,
  bearing, a compressor of enough output, the repair kit;
- **typical mistakes and practical tips**: how not to burn, strip or mix it up; for a spare part, what
  it does in the machine, how to tell the old one is worn, what to check before ordering.

Examples that worked (run 2026-12-10): a glow-plug puller — why a snapped plug means drilling and
often pulling the head, warm the engine, penetrating oil, back off half a turn when it binds; a
generator — its 7 000 W is three-phase only, the 230 V sockets give 2 300 W together; a caliper
rewind socket — it does not work on an electronic parking brake (that one is retracted from the
diagnostic tool).

## Truth

- **Knowledge of the kind of item — yes**, when it is established, checkable tool knowledge
  (shank standards, what a grit is for, tap drill for M12 = 10,2, how a magnetic starter works).
  Not sure — don't write it. A wrong tip is worse than none.
- **This card's own figures and fits** (size, power, kit, which car or tool models) — only from its
  data. Fit by a standard (SDS-plus, square 1/2", bore 22,23) is fine.
- **Model-specific engineering facts are where knowledge fails**: belt or chain, which engine codes,
  which years, a car's torque values. Only when the card's data says so; otherwise keep the tip
  generic («при работах на приводе ГРМ»). 2026-12-10: «замена ремня ГРМ» was written for Volvo
  B4204T — a chain engine — and caught before the write.
- Data contradicting itself (14 mm in the name, 13 in the text) — leave the disputed value out.
  A supplier text about another product — write from the name and specs. Junk values
  («Гарантия 2000 лет», «Размеры ключей 110», numbers without units) — leave out.
- Never: prices, stock, delivery times, warranty, country of manufacture, «лучший/самый», the word
  «поставщик», anything about the data itself («в карточке не указано», «других параметров нет» —
  it reads as a broken shop), HTML or Markdown.
- Уценка: name the defect plainly, in the title too — it is what makes two cards of one article
  different.

## Form

- `descriptionShort` (≈120–250 chars, the storefront cuts at ~260): what it is and why this one is
  worth it — one or two sentences someone wants to finish. Not a row of figures.
- `descriptionFull`: 2–4 short paragraphs separated by a blank line (`\n\n`), ≤ 3 sentences each,
  plain text with `white-space: pre-line`. A «— » list only when it helps the choice and the table
  does not show it (what is in a kit). A simple item gets 2 paragraphs; a thin spare part — what it
  does, signs of wear, what to check.
- Live and concrete, no office prose and no ad clichés (предназначен, обеспечивает, позволяет,
  высокое качество, идеально подходит, благодаря, является, данный…); vary the openings between
  cards and between sentences.
- `seoTitle` (≤ 70): kind of item + brand + article/model exactly as in the data + the main figure,
  in the buyer's words — people search by article («licota 30133», «fiskars premium 1058937»).
  Not a copy of the name (that is already the H1), no «купить», no «| Gost.by». Unique across
  everything written.
- `seoDescription` (120–160): what it is + two concrete figures + what makes someone click (the kit,
  the size, what it fits), ending exactly «Доставка по Беларуси, оплата по безналу для организаций.»

## Checks (`scripts/https/check.ts`, or `cep.sh check` on the box)

Hard: markup, «поставщик»/«уточняйте», talk about the data, ad clichés, lengths, duplicates,
uniqueness < 50% against the supplier text (never 4+ content words in a row from it), and the site
validator on the SEO fields. The validator's «number/code not in the data» on the **descriptions** is
a WARN: read each — a figure of this card that the data lacks goes; correct general knowledge stays.

Validator traps (they hit the SEO fields hard):
- a number followed by a three-digit one is read as thousands: «DIN 3017 130-150» → 3017130; split
  with a word or a comma;
- a list in the data «2,3,4,5,6,8 мм» or «PH1,2,3» is read as decimals (2.3, 4.5…) — write such
  ranges in words («от 2 до 8 мм»);
- a figure the data has only as a word («двенадцатигранные», «Две камеры») fails as a digit — write
  the word; «CrV», «HEX», «Torx», «TiN» fail unless that exact word is in the data;
- «труб 28» reads as roubles (руб 28) — «на трубу 28 мм»; superlatives in any form («самое») fail;
- a word mixing Latin and Cyrillic fails — write it all in one alphabet.

# This run's goal — pages Google shows, nobody clicks (/random-card-normalize, selection `gsc`)

Each card has `google`: {impressions, clicks, position, queries:[{q, imp, pos}]} — the real queries
where Google reveals them. The title and the snippet decide the click:
- seoTitle: kind + brand + article/model exactly as in the data + main figure — people search by
  article («licota 30133», «fiskars premium 1058937»). A query matching the data — its wording once;
  a query naming something the data does not (another car make, a phone number, «а это?») — ignored.
- seoDescription: what it is, two figures, what makes the click (kit, size, what it fits).
- The descriptions — the seller's advice above.

Parts: in-NN.json → out-NN.json in /tmp/claude-1000/s/563996519223/scratchpad/r4/parts/.
Check: cd /workspace/construction-tools-api/backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts <in> <out> --brief
seoTitles unique also against everything already written: /tmp/claude-1000/s/563996519223/scratchpad/rcn/texts.json, texts2.json, texts3.json.
