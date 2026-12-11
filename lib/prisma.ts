import { PrismaClient } from "@prisma/client";
import { assertSnapshotUpdateAllowed } from "./pricing-server";

function createPrismaClient() {
  const base = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

  return base.$extends({
    query: {
      orderItem: {
        update({ args, query }) {
          assertSnapshotUpdateAllowed("OrderItem", args.data as Record<string, unknown>);
          return query(args);
        },
        updateMany({ args, query }) {
          assertSnapshotUpdateAllowed("OrderItem", args.data as Record<string, unknown>);
          return query(args);
        },
      },
      vendorOrderSplit: {
        update({ args, query }) {
          assertSnapshotUpdateAllowed("VendorOrderSplit", args.data as Record<string, unknown>);
          return query(args);
        },
        updateMany({ args, query }) {
          assertSnapshotUpdateAllowed("VendorOrderSplit", args.data as Record<string, unknown>);
          return query(args);
        },
      },
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma: ExtendedPrismaClient | undefined;
};

// Database Connection Security Check in Production
if (process.env.NODE_ENV === "production") {
  const dbUrl = process.env.DATABASE_URL || "";
  const isLocal =
    dbUrl.includes("localhost") ||
    dbUrl.includes("127.0.0.1") ||
    dbUrl.includes("::1");

  if (dbUrl && !isLocal) {
    const hasSsl =
      dbUrl.includes("sslmode=require") ||
      dbUrl.includes("sslmode=verify-full") ||
      dbUrl.includes("ssl=true") ||
      dbUrl.includes("sslmode=prefer");

    if (!hasSsl) {
      console.warn(
        "[SEC-WARN] [DATABASE_SSL_MISSING] Production DATABASE_URL does not explicitly mandate SSL encryption. Ensure '?sslmode=require' is appended to prevent plaintext interception."
      );
    }
  }
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Retain single Prisma instance across all server actions & route modules to prevent connection pool exhaustion
globalForPrisma.prisma = prisma;
