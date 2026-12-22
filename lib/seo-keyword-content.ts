/**
 * Visible, page-specific content for the keyword landing pages in
 * lib/seo-keywords.ts (SEO plan Day 4-6, Dec 2026).
 *
 * These pages used to be a copy of the homepage with only a hidden H1.
 * A page listed here gets a visible H1, an answer-first intro (English +
 * Hinglish), FAQs and internal links. Pages not listed keep the old layout
 * until their content is written.
 *
 * Rules: only facts the site already states (lib/siteConfig.ts, live
 * categories, existing guides). No prices, stock counts, ratings or delivery
 * promises beyond what siteConfig says.
 */

export interface KeywordLandingLink {
  href: string;
  label: string;
}

export interface KeywordLandingContent {
  /** Visible H1 (replaces the hidden one). */
  h1: string;
  /** Answer-first English paragraph, 40-60 words. */
  answer: string;
  /** Short Hinglish paragraph for buyers who search in Hinglish. */
  hinglish: string;
  /** Category / page links shown right under the intro. */
  shopLinks: KeywordLandingLink[];
  /** Optional comparison or checklist table. */
  table?: {
    caption: string;
    headers: string[];
    rows: string[][];
  };
  faqs: Array<{ q: string; a: string }>;
  /** Further reading: guides and related pages. */
  related: KeywordLandingLink[];
  /** Real date this content was written or last changed (YYYY-MM-DD). */
  updated: string;
}

const CONTACT_FAQ = {
  q: "Order se pehle kisi se baat karni ho toh?",
  a: "Call ya WhatsApp karein +91 70901 20211 par, ya email karein support@intrihub.com par. Quantity, brand ya delivery ke sawaal order se pehle clear kar lein.",
};

export const KEYWORD_LANDING_CONTENT: Record<string, KeywordLandingContent> = {
  hardwaredukan: {
    h1: "Hardware Dukan Online: IntriHub",
    answer:
      "IntriHub is an online hardware dukan for Bengaluru. Instead of visiting several local shops, you pick hardware, electrical, plumbing and building materials in one cart, see the listed price before you order, get a GST invoice, and receive delivery at your site: 60-minute delivery in Bengaluru and 3 to 7 days across India.",
    hinglish:
      "Mohalle ki hardware dukan mein ek cheez milti hai, doosri ke liye agli dukan. IntriHub par screw se lekar wire, pipe aur cement tak sab ek hi order mein aata hai, price pehle se dikhta hai, aur bill GST ke saath milta hai.",
    shopLinks: [
      { href: "/shop/hardware-fasteners", label: "Hardware & fasteners" },
      { href: "/shop/electricals-wires", label: "Electricals & wires" },
      { href: "/shop/plumbing-tanks", label: "Plumbing & tanks" },
      { href: "/shop/site-tools-safety", label: "Site tools & safety" },
      { href: "/shop/doors-windows-locks", label: "Doors, windows & locks" },
    ],
    table: {
      caption: "Local hardware dukan vs IntriHub online dukan",
      headers: ["", "Local dukan", "IntriHub"],
      rows: [
        ["Range", "Jo shop mein stock hai", "Ek cart mein hardware, electrical, plumbing, tiles, cement aur 20+ categories"],
        ["Price", "Poochna padta hai", "Product page par listed price"],
        ["Bill", "Kabhi kabhi kaccha bill", "GST invoice"],
        ["Quantity", "Andaaze se", "Product page par smart calculator (sq.ft se box/piece count)"],
        ["Delivery", "Khud le jaana ya alag charge", "Site par delivery: Bengaluru mein 60 minute, baaki India 3 se 7 din"],
      ],
    },
    faqs: [
      {
        q: "Hardware dukan online ka matlab kya hai?",
        a: "Ek website jahan aap wahi saaman order karte ho jo hardware dukan par milta hai (screws, hinges, wires, pipes, tools) aur woh aapke ghar ya site par deliver hota hai. IntriHub Bengaluru ki aisi hi online dukan hai.",
      },
      {
        q: "Kya ek hi order mein alag-alag category ka saaman le sakte hain?",
        a: "Haan. Hardware, electrical, plumbing, tiles aur building material sab ek cart mein add karke ek saath order kar sakte hain.",
      },
      {
        q: "GST bill milega?",
        a: "Haan, orders par GST invoice milta hai, jo contractors aur businesses ke kaam aata hai.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/guides/hardware-material-online-buying-guide-india", label: "Hardware material online kaise khareedein (guide)" },
      { href: "/guides/how-intrihub-delivers-materials-in-60-minutes", label: "60-minute delivery kaise kaam karti hai" },
      { href: "/gst-invoicing-procurement", label: "GST invoicing" },
      { href: "/online-hardware-dukan-bangalore", label: "Bangalore ki online hardware dukan" },
    ],
    updated: "2026-12-20",
  },

  hardwareshop: {
    h1: "Hardware Shop Online for Contractors and Homeowners",
    answer:
      "IntriHub's online hardware shop lists fasteners, hinges, locks, site tools, kitchen and wardrobe fittings and site safety gear with prices on each product page. Contractors can order for several sites, get a GST invoice, and use the bulk order desk for project quantities. Delivery is 60 minutes in Bengaluru and 3 to 7 days elsewhere in India.",
    hinglish:
      "Contractor ho ya ghar ka kaam karwa rahe ho, hardware ki choti-choti cheezein baar baar chahiye hoti hain. IntriHub par woh ek jagah milti hain, aur badi quantity ke liye bulk order desk se baat kar sakte ho.",
    shopLinks: [
      { href: "/shop/hardware-fasteners", label: "Hardware & fasteners" },
      { href: "/shop/kitchen-wardrobe-fittings", label: "Kitchen & wardrobe fittings" },
      { href: "/shop/doors-windows-locks", label: "Doors, windows & locks" },
      { href: "/shop/site-tools-safety", label: "Site tools & safety" },
    ],
    faqs: [
      {
        q: "Which hardware items can I buy online on IntriHub?",
        a: "Fasteners and screws, hinges, handles and locks, kitchen and wardrobe fittings, site tools and safety gear. Browse the hardware and fasteners category for what is listed today.",
      },
      {
        q: "Can contractors order in bulk?",
        a: "Yes. Use the bulk orders page or call/WhatsApp +91 70901 20211 for project quantities and a GST invoice.",
      },
      {
        q: "Do you deliver outside Bengaluru?",
        a: "Yes. IntriHub delivers in 60 minutes in Bengaluru and in 3 to 7 days to other parts of India.",
      },
    ],
    related: [
      { href: "/bulk-orders", label: "Bulk orders" },
      { href: "/for-contractors", label: "IntriHub for contractors" },
      { href: "/guides/interior-material-checklist-contractors", label: "Interior material checklist for contractors" },
      { href: "/buy-hardware-tools-online-bangalore", label: "Buy hardware tools online" },
    ],
    updated: "2026-12-20",
  },

  "online-hardware-dukan": {
    h1: "Online Hardware Dukan: Order Kaise Karein",
    answer:
      "To order from IntriHub's online hardware dukan: search or open a category, check the listed price and specs, use the calculator on the product page for tiles and similar items, add everything to one cart and check out. You get a GST invoice and delivery to your site: 60 minutes in Bengaluru, 3 to 7 days across India.",
    hinglish:
      "Dukan jaane ki zaroorat nahi. Phone par category kholo, saaman cart mein daalo, order karo. Kitna saaman lagega yeh product page ka calculator bata deta hai, taaki zyada ya kam na mangwana pade.",
    shopLinks: [
      { href: "/shop", label: "Saari categories" },
      { href: "/shop/hardware-fasteners", label: "Hardware" },
      { href: "/shop/electricals-wires", label: "Electrical" },
      { href: "/shop/plumbing-tanks", label: "Plumbing" },
      { href: "/shop/tiles-flooring", label: "Tiles" },
    ],
    table: {
      caption: "Online hardware dukan se order: 4 steps",
      headers: ["Step", "Kya karna hai"],
      rows: [
        ["1. Dhoondo", "Search karo ya category kholo (hardware, electrical, plumbing, tiles...)"],
        ["2. Check karo", "Product page par price, size aur specs dekho"],
        ["3. Quantity", "Tiles jaise items ke liye calculator mein area daalo"],
        ["4. Order", "Sab ek cart mein, checkout, GST invoice ke saath site delivery"],
      ],
    },
    faqs: [
      {
        q: "Kaunsa saaman milta hai?",
        a: "Hardware, electrical, plumbing, sanitaryware, tiles, cement, plywood, paint aur 20+ categories. Saari categories /shop par hain.",
      },
      {
        q: "Kitna saaman lagega, kaise pata chalega?",
        a: "Product page par smart calculator hai: room ka size (sq.ft ya meter) daalo, woh box ya piece count bata deta hai, cutting ke liye 10% extra jod ke.",
      },
      {
        q: "Delivery kitne time mein aati hai?",
        a: "Bengaluru mein 60 minute delivery, baaki India mein 3 se 7 din.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/smart-quantity-calculator", label: "Smart quantity calculator" },
      { href: "/one-order-multiple-materials", label: "Ek order, kai materials" },
      { href: "/guides/tile-quantity-calculation-guide", label: "Tile quantity kaise nikaalein (guide)" },
      { href: "/hardwaredukan", label: "Local dukan vs online dukan" },
    ],
    updated: "2026-12-20",
  },

  "online-hardware-dukan-bangalore": {
    h1: "Bangalore Ki Online Hardware Dukan",
    answer:
      "IntriHub is a Bengaluru-based online hardware and building material store, registered at Begur Hobli, Mico Layout (560076). You can order hardware, electrical, plumbing, tiles and construction materials together and get them delivered to your site in Bengaluru with 60-minute delivery. Area pages show what we cover in Koramangala, HSR Layout, Whitefield and other localities.",
    hinglish:
      "Bangalore mein site chal rahi hai aur beech mein saaman khatam ho gaya? IntriHub Bangalore ki apni online dukan hai, Begur se chalti hai. Order karo, saaman site par aata hai.",
    shopLinks: [
      { href: "/shop/hardware-fasteners", label: "Hardware" },
      { href: "/shop/electricals-wires", label: "Electrical" },
      { href: "/shop/plumbing-tanks", label: "Plumbing" },
      { href: "/shop/cement-concrete", label: "Cement" },
      { href: "/shop/tiles-flooring", label: "Tiles" },
    ],
    faqs: [
      {
        q: "IntriHub Bangalore mein kahan hai?",
        a: "Registered office: 2858/4, Near Government High School, Begur Hobli, Mico Layout, Bangalore South, Karnataka 560076.",
      },
      {
        q: "Bangalore ke kaunse areas mein delivery hoti hai?",
        a: "Area pages par dekh lo: Begur, BTM Layout, Electronic City, HSR Layout, Koramangala, Whitefield aur aur bhi. Apna area na dikhe toh WhatsApp par pooch lo.",
      },
      {
        q: "Bangalore mein delivery kitni jaldi?",
        a: "Bengaluru mein 60 minute delivery hai.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/areas", label: "Bengaluru ke saare areas" },
      { href: "/areas/koramangala", label: "Koramangala" },
      { href: "/areas/hsr-layout", label: "HSR Layout" },
      { href: "/areas/whitefield", label: "Whitefield" },
      { href: "/guides/building-material-list-for-house-construction-bengaluru", label: "Ghar banane ke materials ki list (Bengaluru)" },
    ],
    updated: "2026-12-20",
  },

  "hardware-dukan-near-me": {
    h1: "Hardware Dukan Near Me in Bengaluru",
    answer:
      "Looking for a hardware dukan near you in Bengaluru? IntriHub delivers hardware, electrical, plumbing and building materials to your home or site, so the nearest shop is your phone. Open your area's page below to see the categories we serve there, then order online for 60-minute delivery in Bengaluru.",
    hinglish:
      "\"Near me\" dhoondh rahe ho matlab saaman jaldi chahiye. Neeche apna area chuno, wahan ki categories dekho, aur order karo. Dukan tak jaane ki zaroorat nahi.",
    shopLinks: [
      { href: "/areas/begur", label: "Begur" },
      { href: "/areas/btm-layout", label: "BTM Layout" },
      { href: "/areas/electronic-city", label: "Electronic City" },
      { href: "/areas/hebbal", label: "Hebbal" },
      { href: "/areas/hsr-layout", label: "HSR Layout" },
      { href: "/areas/indiranagar", label: "Indiranagar" },
      { href: "/areas/jayanagar", label: "Jayanagar" },
      { href: "/areas/jp-nagar", label: "JP Nagar" },
      { href: "/areas/koramangala", label: "Koramangala" },
      { href: "/areas/marathahalli", label: "Marathahalli" },
      { href: "/areas/sarjapur-road", label: "Sarjapur Road" },
      { href: "/areas/whitefield", label: "Whitefield" },
    ],
    faqs: [
      {
        q: "Mere area mein delivery hogi ya nahi, kaise pata karein?",
        a: "Upar apne area ka page kholo. Area list mein nahi hai toh +91 70901 20211 par WhatsApp karke pooch lo.",
      },
      {
        q: "Kya urgent saaman jaldi mil sakta hai?",
        a: "Bengaluru mein 60 minute delivery hai.",
      },
      {
        q: "Kaunsa saaman milta hai?",
        a: "Hardware aur fasteners, electrical aur wires, plumbing, sanitaryware, tiles, cement, bricks, plywood aur 20+ categories.",
      },
    ],
    related: [
      { href: "/shop/hardware-fasteners", label: "Hardware & fasteners" },
      { href: "/shop/electricals-wires", label: "Electricals & wires" },
      { href: "/shop/plumbing-tanks", label: "Plumbing & tanks" },
      { href: "/construction-material-provider-near-me-bengaluru", label: "Construction material near me" },
    ],
    updated: "2026-12-20",
  },

  "online-sanitaryware-dukan": {
    h1: "Online Sanitaryware Dukan: Bathroom Fittings & Plumbing",
    answer:
      "IntriHub's online sanitaryware dukan covers what a bathroom job needs in one order: WCs, wash basins, taps and showers from the sanitaryware and bath category, plus CPVC/PVC pipes, fittings and tanks from plumbing. Check prices on each product page, order together, and get delivery in Bengaluru in 60 minutes or across India in 3 to 7 days.",
    hinglish:
      "Bathroom banwa rahe ho? Commode, basin, tap aur pipe-fitting alag-alag dukan se lane ki jagah sab ek order mein mangwao. Plumber ko jo list chahiye, woh neeche wali table se mila lo.",
    shopLinks: [
      { href: "/shop/sanitaryware-bath", label: "Sanitaryware & bath" },
      { href: "/shop/plumbing-tanks", label: "Plumbing & tanks" },
      { href: "/shop/tiles-flooring", label: "Bathroom tiles" },
      { href: "/shop/waterproofing-adhesives", label: "Waterproofing" },
    ],
    table: {
      caption: "Bathroom ke liye basic list (category ke hisaab se)",
      headers: ["Kaam", "Kya chahiye", "Category"],
      rows: [
        ["Toilet", "WC / commode, seat cover, flush", "Sanitaryware & bath"],
        ["Wash area", "Wash basin, tap, waste coupling", "Sanitaryware & bath"],
        ["Shower", "Shower, mixer / diverter", "Sanitaryware & bath"],
        ["Pipeline", "CPVC/PVC pipes, elbows, tees, ball valves", "Plumbing & tanks"],
        ["Floor & wall", "Bathroom tiles, tile adhesive, waterproofing", "Tiles, Waterproofing"],
      ],
    },
    faqs: [
      {
        q: "Sanitaryware online lena safe hai?",
        a: "Product page par size, specs aur price dekh ke order karo. Return ki shartein returns policy page par likhi hain; order se pehle padh lo.",
      },
      {
        q: "Pipes aur fittings bhi saath mein milenge?",
        a: "Haan, plumbing & tanks category mein CPVC/PVC pipes aur fittings hain. Sanitaryware ke saath ek hi order mein le sakte ho.",
      },
      {
        q: "Bathroom tiles kitni lagengi?",
        a: "Tile product page par calculator mein floor aur wall ka area daalo, woh box count bata dega.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/bathroom-fittings-sanitaryware-bengaluru", label: "Bathroom fittings & sanitaryware, Bengaluru" },
      { href: "/cpvc-pipe-price-list", label: "CPVC pipe price list" },
      { href: "/bathroom-tiles-price-in-bangalore", label: "Bathroom tiles price in Bangalore" },
      { href: "/returns-policy", label: "Returns policy" },
    ],
    updated: "2026-12-20",
  },

  "online-building-material-dukan": {
    h1: "Online Building Material Dukan for Site Delivery",
    answer:
      "IntriHub's online building material dukan supplies the structural side of a build: cement, steel and rebar, bricks and blocks, sand and aggregates, roofing sheets and waterproofing. Order with your finishing materials in one cart, get a GST invoice, and have it delivered to the site. For project quantities, the bulk order desk handles pricing and scheduling.",
    hinglish:
      "Ghar ya building ka kaam shuru ho raha hai? Cement, sariya, eent, ret sab ek jagah se mangwao aur seedha site par delivery lo. Badi quantity ho toh bulk order desk se baat karo.",
    shopLinks: [
      { href: "/shop/cement-concrete", label: "Cement & concrete" },
      { href: "/shop/steel-rebar", label: "Steel & rebar" },
      { href: "/shop/bricks-blocks", label: "Bricks & blocks" },
      { href: "/shop/sand-aggregates", label: "Sand & aggregates" },
      { href: "/shop/roofing-sheets", label: "Roofing sheets" },
      { href: "/shop/waterproofing-adhesives", label: "Waterproofing" },
    ],
    faqs: [
      {
        q: "Cement aur steel ka rate kahan dekhein?",
        a: "Har product page par listed price hai. Cement ke liye cement price page bhi dekh sakte ho. Badi quantity ka rate bulk order desk se poochein.",
      },
      {
        q: "Kya site par seedha delivery hoti hai?",
        a: "Haan, order site ke address par deliver hota hai: Bengaluru mein 60 minute, baaki India mein 3 se 7 din.",
      },
      {
        q: "Contractor ke liye GST invoice milega?",
        a: "Haan, orders par GST invoice milta hai.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/guides/building-material-list-for-house-construction-bengaluru", label: "Ghar banane ke materials ki list" },
      { href: "/cement-price-in-bangalore", label: "Cement price in Bangalore" },
      { href: "/bulk-orders", label: "Bulk orders" },
      { href: "/direct-to-site-delivery", label: "Direct to site delivery" },
    ],
    updated: "2026-12-20",
  },

  // ---------------------------------------------------------------------------
  // Day 5 (21 Dec 2026): pages 8-14
  // ---------------------------------------------------------------------------

  "online-hardware-shop-bangalore": {
    h1: "Online Hardware Shop in Bangalore: Buy by Job",
    answer:
      "IntriHub's online hardware shop in Bangalore is organised by category, so you can buy for a specific job: door and window fittings, kitchen and wardrobe hardware, screws and anchors, wiring, or a plumbing repair. Each product page shows the listed price and specs, and orders in Bengaluru are delivered in 60 minutes with a GST invoice.",
    hinglish:
      "Kaam ke hisaab se socho: darwaza lagana hai, kitchen ka drawer theek karna hai, ya nal badalna hai. Neeche table mein dekho kaunsi category kholni hai, aur saara saaman ek order mein le lo.",
    shopLinks: [
      { href: "/shop/hardware-fasteners", label: "Screws, anchors & fasteners" },
      { href: "/shop/doors-windows-locks", label: "Door & window hardware" },
      { href: "/shop/kitchen-wardrobe-fittings", label: "Kitchen & wardrobe fittings" },
      { href: "/shop/electricals-wires", label: "Electrical" },
      { href: "/shop/plumbing-tanks", label: "Plumbing" },
    ],
    table: {
      caption: "Kaunse kaam ke liye kaunsi category",
      headers: ["Kaam", "Aam taur par kya chahiye", "Category"],
      rows: [
        ["Darwaza / khidki lagana", "Hinges, handles, locks, tower bolts", "Doors, windows & locks"],
        ["Kitchen / wardrobe", "Drawer channels, cabinet hinges, handles", "Kitchen & wardrobe fittings"],
        ["Deewar par kuch fix karna", "Screws, wall plugs / anchors, fasteners", "Hardware & fasteners"],
        ["Naya point / wiring", "Wire, switches, sockets, conduit", "Electricals & wires"],
        ["Nal / pipe repair", "Taps, CPVC/PVC fittings, valves", "Plumbing & tanks"],
      ],
    },
    faqs: [
      {
        q: "Bangalore mein online hardware order karne par delivery kab tak?",
        a: "Bengaluru mein 60 minute delivery hai. Bangalore ke bahar India mein 3 se 7 din.",
      },
      {
        q: "Product ka size ya spec sahi hai ya nahi, kaise check karein?",
        a: "Har product page par size, material aur specs likhe hain. Doubt ho toh order se pehle WhatsApp par photo ya model number bhej ke pooch lo.",
      },
      {
        q: "Kya chhota order bhi kar sakte hain?",
        a: "Haan, ek-do item ka order bhi kar sakte ho. Badi project quantity ke liye bulk orders page dekho.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/screw-to-complete-project", label: "Ek screw se poore project tak" },
      { href: "/interior-hardware-material-provider-bengaluru", label: "Interior hardware, Bengaluru" },
      { href: "/guides/hardware-material-online-buying-guide-india", label: "Hardware online buying guide" },
      { href: "/online-hardware-store-in-bangalore", label: "Online hardware store kaise chunein" },
    ],
    updated: "2026-12-21",
  },

  "online-hardware-store-in-bangalore": {
    h1: "How to Choose an Online Hardware Store in Bangalore",
    answer:
      "When choosing an online hardware store in Bangalore, check five things before you order: prices are shown on the product page, a GST invoice is issued, the returns policy is written down, delivery times are stated, and there is a phone or WhatsApp number that answers. IntriHub publishes all five; the table below shows where to find each.",
    hinglish:
      "Online store chunne se pehle yeh 5 cheezein dekh lo: price dikhta hai ya nahi, GST bill milta hai ya nahi, return ki shartein likhi hain ya nahi, delivery ka time bataya hai ya nahi, aur koi phone uthata hai ya nahi.",
    shopLinks: [
      { href: "/shop", label: "Saari categories" },
      { href: "/shop/hardware-fasteners", label: "Hardware" },
      { href: "/shop/electricals-wires", label: "Electrical" },
      { href: "/shop/plumbing-tanks", label: "Plumbing" },
    ],
    table: {
      caption: "Online hardware store checklist",
      headers: ["Kya check karein", "Kyun zaroori hai", "IntriHub par kahan"],
      rows: [
        ["Listed price", "Baad mein rate badalne ka jhanjhat nahi", "Har product page par"],
        ["GST invoice", "Contractor / business ko input credit", "Order ke saath; GST invoicing page"],
        ["Returns policy", "Galat ya toota saaman aaye toh kya hoga", "Returns policy page"],
        ["Delivery time", "Site par kaam rukna nahi chahiye", "Shipping policy: Bengaluru 60 min, India 3-7 din"],
        ["Contact", "Order se pehle sawaal poochna", "Phone / WhatsApp +91 70901 20211"],
      ],
    },
    faqs: [
      {
        q: "Online hardware store asli hai ya nahi, kaise pata karein?",
        a: "Registered address, GST invoice, likhi hui return policy aur chalu phone number dekho. IntriHub ka registered office Begur Hobli, Mico Layout, Bangalore 560076 mein hai.",
      },
      {
        q: "Online aur local store ke price mein farak hota hai?",
        a: "Har product aur dukan alag hai. IntriHub par price product page par likha hai, toh order se pehle compare kar sakte ho.",
      },
      {
        q: "Toota hua saaman aaye toh?",
        a: "Returns policy page par process likha hai. Delivery ke time saaman check karo aur problem ho toh turant photo ke saath support ko batao.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/returns-policy", label: "Returns policy" },
      { href: "/shipping-policy", label: "Shipping policy" },
      { href: "/gst-invoicing-procurement", label: "GST invoicing" },
      { href: "/why-intrihub", label: "Why IntriHub" },
    ],
    updated: "2026-12-21",
  },

  "hardware-material-online-delivery-bangalore": {
    h1: "Hardware Material Delivery in Bangalore: How It Works",
    answer:
      "Hardware material ordered on IntriHub is delivered to your home or site address. In Bengaluru the delivery time is 60 minutes; elsewhere in India it is 3 to 7 business days. Fragile items such as tiles and sanitaryware are packed with edge protection. Give a site contact number and landmark at checkout so the driver reaches the right gate.",
    hinglish:
      "Order karte waqt site ka sahi address, landmark aur site par maujood kisi bande ka number daalo. Isse delivery wala seedha sahi jagah pahunchta hai aur time waste nahi hota.",
    shopLinks: [
      { href: "/shop/hardware-fasteners", label: "Hardware" },
      { href: "/shop/electricals-wires", label: "Electrical" },
      { href: "/shop/plumbing-tanks", label: "Plumbing" },
      { href: "/shop/site-tools-safety", label: "Site tools & safety" },
    ],
    table: {
      caption: "Delivery: Bengaluru vs baaki India",
      headers: ["", "Bengaluru", "Baaki India"],
      rows: [
        ["Time", "60 minute", "3 se 7 business din"],
        ["Kahan", "Ghar ya site ka address", "Ghar ya site ka address"],
        ["Fragile saaman", "Edge guards ke saath packing", "Edge guards ke saath packing"],
        ["Details", "Shipping policy page", "Shipping policy page"],
      ],
    },
    faqs: [
      {
        q: "Delivery se pehle kya ready rakhein?",
        a: "Site par koi ho jo saaman le sake aur check kar sake, aur unloading ki jagah. Bhaari saaman ho toh order mein note likh do.",
      },
      {
        q: "Delivery charges kitne hain?",
        a: "Order ke hisaab se alag ho sakte hain. Shipping policy page dekho ya order se pehle support se pooch lo.",
      },
      {
        q: "Saaman toota hua aaye toh?",
        a: "Delivery ke waqt check karo aur photo ke saath support ko batao. Process returns policy page par hai.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/shipping-policy", label: "Shipping policy" },
      { href: "/direct-to-site-delivery", label: "Direct to site delivery" },
      { href: "/zero-breakage-transit-guarantee", label: "Zero-breakage transit" },
      { href: "/pan-india-delivery", label: "Pan-India delivery" },
    ],
    updated: "2026-12-21",
  },

  "online-plumbing-hardware-shop-bangalore": {
    h1: "Online Plumbing Hardware Shop in Bangalore",
    answer:
      "IntriHub's plumbing hardware section in Bangalore covers CPVC and PVC pipes, elbows, tees, couplers, ball valves, taps and water tanks. Generally, CPVC is used for hot and cold water supply lines and PVC for cold water and drainage. Check the pipe size on the product page, order fittings in the same cart, and get 60-minute delivery in Bengaluru.",
    hinglish:
      "Plumber ki list lekar aao: pipe ka size (inch / mm), kitne elbow, tee, valve. Sab ek order mein mangwao taaki beech mein ek fitting ke liye kaam na ruke.",
    shopLinks: [
      { href: "/shop/plumbing-tanks", label: "Plumbing & tanks" },
      { href: "/shop/sanitaryware-bath", label: "Taps & sanitaryware" },
      { href: "/shop/waterproofing-adhesives", label: "Waterproofing" },
      { href: "/shop/site-tools-safety", label: "Tools" },
    ],
    table: {
      caption: "CPVC vs PVC: kahan kya lagta hai (general guide)",
      headers: ["", "CPVC", "PVC / uPVC"],
      rows: [
        ["Aam use", "Ghar ki hot aur cold water supply", "Cold water line, drainage, waste"],
        ["Geyser line", "Haan", "Nahi (garam paani ke liye nahi)"],
        ["Jodna", "CPVC solvent cement", "PVC solvent cement"],
        ["Kaise chunein", "Plumber / product spec se match karo", "Plumber / product spec se match karo"],
      ],
    },
    faqs: [
      {
        q: "Pipe ka size kaise pata karein?",
        a: "Purani pipe ya fitting ka size (inch ya mm) dekho ya plumber se poochho, phir product page par wahi size chuno. CPVC aur PVC ke size aapas mein match nahi karte, isliye type bhi check karo.",
      },
      {
        q: "CPVC pipe ka rate kahan dekhein?",
        a: "CPVC pipe price list page par aur har product page par listed price hai.",
      },
      {
        q: "Water tank bhi milta hai?",
        a: "Plumbing & tanks category mein jo tanks listed hain woh order kar sakte ho.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/cpvc-pipe-price-list", label: "CPVC pipe price list" },
      { href: "/pvc-pipes-plumbing-material-bengaluru", label: "PVC pipes & plumbing material, Bengaluru" },
      { href: "/online-sanitaryware-dukan", label: "Online sanitaryware dukan" },
      { href: "/plumbing/cpvc-pipes", label: "CPVC pipes" },
    ],
    updated: "2026-12-21",
  },

  "electrical-hardware-shop-online-bangalore": {
    h1: "Electrical Hardware Shop Online in Bangalore",
    answer:
      "IntriHub's online electrical hardware shop in Bangalore lists house wires and cables, modular switches and sockets, MCBs and distribution boards, conduit pipes, and lighting. Wire is listed by size and length, so match it to your electrician's load plan. Order everything for a wiring job in one cart and get 60-minute delivery in Bengaluru with a GST invoice.",
    hinglish:
      "Wiring ka kaam shuru karne se pehle electrician se list le lo: kitne sq.mm ki wire, kitne meter, kitne switch-socket, kitne MCB. Woh list yahan se ek hi order mein mangwa lo.",
    shopLinks: [
      { href: "/shop/electricals-wires", label: "Electricals & wires" },
      { href: "/shop/lights-lighting", label: "Lights" },
      { href: "/shop/fans-ventilation", label: "Fans & ventilation" },
      { href: "/shop/solar-energy", label: "Solar" },
    ],
    table: {
      caption: "Wiring job ke liye basic list",
      headers: ["Part", "Kya dekhein"],
      rows: [
        ["Wire / cable", "Size (sq.mm), length (meter), brand; electrician ke load plan se match"],
        ["Switches & sockets", "Modular range, plate size, 6A / 16A points"],
        ["MCB / DB", "Rating aur kitne way ka DB"],
        ["Conduit", "Pipe size aur bends / junction boxes"],
        ["Lights & fans", "Room ke hisaab se"],
      ],
    },
    faqs: [
      {
        q: "Kitne sq.mm ki wire leni chahiye?",
        a: "Yeh load par depend karta hai, isliye electrician se poochho. Unke bataye size aur meter ke hisaab se product page par wire chuno.",
      },
      {
        q: "Wire ka rate per meter kahan dekhein?",
        a: "Electrical wire price per meter page par aur har wire product page par listed price hai.",
      },
      {
        q: "Contractor ke liye GST bill?",
        a: "Haan, orders par GST invoice milta hai.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/electrical-wire-price-per-meter", label: "Electrical wire price per meter" },
      { href: "/electrical-wiring-switches-provider-bengaluru", label: "Wiring & switches, Bengaluru" },
      { href: "/electrical/switches-and-sockets", label: "Switches & sockets" },
      { href: "/electrical-material-provider-india", label: "Electrical material provider, India" },
    ],
    updated: "2026-12-21",
  },

  "instant-hardware-delivery-bangalore": {
    h1: "Instant Hardware Delivery in Bangalore for Site Emergencies",
    answer:
      "When work stops on site because one item ran out, IntriHub's 60-minute delivery in Bengaluru gets it there without a trip to the market. Orders are dispatched from local stock. To get it fastest: search the exact item, check it is in stock on the product page, enter the site address with a landmark, and keep the site phone reachable.",
    hinglish:
      "Mazdoor khade hain aur ek fitting ya wire ki kami se kaam ruka hai? Market jaane mein ghanta nikal jaata hai. Yahan se order karo, Bengaluru mein 60 minute mein saaman site par.",
    shopLinks: [
      { href: "/shop/hardware-fasteners", label: "Hardware" },
      { href: "/shop/electricals-wires", label: "Electrical" },
      { href: "/shop/plumbing-tanks", label: "Plumbing" },
      { href: "/shop/waterproofing-adhesives", label: "Adhesives & waterproofing" },
      { href: "/shop/site-tools-safety", label: "Site tools" },
    ],
    table: {
      caption: "Jaldi delivery ke liye 4 baatein",
      headers: ["Step", "Kya karein"],
      rows: [
        ["1", "Exact item search karo (size / model ke saath)"],
        ["2", "Product page par stock aur price dekho"],
        ["3", "Site address + landmark + site par kisi ka number daalo"],
        ["4", "Phone chalu rakho taaki delivery wala call kar sake"],
      ],
    },
    faqs: [
      {
        q: "60 minute delivery kahan milti hai?",
        a: "Bengaluru mein. Bengaluru ke bahar India mein 3 se 7 din lagte hain.",
      },
      {
        q: "Bhaari saaman bhi jaldi aata hai?",
        a: "Cement, tiles jaise bhaari items bhi deliver hote hain. Badi quantity ho toh order se pehle WhatsApp par confirm kar lo.",
      },
      {
        q: "Raat ko ya Sunday ko order kar sakte hain?",
        a: "Website par order kabhi bhi place kar sakte ho. Delivery ka time pakka karna ho toh support se pooch lo.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/60-minute-express-delivery", label: "60-minute express delivery" },
      { href: "/guides/how-intrihub-delivers-materials-in-60-minutes", label: "60-minute delivery kaise kaam karti hai" },
      { href: "/real-time-stock-visibility", label: "Real-time stock" },
      { href: "/hardware-dukan-near-me", label: "Hardware dukan near me" },
    ],
    updated: "2026-12-21",
  },

  "quick-commerce-hardware-shop": {
    h1: "Quick Commerce Hardware Shop: What It Means",
    answer:
      "A quick commerce hardware shop keeps common building and hardware items in local stock and delivers them within an hour, instead of the multi-day shipping of regular e-commerce. IntriHub works this way in Bengaluru with 60-minute delivery, and ships to the rest of India in 3 to 7 days. The table below compares all three.",
    hinglish:
      "Quick commerce yaani jaise grocery minutes mein ghar aati hai, waise hi hardware aur building material ghante bhar mein. IntriHub Bengaluru mein 60 minute delivery deta hai.",
    shopLinks: [
      { href: "/shop", label: "Saari categories" },
      { href: "/shop/hardware-fasteners", label: "Hardware" },
      { href: "/shop/electricals-wires", label: "Electrical" },
      { href: "/shop/tiles-flooring", label: "Tiles" },
    ],
    table: {
      caption: "Local dukan vs regular e-commerce vs quick commerce",
      headers: ["", "Local dukan", "Regular e-commerce", "Quick commerce (IntriHub, Bengaluru)"],
      rows: [
        ["Speed", "Khud jaana padta hai", "Kuch din", "60 minute"],
        ["Range", "Ek dukan ka stock", "Badi, par building material kam", "Hardware se cement tak, 20+ categories"],
        ["Price", "Poochna padta hai", "Listed", "Listed"],
        ["Site delivery", "Alag se intezaam", "Aksar ghar tak parcel", "Ghar ya site address par"],
      ],
    },
    faqs: [
      {
        q: "Quick commerce hardware shop kya hota hai?",
        a: "Aisi online dukan jo hardware aur building material local stock se ghante bhar ke andar deliver kare. IntriHub Bengaluru mein 60 minute delivery deta hai.",
      },
      {
        q: "Kya Bengaluru ke bahar bhi quick delivery hai?",
        a: "Abhi Bengaluru ke bahar delivery 3 se 7 business din mein hoti hai.",
      },
      {
        q: "Kaunsa saaman quick delivery mein aata hai?",
        a: "Hardware, electrical, plumbing, adhesives jaise roz kaam aane wale items. Product page par stock dekh lo.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/60-minute-express-delivery", label: "60-minute express delivery" },
      { href: "/one-platform-multiple-categories", label: "Ek platform, kai categories" },
      { href: "/instant-hardware-delivery-bangalore", label: "Instant hardware delivery" },
      { href: "/multi-vendor-marketplace-bengaluru", label: "Multi-vendor marketplace" },
    ],
    updated: "2026-12-21",
  },
  "same-day-building-material-delivery-bangalore": {
    h1: "Same Day Building Material Delivery in Bangalore",
    answer:
      "Yes, you can get building material the same day in Bengaluru. IntriHub offers 60-minute delivery in Bengaluru on in-stock items, so tiles, plywood, hardware, electrical and plumbing items can reach your site the same day. For large loads such as cement bags, bricks or sand, confirm the timing on WhatsApp before you order.",
    hinglish:
      "Kal tak ka wait nahi kar sakte? Bengaluru mein in-stock saaman 60 minute delivery ke saath aata hai. Cement, eent ya ret ki badi quantity ho toh pehle WhatsApp par time confirm kar lo, phir order karo.",
    shopLinks: [
      { href: "/shop/cement-concrete", label: "Cement & concrete" },
      { href: "/shop/bricks-blocks", label: "Bricks & blocks" },
      { href: "/shop/sand-aggregates", label: "Sand & aggregates" },
      { href: "/shop/tiles-flooring", label: "Tiles" },
      { href: "/shop/plywood-laminates-surfaces", label: "Plywood" },
    ],
    table: {
      caption: "Order ke hisaab se same-day delivery kaise milegi",
      headers: ["Order", "Kya karein"],
      rows: [
        ["Chhote items (hardware, wire, fittings)", "Seedha website par order karo, product page par stock dekh lo"],
        ["Tiles, plywood (kuch box / sheet)", "Stock dekh kar order karo, site address mein landmark daalo"],
        ["Badi quantity (cement, eent, ret, steel)", "Order se pehle WhatsApp +91 70901 20211 par time confirm karo, ya bulk orders page dekho"],
        ["Bengaluru ke bahar", "Delivery 3 se 7 din mein hoti hai, same day nahi"],
      ],
    },
    faqs: [
      {
        q: "Same day delivery kahan milti hai?",
        a: "Bengaluru mein. Wahan in-stock items par 60-minute delivery hai. Bengaluru ke bahar India mein 3 se 7 din lagte hain.",
      },
      {
        q: "Kya cement aur eent bhi usi din aa sakte hain?",
        a: "Bhaari aur badi quantity ka time stock aur gaadi par depend karta hai. Order se pehle WhatsApp par confirm kar lo taaki site par mazdoor wait na karein.",
      },
      {
        q: "Delivery jaldi kaise milegi?",
        a: "Exact item aur quantity chuno, stock check karo, site address ke saath landmark aur site par kisi ka phone number daalo, aur phone chalu rakho.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/60-minute-express-delivery", label: "60-minute express delivery" },
      { href: "/direct-to-site-delivery", label: "Direct site delivery" },
      { href: "/building-material-delivery-bangalore", label: "Building material delivery, Bangalore" },
      { href: "/guides/building-material-list-for-house-construction-bengaluru", label: "Ghar banane ki material list (guide)" },
    ],
    updated: "2026-12-22",
  },

  "online-construction-material-shop-bangalore": {
    h1: "Online Construction Material Shop in Bangalore: Structure to Finish",
    answer:
      "IntriHub's online construction material shop covers every stage of a Bengaluru build: cement, TMT steel, bricks, blocks and sand for the structure; plumbing, electrical and waterproofing for services; and tiles, plywood, paint and fittings for finishing. Each product page shows the listed price, and orders come with a GST invoice and site delivery.",
    hinglish:
      "Neev se lekar painting tak, har stage ka saaman alag dukan se lene ki jagah ek jagah se lo. Neeche ki table mein dekho kis stage par kaunsi category kholni hai.",
    shopLinks: [
      { href: "/shop/cement-concrete", label: "Cement & concrete" },
      { href: "/shop/steel-rebar", label: "Steel & rebar" },
      { href: "/shop/bricks-blocks", label: "Bricks & blocks" },
      { href: "/shop/sand-aggregates", label: "Sand & aggregates" },
      { href: "/shop/roofing-sheets", label: "Roofing & sheets" },
    ],
    table: {
      caption: "Construction stage ke hisaab se material",
      headers: ["Stage", "Material", "IntriHub category"],
      rows: [
        ["Neev aur structure", "Cement, TMT steel, sand, aggregates", "Cement & Concrete, Steel & Rebar, Sand & Aggregates"],
        ["Deewar", "Bricks, blocks", "Bricks & Blocks"],
        ["Chhat", "Roofing sheets, waterproofing", "Roofing & Sheets, Waterproofing & Adhesives"],
        ["Services", "Wires, conduits, pipes, tanks", "Electricals & Wires, Plumbing & Tanks"],
        ["Finishing", "Tiles, plywood, paint, sanitaryware, doors", "Tiles & Flooring, Plywood, Paints, Sanitaryware, Doors"],
      ],
    },
    faqs: [
      {
        q: "Ghar banane ke liye kaun kaun sa material chahiye?",
        a: "Upar ki table stage-wise list deti hai. Poori list ke liye Bengaluru house construction material list guide padho.",
      },
      {
        q: "Cement aur steel ka rate kahan dekhein?",
        a: "Cement price in Bangalore aur TMT bar price in Bangalore pages par, aur har product page par listed price hai.",
      },
      {
        q: "Poore project ka saaman ek saath le sakte hain?",
        a: "Haan. Bulk orders page par apni list (BOQ) bhejo; stage ke hisaab se phased delivery ho sakti hai.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/guides/building-material-list-for-house-construction-bengaluru", label: "House construction material list, Bengaluru" },
      { href: "/cement-price-in-bangalore", label: "Cement price in Bangalore" },
      { href: "/tmt-bar-price-in-bangalore", label: "TMT bar price in Bangalore" },
      { href: "/bulk-orders", label: "Bulk orders" },
    ],
    updated: "2026-12-22",
  },

  "buy-hardware-tools-online-bangalore": {
    h1: "Buy Hardware Tools Online in Bangalore",
    answer:
      "To buy hardware tools online in Bengaluru, open IntriHub's site tools and safety category for tools and protective gear, and the hardware and fasteners category for screws, anchors and fixings. Check the listed price and specifications on each product page, add them to the same cart as your other materials, and get 60-minute delivery in Bengaluru.",
    hinglish:
      "Drill bit toot gaya ya site par helmet-gloves kam pad gaye? Tools aur safety gear ek category mein, screw aur fixing doosri mein. Dono ek hi order mein mangwao.",
    shopLinks: [
      { href: "/shop/site-tools-safety", label: "Site tools & safety" },
      { href: "/shop/hardware-fasteners", label: "Hardware & fasteners" },
      { href: "/shop/doors-windows-locks", label: "Locks & door hardware" },
      { href: "/shop/kitchen-wardrobe-fittings", label: "Kitchen & wardrobe fittings" },
    ],
    table: {
      caption: "Kaam ke hisaab se kahan dekhein",
      headers: ["Kaam", "Kya chahiye", "Category"],
      rows: [
        ["Drilling aur fixing", "Tools, drill bits, screws, anchors", "Site Tools & Safety, Hardware & Fasteners"],
        ["Site safety", "Helmet, gloves, goggles jaisa safety gear", "Site Tools & Safety"],
        ["Door aur furniture fitting", "Hinges, handles, locks, channels", "Doors, Windows & Locks, Kitchen & Wardrobe Fittings"],
      ],
    },
    faqs: [
      {
        q: "Kaunse tools milte hain?",
        a: "Jo tools abhi listed hain woh Site Tools & Safety category mein hain, price aur specs ke saath. Koi khaas tool na mile toh WhatsApp par poochh lo.",
      },
      {
        q: "Tools ke saath screws aur fixings bhi ek order mein aa sakte hain?",
        a: "Haan. Tools, fasteners aur baaki material sab ek cart mein add karke ek saath order kar sakte ho.",
      },
      {
        q: "Contractor team ke liye zyada quantity chahiye?",
        a: "Bulk orders page se ya +91 70901 20211 par quote lo. Orders par GST invoice milta hai.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/guides/hardware-material-online-buying-guide-india", label: "Hardware material online buying guide" },
      { href: "/hardwareshop", label: "Hardware shop online" },
      { href: "/screw-to-complete-project", label: "Screw se poore project tak" },
      { href: "/bulk-orders", label: "Bulk orders" },
    ],
    updated: "2026-12-22",
  },

  "online-tiles-and-plywood-shop-bangalore": {
    h1: "Online Tiles and Plywood Shop in Bangalore",
    answer:
      "IntriHub sells tiles and plywood online for Bengaluru homes and interiors in one cart: vitrified, wall, floor and bathroom tiles in the tiles category, and marine and waterproof plywood, laminates and surfaces in the plywood category. Use the quantity calculator on tile product pages for box counts, and compare per-sheet plywood prices before ordering.",
    hinglish:
      "Flooring ke tiles aur wardrobe-kitchen ka plywood, dono interior ke sabse bade kharche hain. Dono ek jagah se lo: tiles ke box calculator se gino, plywood ka grade kaam ke hisaab se chuno.",
    shopLinks: [
      { href: "/shop/tiles-flooring", label: "Tiles & flooring" },
      { href: "/shop/plywood-laminates-surfaces", label: "Plywood, laminates & surfaces" },
      { href: "/shop/kitchen-wardrobe-fittings", label: "Kitchen & wardrobe fittings" },
      { href: "/shop/waterproofing-adhesives", label: "Tile adhesives" },
    ],
    table: {
      caption: "Khareedne se pehle kya check karein",
      headers: ["", "Tiles", "Plywood"],
      rows: [
        ["Pehla sawaal", "Kahan lagegi: floor, wall ya bathroom", "Kahan lagega: dry wardrobe ya geeli jagah (kitchen sink, bathroom)"],
        ["Spec", "Size, finish (matte / glossy), ek box kitne sq.ft cover karta hai", "Grade (MR, BWR, BWP / marine), thickness"],
        ["Quantity", "Area (sq.ft) + thoda wastage, calculator se box count", "Carpenter ki cutting list se sheet count"],
        ["Dhyan rakhein", "Saare box ek hi batch / shade ke hon", "Geeli jagah par waterproof ya marine grade"],
      ],
    },
    faqs: [
      {
        q: "Kitne box tiles lagenge?",
        a: "Tile product page ka calculator sq.ft se box count batata hai. Tareeka samajhna ho toh tile quantity calculation guide padho.",
      },
      {
        q: "Kitchen ke liye kaunsa plywood lein?",
        a: "Sink aur paani wali jagah ke liye waterproof (BWP) ya marine grade, sookhi wardrobe ke liye MR bhi chal jaata hai. Final grade apne carpenter se confirm karo.",
      },
      {
        q: "Tiles aur plywood ek hi order mein aa sakte hain?",
        a: "Haan. Dono ek cart mein add karke ek saath order kar sakte ho, GST invoice ke saath.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/guides/vitrified-tiles-online-buying-guide", label: "Vitrified tiles buying guide" },
      { href: "/guides/tile-quantity-calculation-guide", label: "Tile quantity calculation" },
      { href: "/plywood-price-per-sheet-bangalore", label: "Plywood price per sheet, Bangalore" },
      { href: "/plywood/marine-plywood", label: "Marine plywood" },
    ],
    updated: "2026-12-22",
  },

  "wholesale-hardware-shop-online-bangalore": {
    h1: "Wholesale Hardware Orders Online in Bangalore",
    answer:
      "For wholesale-size hardware and building material orders in Bengaluru, send IntriHub's bulk orders desk your bill of quantities or a WhatsApp list. You get one consolidated quote with quantity-based rates and GST included, phased deliveries to your site by construction stage, and a B2B GST invoice for input tax credit.",
    hinglish:
      "Project ka saaman item-by-item cart mein daalne ki zaroorat nahi. Apni BOQ ya list WhatsApp par bhejo, quantity ke hisaab se ek quote milega, aur saaman stage-wise site par aayega.",
    shopLinks: [
      { href: "/shop/hardware-fasteners", label: "Hardware & fasteners" },
      { href: "/shop/electricals-wires", label: "Electricals & wires" },
      { href: "/shop/plumbing-tanks", label: "Plumbing & tanks" },
      { href: "/shop/cement-concrete", label: "Cement & concrete" },
    ],
    table: {
      caption: "Bulk order kaise hota hai",
      headers: ["Step", "Kya hota hai"],
      rows: [
        ["1. List bhejo", "BOQ, floor plan ya WhatsApp par simple list"],
        ["2. Quote", "Saare items ka ek quote, quantity ke hisaab se rate, GST ke saath"],
        ["3. Delivery", "Quote approve karne par construction stage ke hisaab se phased delivery"],
        ["4. Invoice", "HSN/SAC codes ke saath B2B GST invoice (ITC ke liye)"],
      ],
    },
    faqs: [
      {
        q: "Bulk pricing kitne ke order par milti hai?",
        a: "Bulk orders page ke hisaab se contractor pricing ₹25,000 se upar ke orders par hai. Exact rate aapki list ke quote mein milega.",
      },
      {
        q: "Kya GST invoice par input tax credit le sakte hain?",
        a: "Haan, bulk orders par HSN/SAC codes ke saath B2B GST invoice milta hai.",
      },
      {
        q: "Kya saara saaman ek saath aana zaroori hai?",
        a: "Nahi. Floor ya stage ke hisaab se phased delivery schedule kar sakte ho.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/bulk-orders", label: "Bulk orders" },
      { href: "/gst-invoicing-procurement", label: "GST invoicing" },
      { href: "/for-contractors", label: "IntriHub for contractors" },
      { href: "/builder-friendly-procurement", label: "Builder procurement" },
    ],
    updated: "2026-12-22",
  },

  "online-sanitary-and-plumbing-store": {
    h1: "Sanitary and Plumbing Store Online: What to Order First",
    answer:
      "A bathroom needs two sets of material at different times: plumbing that goes in first (pipes, fittings, valves and the water tank) and sanitaryware fitted at the end (WC, wash basin, taps and shower). IntriHub's online sanitary and plumbing store lists both, so you can order the hidden plumbing before tiling and the fittings after.",
    hinglish:
      "Pehle pipe, baad mein commode-basin. Tiling se pehle concealed plumbing ka saaman chahiye, aur tiling ke baad sanitaryware. Dono ek hi account se, kaam ke stage ke hisaab se mangwao.",
    shopLinks: [
      { href: "/shop/plumbing-tanks", label: "Plumbing & tanks" },
      { href: "/shop/sanitaryware-bath", label: "Sanitaryware & bath" },
      { href: "/shop/waterproofing-adhesives", label: "Waterproofing" },
      { href: "/shop/tiles-flooring", label: "Bathroom tiles" },
    ],
    table: {
      caption: "Bathroom ka saaman kis order mein lein",
      headers: ["Stage", "Kya chahiye", "Category"],
      rows: [
        ["1. Plaster / tiling se pehle", "CPVC / PVC pipes, elbows, tees, valves", "Plumbing & Tanks"],
        ["2. Floor aur deewar", "Waterproofing, tile adhesive", "Waterproofing & Adhesives"],
        ["3. Tiling", "Bathroom floor aur wall tiles", "Tiles & Flooring"],
        ["4. Aakhri fitting", "WC, wash basin, taps, shower", "Sanitaryware & Bath"],
      ],
    },
    faqs: [
      {
        q: "Sanitaryware pehle le lein ya baad mein?",
        a: "Pipes aur fittings pehle chahiye kyunki woh deewar mein jaate hain. Sanitaryware tiling ke baad fit hota hai, toh use baad mein mangwa sakte ho.",
      },
      {
        q: "CPVC aur PVC mein kya farak hai?",
        a: "Aam taur par CPVC garam aur thande paani ki supply line ke liye, aur PVC thande paani aur drainage ke liye use hota hai. Size aur type plumber se confirm karo.",
      },
      {
        q: "Plumbing aur sanitary ka saaman ek hi jagah milega?",
        a: "Haan, dono categories IntriHub par hain aur ek cart mein order ho sakti hain.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/plumbing/cpvc-pipes", label: "CPVC pipes" },
      { href: "/sanitaryware/wash-basin", label: "Wash basins" },
      { href: "/bathroom-tiles-price-in-bangalore", label: "Bathroom tiles price, Bangalore" },
      { href: "/online-sanitaryware-dukan", label: "Online sanitaryware dukan" },
    ],
    updated: "2026-12-22",
  },

  "buy-electrical-goods-online-bangalore": {
    h1: "Buy Electrical Goods Online in Bangalore: New Home List",
    answer:
      "For a new home or rewiring job in Bengaluru, buy electrical goods in three groups: wiring items such as wires, conduits and distribution boards; visible fittings such as modular switches and sockets; and fixtures such as lights and fans. IntriHub's electricals, lighting and fans categories cover these groups, so your electrician's list goes in one order.",
    hinglish:
      "Electrician jo list deta hai usme teen tarah ka saaman hota hai: deewar ke andar ki wiring, bahar dikhne wale switch-socket, aur light-pankhe. Teeno IntriHub par ek order mein.",
    shopLinks: [
      { href: "/shop/electricals-wires", label: "Electricals & wires" },
      { href: "/shop/lights-lighting", label: "Lights & lighting" },
      { href: "/shop/fans-ventilation", label: "Fans & ventilation" },
      { href: "/shop/solar-energy", label: "Solar & energy" },
    ],
    table: {
      caption: "Electrical saaman ke 3 group",
      headers: ["Group", "Examples", "Kab chahiye", "Category"],
      rows: [
        ["Wiring", "Wires, conduits, distribution board", "Plaster se pehle", "Electricals & Wires"],
        ["Fittings", "Modular switches, sockets, plates", "Paint ke baad", "Electricals & Wires"],
        ["Fixtures", "Lights, fans, exhaust", "Aakhri stage", "Lights & Lighting, Fans & Ventilation"],
      ],
    },
    faqs: [
      {
        q: "Kaunsa brand lein?",
        a: "Product page par brand aur specs likhe hain. Electrician ki list mein jo brand aur rating hai, usi se match karke chuno.",
      },
      {
        q: "Electrician ki list bhej kar order ho sakta hai?",
        a: "Haan. List WhatsApp par +91 70901 20211 par bhejo, ya badi list ho toh bulk orders page se quote lo.",
      },
      {
        q: "Switch aur wire ek hi order mein aa sakte hain?",
        a: "Haan, wiring, switches, lights aur fans sab ek cart mein order kar sakte ho, GST invoice ke saath.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/electrical/switches-and-sockets", label: "Switches & sockets" },
      { href: "/electrical/wires-and-cables", label: "Wires & cables" },
      { href: "/electrical-wire-price-per-meter", label: "Electrical wire price per meter" },
      { href: "/electrical-hardware-shop-online-bangalore", label: "Electrical hardware shop online" },
    ],
    updated: "2026-12-22",
  },

  "online-building-material-store": {
    h1: "Online Building Material Store for Homes Across India",
    answer:
      "IntriHub is an online building material store based in Bengaluru that delivers across India. It brings tiles, cement, steel, plywood, electrical, plumbing, sanitaryware, paint and other categories from multiple vendors into one cart, shows the listed price on each product, and issues GST invoices. Delivery takes 60 minutes in Bengaluru and 3 to 7 days elsewhere.",
    hinglish:
      "Bengaluru mein ho toh ghante bhar mein, baaki India mein 3 se 7 din mein. 20+ categories ka saaman ek cart mein, price pehle se dikhta hai, aur bill GST ke saath.",
    shopLinks: [
      { href: "/shop", label: "Saari categories" },
      { href: "/shop/tiles-flooring", label: "Tiles" },
      { href: "/shop/cement-concrete", label: "Cement" },
      { href: "/shop/plywood-laminates-surfaces", label: "Plywood" },
      { href: "/shop/sanitaryware-bath", label: "Sanitaryware" },
    ],
    table: {
      caption: "Bengaluru vs baaki India",
      headers: ["", "Bengaluru", "Baaki India"],
      rows: [
        ["Delivery", "60 minute", "3 se 7 din"],
        ["Price", "Product page par listed", "Product page par listed"],
        ["Bill", "GST invoice", "GST invoice"],
        ["Help", "Call / WhatsApp +91 70901 20211", "Call / WhatsApp +91 70901 20211"],
      ],
    },
    faqs: [
      {
        q: "Kya IntriHub poore India mein deliver karta hai?",
        a: "Haan. Bengaluru mein 60 minute delivery hai, aur baaki India mein delivery 3 se 7 din mein hoti hai. Details shipping policy mein hain.",
      },
      {
        q: "Galat ya toota saaman aaye toh?",
        a: "Returns policy page par return aur replacement ki shartein likhi hain. Saaman milte hi check karo aur support ko batao.",
      },
      {
        q: "Alag-alag category ka saaman ek order mein le sakte hain?",
        a: "Haan. Tiles, cement, electrical, plumbing sab ek cart mein add karke ek order mein mangwa sakte ho.",
      },
      CONTACT_FAQ,
    ],
    related: [
      { href: "/pan-india-delivery", label: "Pan-India delivery" },
      { href: "/one-order-multiple-materials", label: "Ek order, kai materials" },
      { href: "/shipping-policy", label: "Shipping policy" },
      { href: "/returns-policy", label: "Returns policy" },
    ],
    updated: "2026-12-22",
  },

};

export function getKeywordLandingContent(slug: string): KeywordLandingContent | undefined {
  return KEYWORD_LANDING_CONTENT[slug];
}
