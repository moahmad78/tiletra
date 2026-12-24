/**
 * Pages worth linking from a category page: sub-types, price pages and guides.
 * Keys are final category slugs. scripts/seo-check.ts reads this file to make
 * sure these pages do not become orphans.
 */
export const CATEGORY_LINKS: Record<string, Array<[label: string, href: string]>> = {
  "tiles-flooring": [
    ["Vitrified tiles", "/tiles/vitrified-tiles"],
    ["Floor tiles", "/tiles/floor-tiles"],
    ["Wall tiles", "/tiles/wall-tiles"],
    ["Bathroom tiles", "/tiles/bathroom-tiles"],
    ["Vitrified tiles price", "/vitrified-tiles-price-in-bangalore"],
    ["Wall tiles price per sq ft", "/wall-tiles-price-per-sq-ft"],
    ["Bathroom tiles price", "/bathroom-tiles-price-in-bangalore"],
    ["Vitrified tiles buying guide", "/guides/vitrified-tiles-online-buying-guide"],
  ],
  "plywood-laminates-surfaces": [
    ["Marine plywood", "/plywood/marine-plywood"],
    ["IS:710 waterproof plywood", "/plywood/710-waterproof-plywood"],
    ["MDF boards", "/plywood/mdf-board"],
    ["Plywood price per sheet", "/plywood-price-per-sheet-bangalore"],
  ],
  "electricals-wires": [
    ["Wires and cables", "/electrical/wires-and-cables"],
    ["Switches and sockets", "/electrical/switches-and-sockets"],
    ["Wire price per metre", "/electrical-wire-price-per-meter"],
  ],
  "plumbing-tanks": [
    ["CPVC pipes", "/plumbing/cpvc-pipes"],
    ["CPVC pipe price list", "/cpvc-pipe-price-list"],
    ["PVC pipes and plumbing material", "/pvc-pipes-plumbing-material-bengaluru"],
  ],
  "sanitaryware-bath": [
    ["Wash basins", "/sanitaryware/wash-basin"],
    ["Bathroom fittings and sanitaryware", "/bathroom-fittings-sanitaryware-bengaluru"],
  ],
  "hardware-fasteners": [
    ["Door fittings", "/hardware/door-fittings"],
    ["Building material delivery in Bangalore", "/building-material-delivery-bangalore"],
    ["Interior material supplier in Bangalore", "/interior-material-supplier-bangalore"],
  ],
};
