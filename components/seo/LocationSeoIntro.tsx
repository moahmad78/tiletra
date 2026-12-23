import type { SeoLocation } from "@/lib/data/seo-locations";

/** What we deliver in one area, on /shop/[category]/[location]. */
export default function LocationSeoIntro({ categoryName, location }: { categoryName: string; location: SeoLocation }) {
  const lists: [string, string[]][] = [["We deliver to", location.serviceableSubAreas || []], ["People buy here", location.popularCategories || []]];
  return (
    <div className="f-card f-pad f-areaintro">
      <h2>{categoryName} in {location.name}</h2>
      <p className="f-mut">{location.uniqueIntro}</p>
      {lists.map(([title, items]) => items.length > 0 && <div key={title}><h3>{title}</h3><p className="f-mut">{items.join(", ")}</p></div>)}
      <p className="f-mut">{location.deliveryPolicyNote}</p>
    </div>
  );
}
