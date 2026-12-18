/**
 * Refresh the homepage banners to the "every material" set in lib/data/homepage-banners.ts.
 *
 *   npx tsx --env-file=.env scripts/update-homepage-banners.ts           # dry run: shows the changes
 *   npx tsx --env-file=.env scripts/update-homepage-banners.ts --apply   # writes them
 *
 * Only the default banner ids (slide-1 ... slide-4) are written. Banners the admin created
 * themselves are left as they are. Clears no cache: the site's banner cache expires within 5 minutes.
 */
import { prisma } from "../lib/prisma";
import { HOMEPAGE_BANNERS } from "../lib/data/homepage-banners";

async function main() {
  const apply = process.argv.includes("--apply");
  const host = (() => {
    try {
      return new URL(process.env.DATABASE_URL || "").host;
    } catch {
      return "unknown";
    }
  })();
  console.log(`Database host: ${host}${apply ? "" : "  (dry run, nothing is written)"}`);

  for (const b of HOMEPAGE_BANNERS) {
    const existing = await prisma.offerBanner.findUnique({ where: { id: b.id } });
    console.log(`${existing ? "UPDATE" : "CREATE"} ${b.id}: "${existing?.title ?? "-"}" -> "${b.title}"`);
    if (apply) {
      await prisma.offerBanner.upsert({
        where: { id: b.id },
        update: { ...b, isActive: true },
        create: { ...b, isActive: true },
      });
    }
  }

  const others = await prisma.offerBanner.findMany({
    where: { id: { notIn: HOMEPAGE_BANNERS.map((b) => b.id) }, isActive: true },
    select: { id: true, title: true },
  });
  if (others.length) {
    console.log(`Left unchanged (created in admin): ${others.map((o) => `"${o.title}"`).join(", ")}`);
  }
  if (!apply) console.log("Run again with --apply to save.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
