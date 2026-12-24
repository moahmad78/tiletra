/**
 * Whose cart and wishlist this browser holds. No imports: both stores and the sync use it.
 *  owner: the account they belong to. None = picked before logging in.
 *  cart / wish: a change that has not reached the account yet.
 */
type SavedMeta = { owner?: string; at?: number; cart?: string; wish?: string };
const KEY = "intrihub-saved-sync";

export function savedMeta(): SavedMeta {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
}

export function setSavedMeta(change: Partial<SavedMeta>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...savedMeta(), ...change }));
  } catch {}
}

export function markChanged(what: "cart" | "wish"): string {
  const token = `${Date.now()}-${Math.random()}`;
  setSavedMeta({ [what]: token });
  return token;
}

/** Forgets the change unless a newer one came in meanwhile. */
export function markSaved(what: "cart" | "wish", token?: string) {
  if (token && savedMeta()[what] === token) setSavedMeta({ [what]: undefined });
}

export function resetSavedMeta() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
