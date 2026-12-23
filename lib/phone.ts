/** Ten digits, or "" when the account has only a stand-in (accounts made with email or Google). */
export const realPhone = (p?: string | null) => (p && !/^(google|email|guest)_/.test(p) ? p.replace(/\D/g, "").slice(-10) : "");
export const showPhone = (p?: string | null) => { const d = realPhone(p); return d ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : ""; };
