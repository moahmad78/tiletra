/**
 * Default homepage banners: shown when the admin has not set any, used by the seed, and by
 * scripts/update-homepage-banners.ts to refresh the stored ones.
 *
 * IntriHub sells every material (electricals, hardware, plywood, paint, tiles, POP and more), so the
 * set leads with the full range and gives each main category its own slide.
 */
export interface HomepageBanner {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  cta: string;
  href: string;
  image: string;
  bgGradient: string;
  order: number;
}

export const HOMEPAGE_BANNERS: HomepageBanner[] = [
  {
    id: "slide-1",
    badge: "Every Material. Every Space.",
    title: "Everything for your home, in one order",
    subtitle: "Electricals, hardware, plywood, paint, tiles and POP from verified Bengaluru sellers, delivered to your site.",
    cta: "Shop All Materials",
    href: "/shop",
    image: "/images/banners/banner-slide-1.jpg",
    bgGradient: "from-[#052a51]/95 via-[#052a51]/80 to-transparent",
    order: 0,
  },
  {
    id: "slide-2",
    badge: "Electricals & Paint",
    title: "Wires, switches, lights and wall paint",
    subtitle: "Branded electricals and paints with a GST invoice, from shops near you.",
    cta: "Shop Electricals",
    href: "/shop/electricals-wires",
    image: "/images/categories/cat-lighting.jpg",
    bgGradient: "from-[#0c3966]/95 via-[#052a51]/85 to-transparent",
    order: 1,
  },
  {
    id: "slide-3",
    badge: "For Carpenters & Contractors",
    title: "Plywood, hardware and fittings",
    subtitle: "Plywood, laminates, hinges, channels and screws for every interior job.",
    cta: "Shop Plywood",
    href: "/shop/plywood-laminates-surfaces",
    image: "/images/categories/cat-paints.jpg",
    bgGradient: "from-[#1a1c29]/95 via-[#052a51]/85 to-transparent",
    order: 2,
  },
  {
    id: "slide-4",
    badge: "Tiles & Bath",
    title: "Tiles, sanitaryware and bath fittings",
    subtitle: "Floor and wall tiles, sanitaryware and CP fittings for every room.",
    cta: "Shop Tiles",
    href: "/shop/tiles-flooring",
    image: "/images/banners/banner-slide-2.jpg",
    bgGradient: "from-[#031d38]/95 via-[#052a51]/85 to-transparent",
    order: 3,
  },
];
