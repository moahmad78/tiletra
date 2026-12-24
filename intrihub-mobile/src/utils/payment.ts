/** Cash on delivery? The server writes "COD", older orders say "cod" or "Cash on Delivery". */
export const isCod = (method?: string | null): boolean => /cod|cash/i.test(method || "");
