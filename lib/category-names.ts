/** One-word names for the small category pictures. */
const SHORT: Record<string, string> = {
  "Tiles & Stone": "Tiles",
  "Paint & Finishes": "Paints",
  "False Ceiling": "Ceiling",
  "Doors & Windows": "Doors",
  "Glass & Mirror": "Glass",
  "Hardware & Fittings": "Hardware",
  "Kitchen & Wardrobe": "Kitchen",
  "Plumbing & Sanitary": "Plumbing",
  "Wall & Surface": "Wall",
  "Decor & Accessories": "Decor",
  "Curtains & Blinds": "Curtains",
  "Office & Commercial": "Office",
  "Outdoor & Landscape": "Outdoor",
  "Safety & Fire": "Safety",
  "Tools & Consumables": "Tools",
};
export const shortCategoryName = (name: string) => SHORT[name] || name;
