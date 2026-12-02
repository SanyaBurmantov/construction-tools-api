// Runs INSIDE the API container, after apply.js: marks the written
// descriptions as AI-written — adds descriptionShort/descriptionFull to
// Product.aiLockedFields. That is what the site reads as «изменено ИИ»: the
// plans' «Карточек с ИИ-текстами» counts it, the assistant's autopilot and the
// «ИИ не писал поле» filter skip the card (so DeepSeek never rewrites Claude's
// text), and the re-parse keeps its hands off as with any AI field.
// node /tmp/cep-mark-ai.js texts.json   (the same file apply.js wrote)
const { PrismaClient } = require('/backend/node_modules/@prisma/client');
// Marks the text fields each item carries (seoTitle/seoDescription when present).
const FIELDS = ['descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription'];
const items = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
(async () => {
  const prisma = new PrismaClient();
  let marked = 0;
  for (const t of items) {
    const fields = FIELDS.filter((f) => typeof t[f] === 'string');
    if (!fields.length) continue;
    marked += await prisma.$executeRaw`
      UPDATE "Product"
         SET "aiLockedFields" = ARRAY(SELECT DISTINCT unnest("aiLockedFields" || ${fields}::text[]))
       WHERE id = ${t.id}`;
  }
  console.log(JSON.stringify({ marked, of: items.length }));
  await prisma.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
