import { create } from "zustand";

/**
 * Where to send a guest after they log in (e.g. back to buying what they picked).
 * The login screen always lands on the Profile tab; Profile reads and clears this once.
 */
interface PostLoginState {
  redirectTo: string | null;
  setRedirect: (path: string | null) => void;
  consumeRedirect: () => string | null;
}

export const usePostLoginStore = create<PostLoginState>((set, get) => ({
  redirectTo: null,
  setRedirect: (path) => set({ redirectTo: path }),
  consumeRedirect: () => {
    const path = get().redirectTo;
    if (path) set({ redirectTo: null });
    return path;
  },
}));
