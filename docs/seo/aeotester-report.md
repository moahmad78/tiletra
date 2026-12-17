# AEOTester report

Generated 2026-12-17 by the [AEOTester](https://aeotester.com/?utm_source=plugin&utm_medium=report) plugin, rubric v1.2.0.

| | |
|---|---|
| Live site | https://www.intrihub.com |
| Audited | 36 page(s): a sample, one page per template, from 362 URLs found |

> Sampled 36 page(s), one per template (homepage, top-level pages, and a listing plus an item from each section), from 362 URLs found. Use --pages N to change the sample size or --all to audit every page.

> Skipped 1 page(s) that robots.txt disallows for crawlers (use --ignore-robots to include them).

> Fetched live from https://www.intrihub.com with the user agent "Mozilla/5.0 (compatible; AEOTester-Audit/0.2; +https://github.com/shapito27/aeotester-site-audit)".

<details><summary>Pages in the sample</summary>

| Page | Stands in for |
|---|---|
| https://www.intrihub.com/ | homepage |
| https://www.intrihub.com/vendor | section listing /vendor/ |
| https://www.intrihub.com/vendor/apply | section item /vendor/ |
| https://www.intrihub.com/shop | section listing /shop/ |
| https://www.intrihub.com/shop/cement-concrete | section item /shop/ |
| https://www.intrihub.com/guides | section listing /guides/ |
| https://www.intrihub.com/guides/interior-material-checklist-contractors | section item /guides/ |
| https://www.intrihub.com/product/aac-lightweight-block-600x200x100mm | section item /product/ |
| https://www.intrihub.com/about | static page |
| https://www.intrihub.com/contact | static page |
| https://www.intrihub.com/bulk-orders | static page |
| https://www.intrihub.com/why-intrihub | static page |
| https://www.intrihub.com/faq | static page |
| https://www.intrihub.com/founder | static page |
| https://www.intrihub.com/pan-india-delivery | static page |
| https://www.intrihub.com/inspiration | static page |
| https://www.intrihub.com/matte-tiles-bangalore | static page |
| https://www.intrihub.com/terracotta-look-tiles | static page |
| https://www.intrihub.com/sandstone-effect-tiles | static page |
| https://www.intrihub.com/warm-travertine-tiles | static page |
| https://www.intrihub.com/honey-oak-wood-tiles | static page |
| https://www.intrihub.com/e0-grade-plywood | static page |
| https://www.intrihub.com/tiles | section listing /tiles/ |
| https://www.intrihub.com/tiles/vitrified-tiles | section item /tiles/ |
| https://www.intrihub.com/plywood | section listing /plywood/ |
| https://www.intrihub.com/plywood/marine-plywood | section item /plywood/ |
| https://www.intrihub.com/electrical | section listing /electrical/ |
| https://www.intrihub.com/electrical/wires-and-cables | section item /electrical/ |
| https://www.intrihub.com/plumbing | section listing /plumbing/ |
| https://www.intrihub.com/plumbing/cpvc-pipes | section item /plumbing/ |
| https://www.intrihub.com/hardware | section listing /hardware/ |
| https://www.intrihub.com/hardware/door-fittings | section item /hardware/ |
| https://www.intrihub.com/sanitaryware | section listing /sanitaryware/ |
| https://www.intrihub.com/sanitaryware/wash-basin | section item /sanitaryware/ |
| https://www.intrihub.com/categories | tag, category or pagination page |
| https://www.intrihub.com/product/premium-m-sand-crushed-stone | section item /product/ |

</details>

## Summary

**Score: 116 / 127 (91%) - Ready for AI**

6 points do not apply to this site and are left out of the total (max 133).

Not scored: 1 page(s) kept out of search on purpose (noindex, not in the sitemap): `https://www.intrihub.com/shop/cement-concrete`. They do not need to rank, so page checks leave them out.

| Category | Score |
|---|---:|
| AI crawler access | 18 / 18 |
| Crawlability and indexing | 18 / 18 |
| Structured data | 19.5 / 20 |
| Meta and social tags | 21 / 22 |
| Content structure and quality | 29.6 / 36 |
| Agent readiness | 10.3 / 13 (6 pts n/a) |

## Issues by points lost

### FAIL Content Freshness - 0.1 / 5 (-4.9)

`content.freshness` | assisted

No publish or modified dates found

- No publish or modified date (article:published_time, JSON-LD datePublished or <time datetime>) - `https://www.intrihub.com/:1`, `https://www.intrihub.com/vendor:1`, `https://www.intrihub.com/vendor/apply:1`, `https://www.intrihub.com/shop:1`, `https://www.intrihub.com/guides:1` and 29 more
- Pages losing points: 34 of 35

Fix: Add article:published_time and article:modified_time meta tags, or JSON-LD datePublished/dateModified.

### WARN Markdown for Agents - 0.5 / 3 (-2.5)

`agent-readiness.markdown` | assisted, inconclusive

No Markdown representation for agents: "Accept: text/markdown" returns HTML

- A request with "Accept: text/markdown" got text/html; charset=utf-8 (HTTP 200) and no working markdown alternate is advertised - `https://www.intrihub.com/:1`, `https://www.intrihub.com/vendor:1`, `https://www.intrihub.com/vendor/apply:1`, `https://www.intrihub.com/shop:1`, `https://www.intrihub.com/guides:1` and 14 more
- No markdown alternate advertised. Check live with curl -sI -H "Accept: text/markdown" https://www.intrihub.com/honey-oak-wood-tiles - `https://www.intrihub.com/honey-oak-wood-tiles:1`
- No markdown alternate advertised. Check live with curl -sI -H "Accept: text/markdown" https://www.intrihub.com/e0-grade-plywood - `https://www.intrihub.com/e0-grade-plywood:1`
- No markdown alternate advertised. Check live with curl -sI -H "Accept: text/markdown" https://www.intrihub.com/tiles - `https://www.intrihub.com/tiles:1`
- No markdown alternate advertised. Check live with curl -sI -H "Accept: text/markdown" https://www.intrihub.com/tiles/vitrified-tiles - `https://www.intrihub.com/tiles/vitrified-tiles:1`
- No markdown alternate advertised. Check live with curl -sI -H "Accept: text/markdown" https://www.intrihub.com/plywood - `https://www.intrihub.com/plywood:1`
- No markdown alternate advertised. Check live with curl -sI -H "Accept: text/markdown" https://www.intrihub.com/plywood/marine-plywood - `https://www.intrihub.com/plywood/marine-plywood:1`
- No markdown alternate advertised. Check live with curl -sI -H "Accept: text/markdown" https://www.intrihub.com/electrical - `https://www.intrihub.com/electrical:1`
- ...and 9 more finding(s)
- Pages losing points: 35 of 35

Fix: Answer "Accept: text/markdown" with a Markdown version and Content-Type: text/markdown (Cloudflare offers this as "Markdown for Agents", or use edge middleware), and advertise it with <link rel="alternate" type="text/markdown" href="..."> or a Link header.

### WARN Server-Rendered Content - 5.8 / 6 (-0.2)

`agent-readiness.server-rendered` | assisted, inconclusive, predicted from config

3 words in the server HTML - some content may depend on JavaScript

- HTML has almost no text and loads scripts: content may be rendered by JavaScript - `https://www.intrihub.com/vendor:83`, `https://www.intrihub.com/vendor/apply:83`
- No <h1> in the server HTML (if JavaScript adds one, agents never see it) - `https://www.intrihub.com/vendor:83`, `https://www.intrihub.com/vendor/apply:83`
- Pages losing points: 2 of 35

Fix: Serve the main content, <h1> and <title> in the HTML using SSR, static generation or prerendering; most AI crawlers and agents do not run JavaScript. Verify live with curl -s <url>.

## Advice (no points)

Worth knowing, but not scored: these can be deliberate choices.

### Content Signals

`ai-access.content-signals`

- robots.txt controls AI crawler access but declares no Content-Signal - `https://www.intrihub.com/robots.txt:51`

Suggestion: Add a line such as "Content-Signal: search=yes, ai-input=yes, ai-train=no" to robots.txt to state how AI may use your content (the yes/no values are your policy choice). See https://contentsignals.org/

### Content Freshness

`content.freshness`

- Page kept out of search: No publish or modified date (article:published_time, JSON-LD datePublished or <time datetime>) - `https://www.intrihub.com/shop/cement-concrete:1`

## All checks

| Check | Status | Score | Fix |
|---|---|---:|---|
| AI Bot Crawlability | PASS | 12 / 12 | auto-fix |
| llms.txt Detection | PASS | 6 / 6 | auto-fix |
| Content Signals | ADVICE | not scored | auto-fix |
| Indexability | PASS | 8 / 8 | auto-fix |
| Sitemap Detection | PASS | 5 / 5 | auto-fix |
| SSL / HTTPS | PASS | 2 / 2 | assisted |
| HTTP Behavior | PASS | 3 / 3 | assisted |
| Structured Data | PASS | 14.7 / 15 | auto-fix |
| Schema Validation | PASS | 4.8 / 5 | auto-fix |
| Meta Title | PASS | 4.5 / 5 | auto-fix |
| Meta Description | PASS | 4.7 / 5 | auto-fix |
| Open Graph | PASS | 2.9 / 3 | auto-fix |
| Twitter Cards | PASS | 2.9 / 3 | auto-fix |
| Language Tags | PASS | 3 / 3 | auto-fix |
| Mobile Friendly | PASS | 3 / 3 | auto-fix |
| Semantic Headings | PASS | 7.4 / 8 | auto-fix |
| Content Quality | PASS | 4.7 / 5 | assisted |
| Content Freshness | FAIL | 0.1 / 5 | assisted |
| Author Signals | PASS | 4.9 / 5 | assisted |
| Image Alt Text | PASS | 5 / 5 | assisted |
| Internal Linking | PASS | 3.8 / 4 | assisted |
| Accessibility | PASS | 3.7 / 4 | auto-fix |
| Server-Rendered Content | WARN | 5.8 / 6 | assisted |
| Markdown for Agents | WARN | 0.5 / 3 | assisted |
| Agent-Usable Controls | PASS | 4 / 4 | assisted |
| Agent Protocol Discovery | N/A | - | assisted |

## Notes

- Scores come from the live site as a crawler sees it: the HTML the server sends, before any JavaScript runs. Checks marked "inconclusive" could not be read (blocked, rate limited or timed out) and were not scored down.
- To fix issues, open the site's code in your coding agent (Claude Code, Codex) and run the AEOTester fix skill (`/aeotester:fix` in Claude Code) there. It shows a diff and asks before writing anything.

---

Check a live URL: https://aeotester.com/?utm_source=plugin&utm_medium=report
