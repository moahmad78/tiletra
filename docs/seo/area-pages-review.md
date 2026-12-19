# Category × area pages: similarity review (Day 3, 19 Dec 2026)

**Short jawab:** 110 category × area pages index ho rahe hain (5 categories × 22 areas). Ek hi area ke 5 category pages aapas mein ~74% same hain, aur ek hi category ke 22 area pages ~35% same. Product list har area mein bilkul same hai. Recommendation: **Option A**. Har area ka 1 hub page index karo, baaki 110 pages `noindex, follow` + sitemap se bahar.

## Kya naapa (method)

- Source: live `https://www.intrihub.com/sitemap.xml` (19 Dec 2026), 312 URLs, jisme se 110 `/shop/<category>/<area>` pages.
- Har page ka live HTML fetch kiya, `<main>` ka visible text liya (scripts/styles hata ke).
- Similarity = 5-word shingles ki Jaccard overlap. Note: header menu bhi `<main>` ke andar render hota hai, isliye har jodi mein kuch common text hamesha rahega. Numbers ko relative padhein.
- Sab 110 pages par `robots: index, follow` aur self-canonical hai.

## Natija

| Jodi | Average similarity |
|---|---|
| Same area, alag category (jaise tiles/koramangala vs bricks/koramangala) | **74%** |
| Same category, alag area (jaise tiles/koramangala vs tiles/whitefield) | 35% (range 33–38%) |
| Alag category, alag area | 25% |

- Har page ~970–1070 words ka hai, lekin uska sirf **~47%** text kisi doosre area ke page mein nahi milta. Woh unique hissa area ka intro, local FAQs aur sub-areas list hai, jo us area ke 5 category pages mein same copy hota hai.
- Product grid (`getProducts({ categorySlug })`) area ke hisaab se filter nahi hota: tiles ke 22 area pages par same products, same order.
- Category ka hissa (category SEO FAQs + "bulk contractor orders" FAQ) har area mein same hai, sirf area ka naam badalta hai.
- Pehle ke audit (16 Dec) ne Koramangala intro par 91% same text bataya tha; yeh poore page par 74% hai kyunki products aur category FAQs alag hain. Dono ka matlab same hai: **area ka content 5 baar copy hai.**
- Google ki "scaled content / doorway pages" policy aisi hi pattern ko target karti hai: bahut saare pages jo sirf jagah ka naam badalte hain aur user ko same products tak le jaate hain.

## Har area ka data

| Area | City | Dispatch claim (seo-locations.ts) | Same-area, alag category similarity | Unique text vs doosre areas | Avg words |
|---|---|---|---|---|---|
| ballari | Ballari | Scheduled Regional Delivery | 74% | 45% | 995 |
| begur | Bengaluru | Same-Day Dispatch | 75% | 49% | 1050 |
| belagavi | Belagavi | Scheduled Regional Delivery | 74% | 46% | 998 |
| btm-layout | Bengaluru | Same-Day Dispatch | 74% | 47% | 1009 |
| davangere | Davangere | Scheduled Regional Delivery | 74% | 45% | 1005 |
| electronic-city | Bengaluru | Same-Day Dispatch | 74% | 47% | 1010 |
| hebbal | Bengaluru | Same-Day Dispatch | 74% | 47% | 1000 |
| hsr-layout | Bengaluru | Same-Day Dispatch | 75% | 48% | 1038 |
| hubballi-dharwad | Hubballi-Dharwad | Scheduled Regional Delivery | 74% | 47% | 1022 |
| indiranagar | Bengaluru | Same-Day Dispatch | 74% | 47% | 994 |
| jayanagar | Bengaluru | Same-Day Dispatch | 74% | 48% | 999 |
| jp-nagar | Bengaluru | Same-Day Dispatch | 75% | 48% | 1018 |
| kalaburagi | Kalaburagi | Scheduled Regional Delivery | 75% | 48% | 1019 |
| koramangala | Bengaluru | Same-Day Dispatch | 75% | 49% | 1027 |
| mangaluru | Mangaluru | Scheduled Regional Delivery | 74% | 47% | 1009 |
| marathahalli | Bengaluru | Same-Day Dispatch | 74% | 45% | 974 |
| mysuru | Mysuru | Scheduled Regional Delivery | 75% | 47% | 1013 |
| sarjapur-road | Bengaluru | Same-Day Dispatch | 74% | 48% | 1000 |
| shivamogga | Shivamogga | Scheduled Regional Delivery | 74% | 46% | 998 |
| tumakuru | Tumakuru | Same-Day / Next-Day Dispatch | 74% | 45% | 996 |
| udupi | Udupi | Scheduled Regional Delivery | 75% | 47% | 1014 |
| whitefield | Bengaluru | Same-Day Dispatch | 74% | 48% | 1004 |

Categories (sab 22 areas mein): tiles-flooring, bricks-blocks, hardware-fasteners, plywood-laminates-surfaces, sand-aggregates. Same-category similarity har category mein 34–36% (plywood sabse zyada, 35.5%).

## Owner ke liye zaroori sawaal (data ki sachai)

1. **Bengaluru ke bahar ke 10 shehar** (Mysuru, Mangaluru, Hubballi-Dharwad, Belagavi, Kalaburagi, Davangere, Ballari, Shivamogga, Udupi, Tumakuru): kya IntriHub sach mein wahan sand, bricks aur tiles deliver karta hai? Pages "Scheduled Regional Delivery" aur Tumakuru par "Same-Day / Next-Day Dispatch" likhte hain. Agar yeh verified nahi hai toh yeh pages turant noindex hone chahiye, chahe A ho ya B.
2. **Bengaluru ke 12 areas par "Same-Day Dispatch"**: kya yeh har category (sand, bricks bhi) ke liye sach hai?
3. Kya kisi area ka alag stock, alag vendor ya alag delivery charge hai? Agar haan, wahi asli unique content ban sakta hai.

## Options

| | Option A: har area ka 1 page index | Option B: top 20 pages par unique content |
|---|---|---|
| Kya hoga | Naya `/areas/<area>` hub (area intro, sub-areas, local FAQs, sab 5 categories ke links). 110 category × area pages `noindex, follow`, sitemap se bahar, internal links hub ki taraf | 20 pages chuno, har ek par asli local data (local vendor/stock, delivery charge, real projects/photos) |
| Indexed pages | 110 → 22 (ya sirf verified areas) | 110 rehte hain, 90 thin rehte hain jab tak noindex na karo |
| Doorway risk | Khatam | Kam, par baaki 90 ka risk rehta hai |
| Kaam | Claude: ~1 din code. Aap: sirf upar ke 3 sawaalon ke jawab | Aap: har page ke liye asli local data. Claude ise invent nahi kar sakta |
| Purani URLs | Live rehti hain (users ke liye), bas index se hatengi; koi 404 nahi | Same |

## Recommendation

**Option A**, kyunki:
- Abhi area ke hisaab se koi alag data (stock, vendor, price) catalog mein nahi hai; B ke liye woh data chahiye jo humare paas nahi hai.
- 22 strong area pages, 110 kamzor pages se better rank karte hain aur Google ka trust nahi todte.
- Category pages (`/shop/tiles-flooring` etc.) already "Bengaluru" ke liye rank karne laayak hain; area hub unhe link karega.

Implementation plan (owner "A" bole toh, Day 3 ka teesra task):
1. `app/areas/[location]/page.tsx`: area hub, data `lib/data/seo-locations.ts` se, LocalBusiness + FAQ + Breadcrumb schema, 5 category links.
2. `app/shop/[category]/[location]/page.tsx`: `robots: { index: false, follow: true }`, canonical self rehne do.
3. `app/sitemap.ts`: category × area routes hatao, `/areas/<area>` add karo (sirf verified areas).
4. `app/areas/page.tsx`: links hub pages par.
5. `scripts/seo-check.ts`: check ki sitemap mein koi `/shop/x/y` area URL na ho.
6. IndexNow se naye hub URLs submit (deploy ke baad).

## Aaj kiya gaya chhota fix

H1/intro/meta mein jab area aur city ka naam same tha toh "Udupi, Udupi" jaisa repeat aata tha (10 city pages × 5 categories = 50 pages). Ab sirf ek baar aata hai.
