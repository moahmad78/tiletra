/** The number and email a shop was approved with are its login, so only IntriHub may change them. */
export const VENDOR_LOGIN_LOCKED = "Your login number and email can only be changed by IntriHub. Call +91 70901 20211.";

const ten = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-10);
const mail = (v: unknown) => String(v ?? "").trim().toLowerCase();

/** True when the input holds a different login number or email. Empty or missing values change nothing. */
export function changesVendorLogin(
  current: { contactPhone: string; contactEmail: string },
  input: { contactPhone?: unknown; contactEmail?: unknown }
) {
  return (
    Boolean(ten(input.contactPhone) && ten(input.contactPhone) !== ten(current.contactPhone)) ||
    Boolean(mail(input.contactEmail) && mail(input.contactEmail) !== mail(current.contactEmail))
  );
}
