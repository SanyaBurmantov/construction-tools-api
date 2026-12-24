-- Прайс Excel, который загружают в админке (price-list-import/).
CREATE TYPE "PriceListImportStatus" AS ENUM ('UPLOADED', 'READY', 'APPROVED', 'RUNNING', 'DONE', 'FAILED');

CREATE TABLE "PriceListImport" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "file" BYTEA NOT NULL,
    "kind" TEXT,
    "status" "PriceListImportStatus" NOT NULL DEFAULT 'UPLOADED',
    "priceDate" DATE,
    "summary" JSONB,
    "result" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "PriceListImport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PriceListImport_status_createdAt_idx" ON "PriceListImport"("status", "createdAt");

-- Условие цены рядом с ней: «от 100 штук любых» у резцов.
ALTER TABLE "Product" ADD COLUMN "orderNote" TEXT;
