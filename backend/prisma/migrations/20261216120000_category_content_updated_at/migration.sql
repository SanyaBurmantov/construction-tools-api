-- Expand only: the old code never reads this column, so a rollback keeps
-- working. Null means the section's text has never been written by us.
ALTER TABLE "Category" ADD COLUMN "contentUpdatedAt" TIMESTAMP(3);

-- Backfill for the sections that already carry a text of ours (the ~640
-- written by hand since 2026-12-04). There is no record of when each was
-- edited — `Category` had no timestamp at all — and without a value here
-- their URLs would keep going into the sitemap with no `lastmod`, which is
-- exactly what kept Google from re-reading them. The deploy time is the
-- conservative stand-in: it is never earlier than the real edit.
UPDATE "Category"
SET "contentUpdatedAt" = NOW()
WHERE length(coalesce("description", '')) >= 200
   OR (
     length(btrim("seoDescription")) >= 40
     AND lower(btrim("seoDescription")) <> lower(btrim("name"))
   );
