/**
 * Client IP for rate limits.
 *
 * Production nginx sets `X-Real-IP $remote_addr` (overwriting anything the client sent) and
 * *appends* to `X-Forwarded-For` ($proxy_add_x_forwarded_for), so the FIRST X-Forwarded-For entry
 * is whatever the client typed. Use X-Real-IP, else the LAST X-Forwarded-For entry (the one our
 * proxy added), never the first.
 */
export function clientIpFrom(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return "unknown";
}
