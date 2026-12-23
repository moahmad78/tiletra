# Week 1 report (17–23 Dec 2026)

**Date:** 23 Dec 2026 · **Site:** www.intrihub.com (live, 22 Dec tak ke deploy ke saath)
**Kaise naapa:** AEOTester v1.2.0 (sample pages) + apna crawl (sitemap ke sab 230 URLs + 200 internal links).

## Seedha jawab

Technical base ab saaf hai: sitemap ke 230/230 URLs 200 dete hain, koi canonical, noindex ya schema error nahi. AEOTester score wahi hai, 116/127 (91%), kyunki jo points kat rahe hain (dates aur Markdown) un par Week 1 mein kaam nahi hua. Sabse bada bacha hua risk: 22 keyword pages mein ab apna content hai, par poora homepage bhi saath mein hai, isliye page ka text abhi bhi homepage se 85–91% milta hai.

## AEOTester: 17 Dec vs 23 Dec

| Category | 17 Dec | 23 Dec |
|---|---:|---:|
| **Total** | **116 / 127** | **116 / 127** |
| AI crawler access | 18 / 18 | 18 / 18 |
| Crawlability and indexing | 18 / 18 | 18 / 18 |
| Structured data | 19.5 / 20 | 19.4 / 20 |
| Meta and social tags | 21 / 22 | 20.5 / 22 |
| Content structure and quality | 29.6 / 36 | 29.7 / 36 |
| Agent readiness | 10.3 / 13 | 9.9 / 13 |

Dhyan do: 17 Dec ko 35 pages score hue the, aaj 23. Sample alag hai, isliye 0.1–0.5 ke farak ko sudhaar ya giravat mat samjho.

Points kahan kat rahe hain:
- **Content Freshness (-4.8):** 23 mein se 22 pages par machine-readable date nahi hai.
- **Markdown for Agents (-2.8):** Day 13 ka kaam.
- **Server-rendered (-0.2):** sirf `/vendor`. `/vendor/apply` ab theek hai.
- Content-Signal ki advice ab clear hai (robots.txt mein line live hai).

## Crawl: 16 Dec vs 23 Dec

| Cheez | 16 Dec | 23 Dec |
|---|---|---|
| Sitemap URLs | 312 | 230 (category × area pages hataye) |
| 200 dene wale | 310 | 230 (sab) |
| Canonical mismatch | 0 | 0 |
| Images bina alt | 0 | 0 |
| Title 60 char se lambe | 24 | 7 (sab guides) |
| Description 160 char se lambi | 124 | 11 |
| Same description wale products | 24 | 24 (Day 12) |
| Toota JSON-LD | naapa nahi | 0 |
| Pages jinka H1 ek nahi | naapa nahi | 0 |
| HTML cache | `no-store` | `no-store` (Day 23) |

16 Dec ke SEO health score (64/100) ko aaj dobara nahi nikala. Woh poore audit ka number hai, Day 29 par compare hoga.

**Speed:** crawl ke dauran server response ka median 344 ms, p90 587 ms, max 1.36 s. Par usi subah ek akela homepage request 4.8 s mein poora hua. 16 Dec ke 1.2–2.0 s alag tareeke se naape the, isliye ise "fast ho gaya" mat maano.

## Aaj jo theek kiya (deploy: 24 Dec, 03:00 IST)

- `/about` par "Join as Vendor" button 404 (`/vendor/register`) par jaata tha, ab `/vendor/apply`.
- Homepage, menu aur product pages ke 30 category links purane slugs par the aur 308 redirect hote the. Ab seedha final page (`resolveCanonicalCategorySlug`).
- 9 lambi meta descriptions chhoti ki. `/shop` se "India's largest catalog" aur `/vendor/apply` se "fastest growing" hataya, dono ka koi source nahi tha.
- 11 keyword pages ki patli descriptions dobara likhi, us page ke apne content se.
- `scripts/seo-check.ts` mein naya check: keyword descriptions 70–160 characters.

## Abhi khula hai

1. **Keyword pages homepage jaise hain (85–91% same text).** Wajah: unique content ke neeche poora homepage render hota hai. Sabse zyada: `/hardware-dukan-near-me` 0.91, `/online-hardware-dukan-bangalore` 0.90. Sujhav: in pages par homepage ke lambe sections hatakar sirf unique content, category links aur kuch products rakho. Yeh pages ka look badlega, isliye owner ka faisla chahiye.
2. **36 sitemap pages par kisi doosre sitemap page se link nahi hai** (homepage alag), jaise `/for-architects`, `/doors-and-windows`, `/tiles-shop-in-bangalore`. Day 22 (internal linking) mein.
3. **2 products do baar listed hain:** `9w-led-bulb-e27-...-pack-of-2` aur `crema-marfil-glossy-...-600x600-mm`, dono ka `-1` wala copy bhi live hai. Day 11 ki list mein.
4. **24 products ki same description.** Day 12.
5. **Dates:** keyword aur area pages ke paas asli "updated" date hai, use schema mein `dateModified` ke roop mein daalna baaki hai.

## Search Console

Aaj browser mein Google sign-in nahi tha, isliye naye numbers nahi hain. Aakhri numbers (22 Dec): 1,014 indexed / 195 not indexed; 14–20 Dec mein 79 clicks, 19.1K impressions, average position 6.6.

## Method

- Similarity: `<main>` ke text ke 5-word tukdon ka Jaccard overlap. 16 Dec ka 91% doosre pages (category × area) ka tha, isliye seedha compare mat karo.
- Internal links server HTML se gine gaye. JavaScript se khulne wale menu links isme nahi aate.
