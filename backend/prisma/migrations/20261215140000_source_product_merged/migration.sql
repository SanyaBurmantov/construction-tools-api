-- Expand only: old code ignores the column.
ALTER TABLE "SourceProduct" ADD COLUMN "merged" BOOLEAN NOT NULL DEFAULT false;
