/**
 * IndexNow: tell Bing, Yandex, Seznam, Naver etc. that URLs changed.
 * One POST to api.indexnow.org is shared with every IndexNow engine.
 *
 * Usage:
 *   npx tsx scripts/indexnow-submit.ts                 # every URL in the live sitemap
 *   npx tsx scripts/indexnow-submit.ts /guides/x /shop # only these paths or URLs
 *   npx tsx scripts/indexnow-submit.ts --dry-run       # print, send nothing
 *
 * Run it only after the change is live (after the 03:00 IST deploy): the
 * key file public/<key>.txt must be reachable on www.intrihub.com.
 */

const HOST = "www.intrihub.com";
const ORIGIN = `https://${HOST}`;
const INDEXNOW_KEY = "8c82d2ba6d7791595f15f6791f2dfdea";
const KEY_LOCATION = `${ORIGIN}/${INDEXNOW_KEY}.txt`;
const ENDPOINT = "https://api.indexnow.org/indexnow";
const BATCH_SIZE = 10000; // IndexNow limit per request

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": "IntriHub-IndexNow/1.0" } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

async function sitemapUrls(): Promise<string[]> {
  const xml = await fetchText(`${ORIGIN}/sitemap.xml`);
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  // A sitemap index lists child sitemaps: follow them one level down.
  if (/<sitemapindex/i.test(xml)) {
    const nested = await Promise.all(locs.map(async (l) => {
      const child = await fetchText(l);
      return [...child.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    }));
    return nested.flat();
  }
  return locs;
}

function normalise(arg: string): string {
  if (/^https?:\/\//i.test(arg)) return arg;
  return `${ORIGIN}${arg.startsWith("/") ? "" : "/"}${arg}`;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const paths = args.filter((a) => a !== "--dry-run");

  const keyFile = (await fetchText(KEY_LOCATION)).trim();
  if (keyFile !== INDEXNOW_KEY) {
    throw new Error(`Key file at ${KEY_LOCATION} does not match the key. Is it deployed yet?`);
  }

  const urls = [...new Set((paths.length ? paths.map(normalise) : await sitemapUrls()))]
    .filter((u) => new URL(u).host === HOST);

  console.log(`IndexNow: ${urls.length} URL(s)${dryRun ? " (dry run)" : ""}`);
  if (dryRun) {
    urls.slice(0, 50).forEach((u) => console.log("  " + u));
    if (urls.length > 50) console.log(`  … and ${urls.length - 50} more`);
    return;
  }

  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const urlList = urls.slice(i, i + BATCH_SIZE);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: HOST, key: INDEXNOW_KEY, keyLocation: KEY_LOCATION, urlList }),
    });
    // 200 = accepted, 202 = accepted, key validation pending
    console.log(`  batch ${i / BATCH_SIZE + 1}: HTTP ${res.status} ${res.statusText}`);
    if (res.status >= 400) {
      console.error(await res.text());
      process.exitCode = 1;
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
