/** A full web link to a file, or a path of our own such as /uploads/tile.webp. "www.intrihub.com" is neither. */
export const isPhotoLink = (text: unknown): boolean =>
  typeof text === "string" && /^(https?:\/\/[^\s/?#]+(\.[^\s/?#]+|:\d+)\/[^\s]+|\/[^\s/][^\s]*)$/i.test(text.trim());

export const PHOTO_LINK_ERROR = "This photo link will not work. Upload the photo, or paste its full link starting with https://";

/** The first photo in an item sent by the app that is not a usable link. Photos the item already has are left alone. */
export function badPhotoLink(body: any, saved: string[] = []): string | undefined {
  const variants = Array.isArray(body?.variants) ? body.variants : [];
  const sent = [
    ...(Array.isArray(body?.images) ? body.images : [body?.images]),
    ...(body?.colorImages && typeof body.colorImages === "object" ? Object.values(body.colorImages) : []),
    ...variants.flatMap((v: any) => [v?.image, v?.swatchImage, ...(Array.isArray(v?.images) ? v.images : [])]),
  ];
  const bad = sent.find((photo) => photo && !isPhotoLink(photo) && !saved.includes(photo));
  return bad === undefined ? undefined : String(bad);
}
