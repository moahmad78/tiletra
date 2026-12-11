<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Security & Secret Masking Rule
- **NEVER** print, log, or output raw API tokens, secret keys, or passwords in terminal outputs, script logs, or user messages.
- Always mask sensitive credentials (e.g. `EAA5e9...xxxx`, `rzp_live_...xxxx`, `re_eDQ...xxxx`).

# Project Scope & Lock Rules (ACTIVE)
- **LOCKED (NO CHANGES):** 
  - User Mobile App (`intrihub-mobile/`) is LOCKED. Do not make any edits or changes.
  - Business App (`intrihub-business/`) is LOCKED. Do not make changes unless requested.
- **ACTIVE WORKING DIRECTORY:** 
  - Website / Web Customer Portal (`app/`, `components/`, `lib/`, `docs/`, `scripts/`, `public/`, etc.) for SEO Build Sprint.

# Release AAB Output Rule
- Whenever a Play Store release `.aab` is built for `intrihub-mobile` or `intrihub-business`, save it directly in `D:\Intrihub\release\` (no subfolders, no duplicate copies) and remove the previous `.aab` for that app so `D:\Intrihub\release\` only contains the latest mobile and business `.aab` files.

