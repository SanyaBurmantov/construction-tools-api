# Product copy for gost.by

Use this brief for the four product fields. Add the selection goal and any page-specific search
queries to the writer's copy. Keep DeepSeek's separate templates out of this brief.

## Start with the buying decision

A buyer may check availability and call or email a manager straight away. Read the name, SKU,
specs, original text and the closest alternative together. Identify the job, the deciding
difference and a costly mistake the buyer could avoid. Use the strongest of these in the first
screen. The storefront already shows price, stock and a copyable SKU.

- For a tool, distinguish the exact kit from a bare tool. A missing battery in a partial list
  does not prove it is sold separately. A voltage match alone cannot establish compatibility.
- For consumables, explain which dimension fits the tool and which affects the work. For a set,
  identify what is shared or supplied in multiples. For a replacement part, say what marking or
  mounting dimension to check before ordering.
- Use the actual query for this URL when it matches the item. A query is evidence of vocabulary
  only. A category visit says nothing about which individual model the visitor wanted.

## Four fields, four jobs

Write natural Russian. Keep model suffixes, units and pack sizes exact. Use plain text.

- **seoTitle** (15–70 characters). Lead with the kind, brand and exact model or article the buyer
  searches for. Put the distinguishing size, fit or kit early enough to survive truncation.
  Keep it consistent with the H1. Avoid copying it, repeating codes, «купить» and «| Gost.by»
  (added by the storefront).
- **seoDescription** (120–160). Make the opening stand alone. Identify this item and add a useful
  detail missing from the title, such as which accessory fits or what the box contains. Use
  figures only when they help the choice. Keep «Доставка по Беларуси, оплата по безналу для
  организаций.» when it fits. If that crowds out a deciding fact, use «Оплата по безналу для
  организаций.» Leave stock, price and contact details to the storefront.
- **descriptionShort** (80–260, usually 120–250). In one or two sentences, connect the job to a
  consequence of this model's design. Lead with the part that matters on a phone. Skip generic
  openings like «пригодится для работы в мастерской».
- **descriptionFull**. Use 2–4 short paragraphs separated by a blank line, up to three sentences
  each. Expand the decision with a concrete example, a comparison or a check the buyer can make
  before calling. A «— » list helps when it clarifies a kit. Avoid repeating the intro, turning
  the spec table into sentences or padding with an unrelated tutorial.

These lengths are shop conventions. Search engines may choose a passage from the page for a
specific query. Make each paragraph understandable on its own. See
[Google on snippets](https://developers.google.com/search/docs/appearance/snippet?hl=ru) and
[Yandex on titles](https://yandex.ru/support/webmaster/ru/search-results/title).

## Example · WORTEX 1329852

**seoTitle** — Набор WORTEX XLT 1329852, перфоратор и болгарка с одной АКБ

**seoDescription** — В комплект WORTEX 1329852 входят перфоратор CRH 1824-2, болгарка CAG 1812-1 E, общая батарея 18 В на 4 А·ч и зарядка. Оплата по безналу для организаций.

**descriptionShort** — Болгаркой из набора WORTEX можно нарезать профиль, а перфоратором — подготовить отверстия под крепёж в бетоне. На два инструмента в кейсе один аккумулятор.

**descriptionFull**

Если вы ставите направляющие в одиночку, сначала нарежьте профиль по разметке. Затем переставьте батарею с болгарки на перфоратор. Для бригады, где один монтажник режет профиль, пока второй бурит стену, понадобится ещё один совместимый аккумулятор XLT.

Для резки металлического профиля подберите круг по металлу диаметром до 125 мм. Бур выбирайте по размеру отверстия под крепёж. В бетоне этот перфоратор рассчитан на отверстия до 26 мм.

## Editorial review

- Read the title and meta description together, then the short and full text. Each next field
  should answer a further question. Remove filler, sales clichés and forced query repetitions.
- Compare close models side by side. If swapping the codes leaves both descriptions equally
  convincing, look for a real difference. When only colour or pack size differs, identify it
  plainly and keep shared facts consistent. Never invent different uses for identical items.
- Verify every claim in context. A matching number in the source might be the package weight,
  the cutting depth at another angle, or a feature of a different model. Flag conflicts for
  catalogue review. Skip an item if its identity or a decisive compatibility claim is unresolved.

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

## Checks with `scripts/https/check.ts`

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
