-- Business details a customer adds for the GST bill. Only new, empty columns.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "gstNumber" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "businessName" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "panNumber" TEXT;
