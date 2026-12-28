-- Клики по телефону, мессенджерам и почте (traffic/).
CREATE TABLE "ContactClick" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "channel" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "visitorId" TEXT,
    "device" TEXT NOT NULL,
    "source" TEXT,

    CONSTRAINT "ContactClick_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ContactClick_createdAt_idx" ON "ContactClick"("createdAt");
