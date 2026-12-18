-- New vendors start with "Auto-accept orders" ON.
-- Only the column default changes: existing vendors keep the value they have now.
ALTER TABLE "Vendor" ALTER COLUMN "autoAcceptOrders" SET DEFAULT true;
