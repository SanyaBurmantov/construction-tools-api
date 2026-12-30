-- A listing page is read as ids first (products.service.ts findPage), and with
-- "id" in the index a deep page never touches the table: page 5 642 took
-- 1.6-2.5 s. The new index does everything the old one did, so the previous
-- release runs on it too.
CREATE INDEX "Product_status_listingRank_name_id_idx" ON "Product"("status", "listingRank" DESC, "name", "id");
DROP INDEX IF EXISTS "Product_status_listingRank_name_idx";
