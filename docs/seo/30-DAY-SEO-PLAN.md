# IntriHub: 30-din SEO + GEO + AEO plan

**Shuru:** 17 Dec 2026 · **Khatam:** 15 Jan 2027
**Goal:** Google (Search, AI Overviews), ChatGPT, Perplexity, Gemini, Bing Copilot, sab jagah "building materials / tiles / hardware online Bangalore" type searches mein IntriHub dikhe.

**Starting point (17 Dec):** AEOTester score 116/127 (91%), SEO health 64/100 (16 Dec audit). Sabse bade gaps: off-site brand presence lagbhag zero, category × area pages 91% duplicate, product data kamzor, Google Business Profile nahi.

**Kaun kya karega**
- **Claude:** code, content likhna, audits, schema, deploy. Roz subah ka scheduled task us din ke Claude tasks karta hai aur report deta hai.
- **Aap:** jo kaam sirf account owner kar sakta hai (Google/Bing accounts, Business Profile, listings, posting, faisle). Har din ki list mein "Aap" ke tasks hain.

**Rules (daily task ke liye)**
- Har code change ke baad `npx tsc --noEmit`, `npm run seo:check` aur `npm run build` pass hone chahiye. Fail ho toh push mat karo.
- Prices, specs, reviews, numbers kabhi invent mat karo. Sirf site/DB/catalog ka asli data ya user ka diya data.
- Hidden text, keyword stuffing, fake reviews, doorway pages nahi.
- Har din ke end mein yahan us din ke boxes tick karo aur `## Log` mein 2-3 line likho.

---

## Week 1: Technical foundation (17–23 Dec)

### Day 1 · 17 Dec (Wed): Scan + quick fixes
- [x] Claude: AEOTester audit (live site) → `docs/seo/aeotester-report.md`
- [x] Claude: guides ki `dateModified` har view par "abhi" ban jaati thi (view counter `@updatedAt` bump karta tha). Fix: raw SQL increment, "now" fallback hataya
- [x] Claude: `/vendor/apply` server HTML mein khaali tha (vendor layout "Loading…" dikhata tha). Public pages ab seedha render
- [x] Claude: homepage meta description 167 → 156 chars
- [ ] Aap: Google Search Console → Sitemaps → `sitemap.xml` resubmit
- [ ] Aap: Search Console → URL Inspection → `/electrical-material-provider-india` → Request indexing
- [ ] Aap: Bing Webmaster Tools par site add karo (Search Console se import, 2 minute)

### Day 2 · 18 Dec (Thu): Crawlers + IndexNow
- [x] Claude: `app/robots.ts` ko `app/robots.txt/route.ts` mein badlo taaki `Content-Signal: search=yes, ai-input=yes, ai-train=yes` likh sakein; `scripts/seo-check.ts` update karo
- [x] Claude: OAI-SearchBot, ChatGPT-User, Bingbot, Applebot-Extended ke explicit rules
- [x] Claude: IndexNow key file (`public/<key>.txt`) + `scripts/indexnow-submit.ts` (sitemap ke URLs Bing/Yandex ko bhejta hai)
- [ ] Aap: Bing Webmaster verify ho gaya ho toh batao

### Day 3 · 19 Dec (Fri): Duplicate area pages ka faisla
- [x] Claude: har category × area page ka similarity data + recommendation (`docs/seo/area-pages-review.md`)
- [x] Aap: faisla: (A) har area ka sirf 1 page index, baaki noindex; ya (B) top 20 pages par unique content
- [x] Claude: faisla implement + sitemap update

### Day 4 · 20 Dec (Sat): "Dukan" keyword pages 1/3
- [x] Claude: IndexNow submit dobara chalao (`npx tsx scripts/indexnow-submit.ts`). 19 Dec ko 403 SiteVerificationNotCompleted aaya tha kyunki key file usi din live hui thi
- [x] Claude: 20 keyword landing pages (homepage clone + sirf H1 alag) mein se 7 par dikhne wala unique intro (Hinglish + English), local FAQs, internal links

### Day 5 · 21 Dec (Sun): "Dukan" pages 2/3
- [x] Claude: agle 7 pages

### Day 6 · 22 Dec (Mon): "Dukan" pages 3/3
- [x] Claude: aakhri 8 pages (asal mein 22 keyword pages hain, 20 nahi); jo page unique nahi ban sakta use homepage par 301

### Day 7 · 23 Dec (Tue): Week 1 review
- [x] Claude: AEOTester + crawl dobara, score compare, `docs/seo/week-1-report.md`
- [ ] Aap: Search Console → Pages (Indexing) report ka screenshot bhejo

## Week 2: Brand entity + GEO (24–30 Dec)

### Day 8 · 24 Dec (Wed): Google Business Profile
- [x] Claude: GBP ke liye description (750 chars), categories, services list, 5 starter posts (`docs/seo/gbp-kit.md`)
- [ ] Aap: profile pehle se bana aur verified hai (24 Dec ko pata chala), naya mat banao. `docs/seo/gbp-kit.md` ki checklist karo (address, service area, hours, description, posts)

### Day 9 · 25 Dec (Thu): Social profiles + sameAs
- [ ] Aap: links bhejne ki zaroorat nahi, asli Instagram, Facebook, LinkedIn mil gaye (25 Dec). `docs/seo/social-bios.md` ki list karo; batao ki YouTube `@intrihub` aapka hai ya nahi
- [x] Claude: `lib/siteConfig.ts` `SOCIAL_LINKS` bharo, bios likho (same NAP)

### Day 10 · 26 Dec (Fri): Citations (NAP)
- [x] Claude: Justdial, IndiaMART, Sulekha, TradeIndia, Bing Places ke liye copy-paste kit (`docs/seo/citations-kit.md`)
- [ ] Aap: listings submit karo (har jagah naam, address, phone bilkul same)

### Day 11 · 27 Dec (Sat): Product data cleanup
- [ ] Claude: kachre product names/attributes ki list + suggested sahi naam (`docs/seo/product-fixes.md`), jaise `important-granite-3257`, `sadarali-7912`, AAC block par "Vitrified"
- [ ] Aap: admin panel mein naam/attributes update karo (ya Claude ko DB update ki permission do)

### Day 12 · 28 Dec (Sun): Unique product descriptions
- [ ] Claude: 24 products jinki description same hai ("Engineered for maximum reliability…") unke liye unique, factual descriptions (catalog data se)
- [ ] Aap: admin mein paste / approve

### Day 13 · 29 Dec (Mon): Markdown for AI agents
- [ ] Claude: guides aur key pages ke liye `Accept: text/markdown` par Markdown response + `<link rel="alternate" type="text/markdown">`; `llms-full.txt`

### Day 14 · 30 Dec (Tue): Week 2 review + AI visibility
- [ ] Claude: web par brand mentions check, AI-search style queries ki list jahan IntriHub dikhna chahiye, AEOTester dobara
- [ ] Aap: ChatGPT/Perplexity/Gemini mein 5 queries poocho, screenshot bhejo (list Claude dega)

## Week 3: Content jo cite ho (31 Dec – 6 Jan)

### Day 15 · 31 Dec (Wed): Keyword research + calendar
- [ ] Claude: Bangalore building-material keywords, intent, SERP check; `docs/seo/content-calendar.md`

### Day 16 · 1 Jan (Thu): Guide: tiles price per sq ft in Bangalore
- [ ] Claude: guide sirf IntriHub catalog ke asli prices se (table + top par 50-word direct answer + FAQ)

### Day 17 · 2 Jan (Fri): Guide: AAC blocks vs red bricks
- [ ] Claude: comparison table, cost per sq ft wall (catalog prices), FAQ

### Day 18 · 3 Jan (Sat): Guide: cement brands & price in Bangalore
- [ ] Claude: catalog ke cement products se

### Day 19 · 4 Jan (Sun): Guide: bathroom fittings checklist
- [ ] Claude: checklist + internal links to sanitaryware/plumbing

### Day 20 · 5 Jan (Mon): Purane 12 guides ko "answer-first" banao
- [ ] Claude: har guide ke top par 40–60 words ka seedha jawab, FAQ, "last updated" date (asli)

### Day 21 · 6 Jan (Tue): Week 3 review
- [ ] Claude: indexing status, naye guides IndexNow se submit, report

## Week 4: Authority + speed + conversion (7–15 Jan)

### Day 22 · 7 Jan (Wed): Internal linking
- [ ] Claude: guides ↔ categories ↔ products link matrix, orphan check

### Day 23 · 8 Jan (Thu): Speed (TTFB)
- [ ] Claude: nginx HTML caching for ISR pages (VPS par, aapki permission ke saath); target TTFB < 600ms
- [ ] Aap: VPS change ki permission

### Day 24 · 9 Jan (Fri): Images
- [ ] Claude: jin products par generic category image hai unki list; OG images plan
- [ ] Aap: asli product photos upload

### Day 25 · 10 Jan (Sat): Guide: plywood grades (BWP vs BWR vs MR)
- [ ] Claude

### Day 26 · 11 Jan (Sun): Guide: modular switch brands comparison
- [ ] Claude

### Day 27 · 12 Jan (Mon): Community answers
- [ ] Claude: Reddit (r/bangalore, r/IndianHomeImprovement) aur Quora ke 10 sawaalon ke helpful jawab drafts (spam nahi, disclosure ke saath)
- [ ] Aap: apne account se post karo

### Day 28 · 13 Jan (Tue): Reviews
- [ ] Claude: delivered orders ke customers ke liye GBP review request WhatsApp/email template
- [ ] Aap: bhejo (sirf asli customers ko, koi incentive nahi)

### Day 29 · 14 Jan (Wed): Full re-audit
- [ ] Claude: SEO audit + AEOTester + crawl, 16 Dec se compare

### Day 30 · 15 Jan (Thu): 30-din report + agla plan
- [ ] Claude: report (kya badla, rankings/indexing, kya kaam aaya) + 60-din plan

---

## Log
- **17 Dec (Day 1):** AEOTester live scan 116/127 (91%). Guide dates, vendor/apply SSR, homepage description fix. Plan bana, daily scheduled task set.
- **19 Dec (Day 2 + 3):** Day 2 pichle din nahi chala tha, aaj kiya: `app/robots.txt/route.ts` (Content-Signal + OAI-SearchBot, ChatGPT-User, Bingbot, Applebot-Extended, Claude/Perplexity user bots), IndexNow key + `scripts/indexnow-submit.ts` (deploy ke baad chalana hai). Day 3: `docs/seo/area-pages-review.md` (110 pages, same area ke 5 category pages 74% same; recommendation A). "Udupi, Udupi" jaisa repeat H1 50 pages par fix. Implementation owner ke A/B faisle ka intezaar.
- **19 Dec (shaam):** Day 2-3 live check: robots.txt Content-Signal live, IndexNow key file live (200). IndexNow submit 403 (verification pending), Day 4 mein retry. Area pages: owner ke A/B faisle aur delivery-area sawaalon ka intezaar.
- **19 Dec (raat):** Owner ne Option A chuna. 22 `/areas/<area>` hub pages bane; sirf Bengaluru ke 12 index (sitemap mein), bahar ke 10 shehar `noindex` jab tak owner delivery confirm na kare (`lib/area-hubs.ts` → `INDEXABLE_AREA_CITIES`). Sab `/shop/<category>/<area>` pages `noindex, follow` aur sitemap se bahar. seo-check mein 2 naye checks.
- **19 Dec (deploy):** Option A live (`465a92e`). Sitemap 214 URLs (12 area hubs, 0 category × area). IndexNow submit HTTP 200 (verification ho gayi).
- **20 Dec (Day 4):** IndexNow retry ho gaya. 7 keyword pages ka content likha gaya par us din commit/push nahi hua; Day 5 run mein check karke saath push kiya.
- **21 Dec (Day 4 + 5):** 14/22 keyword landing pages par visible H1, 40-60 word answer, Hinglish intro, FAQ (FAQ schema usi se), table, internal links (`lib/seo-keyword-content.ts`, `components/seo/KeywordLandingContent.tsx`). Sitemap lastmod per page. seo-check mein 7 naye checks, jisme har internal link asli route hai ya nahi. Baaki 8 pages Day 6 mein.
- **21 Dec (owner):** Owner ne confirm kiya ki Bengaluru ke bahar ke 10 shehron mein delivery hoti hai. Unke area hubs ab index + sitemap mein (`INDEXABLE_AREA_CITIES`). Same-Day Dispatch (sand/bricks) wala sawaal abhi khula hai.
- **21 Dec (deploy):** `37a1b82` live (14 keyword pages + 22 area hubs). Sitemap 224 URLs, IndexNow HTTP 200. Daily task mein ab Search Console step bhi hai (sitemap, Request indexing, indexing report); owner ka browser pane mein Google sign-in baaki.
- **22 Dec (Search Console, pehli baar):** Owner ne browser pane mein sign in kiya. 1,014 indexed / 195 not indexed (data 18 Dec tak). Manual actions + security: saaf. Fix (`dbf48ea`): khaali-target 307 redirect bug (`lib/redirects.ts`), 301 records ab 308, missing guide 404 (pehle homepage redirect), 10 purane 404/redirect-error URLs ko 301, `/help` robots se unblock. Sitemap resubmit (226). Validate fix: Redirect error, Blocked by robots.txt, Indexed-though-blocked. Request indexing: 10 shehron ke area hubs. Performance 28 din: 269 clicks, 54.4K impressions, avg position 6.7; "tiles" 16.7K impressions par sirf 3 clicks. AI features (3 mahine): 150 clicks, 24.9K impressions, top: M-Sand aur ACC cement product pages. Owner ke liye faisla: 17 categories (electricals-wires, sanitaryware-bath, plumbing-tanks, paint-finishes, cement-concrete, steel-rebar...) abhi noindex hain.
- **22 Dec (Day 6):** Aakhri 8 keyword pages likhe (`lib/seo-keyword-content.ts`): same-day delivery, construction material shop, hardware tools, tiles + plywood, wholesale/bulk, sanitary + plumbing, electrical goods, building material store. Ab 22/22 pages unique hain, koi 301 ki zaroorat nahi padi. Same-day page sirf 60-min (in-stock) wala claim karta hai; "Same-Day Dispatch" sawaal abhi bhi owner ke paas. Wholesale page bulk orders page ke facts (₹25,000+ bulk pricing, BOQ quote, phased delivery) par hai. IndexNow 229 URLs, HTTP 200.
- **22 Dec (Search Console, Day 6 run):** Sitemap resubmit, Success, 229 discovered. Request indexing: daily quota khatam (subah 10 area hubs bheje the); `/online-hardware-dukan-bangalore` pehle se indexed. Pages: 1,014 indexed / 195 not indexed (data abhi bhi 18 Dec tak), naya bug nahi. Performance 7 din (14-20 Dec): 79 clicks, 19.1K impressions, CTR 0.4%, avg position 6.6; top queries: intrihub, adani acc cement price, cement price, kajaria tiles, m sand price in bangalore.
- **23 Dec (Day 7):** Week 1 review: `docs/seo/week-1-report.md`. AEOTester 116/127 (17 Dec jitna hi); 230/230 sitemap URLs 200, canonical/noindex/schema error 0. Fix: `/about` ka 404 vendor link, 30 redirect wale category links, 9 lambi + 11 patli meta descriptions, seo-check mein description length check. Live check theek, 22 Dec ke changes live, IndexNow 230 URLs HTTP 200. **Owner ka faisla chahiye:** 22 keyword pages ka text abhi bhi homepage se 85-91% same hai kyunki neeche poora homepage render hota hai; un sections ko hatana hai ya nahi.
- **23 Dec (Search Console):** skip, browser pane mein Google sign-in nahi tha. Sitemap resubmit aur Request indexing (22 Dec ke 8 keyword pages) agle run mein.
- **24 Dec (Day 8):** `docs/seo/gbp-kit.md`: Google profile pehle se verified hai (3 reviews, 31 posts), isliye kit 6 gaps + description + services + 5 posts deta hai. Profile mein kuch badla nahi. **Bada bug fix:** products DB mein purane category slugs (`tiles-stone`, `adhesives-sealants-waterproofing`, `lighting`...) par hain aur category page sirf naya slug dhoondhta tha, isliye sitemap ke 49 products mein se sirf 8 category pages par dikhte the. Ab `getCategorySlugFamily()` purane slugs bhi dhoondhta hai (`lib/actions/products.ts`, `app/sitemap.ts`). Local DB nahi hai, isliye asar deploy ke baad live check karna hai: `/shop/waterproofing-adhesives` aur `/shop/lights-lighting` par products aur `index` hona chahiye.
- **24 Dec (naya design):** 23 Dec raat ka shop redesign live. 230/230 sitemap URLs 200, canonical/noindex/schema/H1 error 0. Redesign se seo-check toot gaya tha aur category pages se 18 landing pages ke links hat gaye the; links wapas (`lib/data/category-links.ts`), seo-check mein 3 naye category checks, footer check naye wording par. IndexNow 230 URLs HTTP 200.
- **24 Dec (Search Console):** skip, browser pane mein Google sign-in nahi tha. Baaki: sitemap resubmit, 22 Dec ke 8 keyword pages aur (deploy ke baad) adhesives + lights category pages ki Request indexing.
- **24 Dec (Day 11 ke liye):** cement, M-sand aur Araldite products "tiles" category mein pade hain, unki sahi category admin mein set karni hai. Test product `live-pricing-test-tile-1796991627185` live `/shop` par dikh raha hai, hatana hai.
- **25 Dec (Day 9):** Asli social profiles khol kar aur connected accounts se check kiye: Instagram `intrihub_`, Facebook page `61594353865738`, LinkedIn `company/intrihub`. Footer ke Instagram, Facebook aur X links aise pages par ja rahe the jo khulte nahi; pehle do theek, X hataya. `SOCIAL_LINKS` ab organization `sameAs` (pehle khaali tha) aur footer dono ko chalata hai; founder ke `sameAs` se company ka LinkedIn hataya. seo-check mein 2 naye checks. Bios: `docs/seo/social-bios.md`. YouTube `@intrihub` ki ownership owner se poochni hai, isliye `sameAs` mein nahi.
- **25 Dec (live check):** Day 8 ka category fix live: `/shop/waterproofing-adhesives` par 7 aur `/shop/lights-lighting` par 2 products, dono `index`. 233 sitemap URLs crawl kiye: 231 theek, homepage aur `/shop` crawl mein ek baar timeout hue par dobara 200 aaye. IndexNow 233 URLs HTTP 200. Test product `live-pricing-test-tile-1796991627185` abhi bhi `/shop` par hai.
- **25 Dec (Search Console):** skip, browser pane mein Google sign-in nahi tha. Baaki: sitemap resubmit; Request indexing 22 Dec ke 8 keyword pages, adhesives + lights category pages, aur homepage (sameAs).
- **26 Dec (Day 10):** `docs/seo/citations-kit.md`: Bing Places, IndiaMART, Justdial, Sulekha, TradeIndia ke liye same NAP, 3 descriptions, categories, 10 products, steps, tracker. Koi account ya listing nahi banayi. Site par purana address (Janapriya Layout, 560114) do jagah tha: `/building-materials-online` ka schema aur founder's note guide (guide ka text DB mein hai, isliye `lib/actions/guides.ts` dikhate waqt badalta hai). Ab address sirf `lib/siteConfig.ts` se aata hai; do alag map pins hataye (Google profile ka pin alag hai, owner confirm kare); seo-check mein 2 naye checks.
- **26 Dec (live check):** 233/233 sitemap URLs 200. Day 9 ke social links (`sameAs`) homepage par live. IndexNow 233 URLs HTTP 200. Test product `live-pricing-test-tile-1796991627185` abhi bhi `/shop` par hai. Google profile par pending edit abhi bhi hai.
- **26 Dec (Search Console):** skip, browser pane mein Google sign-in nahi tha. Baaki: sitemap resubmit; Request indexing 22 Dec ke 8 keyword pages, adhesives + lights category pages, homepage, aur (deploy ke baad) `/building-materials-online`, `/contact`, founder's note guide.
