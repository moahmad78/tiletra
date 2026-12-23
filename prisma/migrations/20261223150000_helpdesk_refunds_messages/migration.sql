-- Help desk refunds + customer messages. Adds new tables only; no existing table is changed.
-- Apply BEFORE deploying the code that uses them (order cancellation refunds use "OrderRefund" too).
CREATE TABLE IF NOT EXISTS "OrderRefund" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "returnRequestId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "paidPaise" INTEGER NOT NULL,
    "razorpayPaymentId" TEXT,
    "razorpayRefundId" TEXT,
    "reference" TEXT,
    "notes" TEXT,
    "error" TEXT,
    "createdBy" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3),
    "notifiedPendingAt" TIMESTAMP(3),
    "notifiedDoneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrderRefund_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OrderRefund_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OrderRefund_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "OrderRefund_idempotencyKey_key" ON "OrderRefund"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "OrderRefund_razorpayRefundId_key" ON "OrderRefund"("razorpayRefundId");
CREATE INDEX IF NOT EXISTS "OrderRefund_orderId_idx" ON "OrderRefund"("orderId");
CREATE INDEX IF NOT EXISTS "OrderRefund_returnRequestId_idx" ON "OrderRefund"("returnRequestId");
CREATE INDEX IF NOT EXISTS "OrderRefund_status_idx" ON "OrderRefund"("status");

CREATE TABLE IF NOT EXISTS "OrderSupportMessage" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "templateName" TEXT,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "externalMessageId" TEXT,
    "sentBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrderSupportMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OrderSupportMessage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "OrderSupportMessage_idempotencyKey_key" ON "OrderSupportMessage"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "OrderSupportMessage_externalMessageId_key" ON "OrderSupportMessage"("externalMessageId");
CREATE INDEX IF NOT EXISTS "OrderSupportMessage_orderId_createdAt_idx" ON "OrderSupportMessage"("orderId", "createdAt");

CREATE TABLE IF NOT EXISTS "WhatsAppInbound" (
    "phone" TEXT NOT NULL,
    "lastInboundAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WhatsAppInbound_pkey" PRIMARY KEY ("phone")
);

-- Bulk messages, uploaded lists, stop list and calling.
CREATE TABLE "OutreachCampaign" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "templateName" TEXT,
    "language" TEXT,
    "values" JSONB,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'sending',
    "pauseReason" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachCampaign_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutreachRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "error" TEXT,
    "externalMessageId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachRecipient_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutreachOptOut" (
    "address" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutreachOptOut_pkey" PRIMARY KEY ("address")
);

CREATE TABLE "OutreachList" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutreachList_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutreachContact" (
    "id" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "phone" TEXT,
    "email" TEXT,

    CONSTRAINT "OutreachContact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CallLog" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "result" TEXT NOT NULL,
    "note" TEXT,
    "callBackAt" TIMESTAMP(3),
    "calledBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CallLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OutreachCampaign_idempotencyKey_key" ON "OutreachCampaign"("idempotencyKey");

CREATE INDEX "OutreachCampaign_createdAt_idx" ON "OutreachCampaign"("createdAt");

CREATE UNIQUE INDEX "OutreachRecipient_externalMessageId_key" ON "OutreachRecipient"("externalMessageId");

CREATE INDEX "OutreachRecipient_campaignId_status_idx" ON "OutreachRecipient"("campaignId", "status");

CREATE UNIQUE INDEX "OutreachRecipient_campaignId_address_key" ON "OutreachRecipient"("campaignId", "address");

CREATE INDEX "OutreachContact_listId_idx" ON "OutreachContact"("listId");

CREATE INDEX "CallLog_phone_createdAt_idx" ON "CallLog"("phone", "createdAt");

CREATE INDEX "CallLog_callBackAt_idx" ON "CallLog"("callBackAt");

ALTER TABLE "OutreachRecipient" ADD CONSTRAINT "OutreachRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "OutreachCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OutreachContact" ADD CONSTRAINT "OutreachContact_listId_fkey" FOREIGN KEY ("listId") REFERENCES "OutreachList"("id") ON DELETE CASCADE ON UPDATE CASCADE;
