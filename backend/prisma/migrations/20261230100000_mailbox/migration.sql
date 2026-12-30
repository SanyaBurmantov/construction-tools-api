-- CreateEnum
CREATE TYPE "OutgoingMailStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "Mailbox" (
    "id" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "passwordEnc" TEXT,
    "signature" TEXT NOT NULL DEFAULT '',
    "uidValidity" TEXT,
    "lastUid" INTEGER,
    "unseen" INTEGER NOT NULL DEFAULT 0,
    "checkedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mailbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutgoingMail" (
    "id" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "status" "OutgoingMailStatus" NOT NULL DEFAULT 'DRAFT',
    "to" TEXT[],
    "cc" TEXT[],
    "subject" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "branded" BOOLEAN NOT NULL DEFAULT false,
    "inReplyTo" TEXT,
    "references" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "lockedUntil" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutgoingMail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutgoingAttachment" (
    "id" TEXT NOT NULL,
    "mailId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutgoingAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MailTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MailTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Mailbox_address_key" ON "Mailbox"("address");

-- CreateIndex
CREATE INDEX "OutgoingMail_status_scheduledAt_idx" ON "OutgoingMail"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "OutgoingAttachment_mailId_idx" ON "OutgoingAttachment"("mailId");

-- AddForeignKey
ALTER TABLE "OutgoingMail" ADD CONSTRAINT "OutgoingMail_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "Mailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutgoingAttachment" ADD CONSTRAINT "OutgoingAttachment_mailId_fkey" FOREIGN KEY ("mailId") REFERENCES "OutgoingMail"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Начальные шаблоны; дальше их правят в админке.
INSERT INTO "MailTemplate" ("id", "name", "subject", "body", "updatedAt") VALUES
(gen_random_uuid()::text, 'Коммерческое предложение', 'Коммерческое предложение gost.by', E'Здравствуйте!\n\nСпасибо за обращение. Коммерческое предложение — во вложении. Цены указаны с учётом НДС, срок действия предложения — 5 рабочих дней.\n\nЕсли нужно изменить количество или подобрать аналог, ответьте на это письмо.', CURRENT_TIMESTAMP),
(gen_random_uuid()::text, 'Счёт на оплату', 'Счёт на оплату gost.by', E'Здравствуйте!\n\nСчёт на оплату — во вложении. После поступления оплаты свяжемся с вами и согласуем доставку.\n\nЕсли реквизиты или состав заказа нужно поправить, ответьте на это письмо.', CURRENT_TIMESTAMP),
(gen_random_uuid()::text, 'Ответ на заявку', 'Ваша заявка на gost.by', E'Здравствуйте!\n\nПолучили вашу заявку, проверяем наличие и цены. Ответим в течение рабочего дня.\n\nЕсли что-то срочно — позвоните нам.', CURRENT_TIMESTAMP);
