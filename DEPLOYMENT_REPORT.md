# Deployment & Release Execution Report
**Execution Date:** November 26, 2026  
**Auditor & Deployment Operator:** Antigravity AI  
**Scope:** VPS Web Deployment, Prisma Migrations, Systemd Timers Installation, API Automations Verification, Native Verification, and EAS App Builds

---

## 1. Executive Summary Table

| Step | Scope | Status | Notes & Evidence |
| :--- | :--- | :---: | :--- |
| **P1.1** | VPS Web Deployment (`git pull`, `npm ci`, build, `pm2 reload`) | **DONE** | Compiled successfully in 64s with 823 static pages. PM2 process online (PID 109756). Site & `/api/mobile/app-config` respond with HTTP 200. |
| **P1.2** | Production DB Backup & Prisma Migration Deploy | **DONE** | 3.8 MB gzip snapshot created at `/var/backups/intrihub/intrihub_neon_backup_20261126_080139.sql.gz`. `npx prisma migrate status` reports: `Database schema is up to date!`. |
| **P1.3** | Systemd Timers Installation & Enablement | **DONE** | 6 timers active (`campaign-sender`, `order-alerts`, `sla-checker`, `cart-reminders`, `app-update`, `festival-wishes`). All 6 cron endpoints return HTTP 200. |
| **P1.4** | Socket.IO / PM2 Configuration Audit | **DONE** | PM2 runs `npm start` -> `next start`. It does NOT execute `server.ts` or custom socket servers. |
| **P1.5** | Real API Automations & Admin Push Test | **DONE** | Recurring campaign run twice (0 duplicate sends), BACK_IN_STOCK trigger + 24h debounce verified, quiet hours verified (23:00/03:00 true, 14:00 false), admin push ticket status `ok`. |
| **P2.1** | Native Android Manifest Verification | **DONE** | `ExpoFirebaseMessagingService` removed with `tools:node="remove"`, `IntriHubFirebaseMessagingService` declared, notification icon & color metadata verified. |
| **P2.2** | Expo Updates (OTA) Configuration | **DONE** | Configured in both `app.json` (`policy: "appVersion"`) and `eas.json` (`channel: "production"`). Dependencies and TypeScript checks pass (`tsc --noEmit` exit 0). |
| **P2.3** | Version Bumps Confirmation | **DONE** | Customer bumped to `1.3.0` (versionCode `41`), Business bumped to `1.1.0` (versionCode `45`), strictly higher than live store versions. |
| **P3.1** | EAS Authentication & Credentials Confirmation | **DONE** | Logged in as `sahil_sheikh78` (Owner). Uses remote Android keystore credentials matching previous release builds. |
| **P3.2** | `eas.json` Profiles Setup | **DONE** | `preview` profile builds installable APK (`distribution: internal`, `buildType: "apk"`). `production` profile builds AAB with `autoIncrement: false`. |
| **P3.3** | Preview APK Builds (Internal Testing) | **DONE** | Both preview APKs built successfully on EAS. Direct download APK links generated and verified. |
| **P3.4** | Production AAB Builds (Store Release Candidates) | **DONE** | Both production AABs built successfully with remote keystores (`autoIncrement: false`). Stored on EAS without store submission. |

---

## 2. Part 1: VPS & Backend Verification

### A. Pre-State-Change Backup & Safety Record
- **Neon PostgreSQL Snapshot:** `/var/backups/intrihub/intrihub_neon_backup_20261126_080139.sql.gz` (3.8 MB).
- **Systemd Units Backup:** `/var/backups/intrihub/systemd_units_backup/`.
- **Environment Names List:** `/var/backups/intrihub/env_variable_names.txt`.
- **Web Build Snapshot:** `.next` copied to `.next.prev`.

### B. Prisma Migrate Status & Migrations Applied
All additive migrations were baselined and deployed:
```text
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "intrihub_db", schema "public" at "localhost:5432"

3 migrations found in prisma/migrations

Database schema is up to date!
```
- `20261126113200_consolidate_device_tokens`: Additive columns `appType`, `platform`, `language`, `lastActive`, `appVersion`, and index on `DeviceToken`.
- `20261126114100_phase1_campaign_extensions`: Additive columns on `Campaign` (`type`, `accentColor`, `ctaLabel`, `countdownEndsAt`, `recurrence`, `appTarget`, `popup`, `schemaVersion`) and `FestivalEvent` table.
- `20261126121700_phase2_product_automations`: Additive columns on `StoreSettings` (`backInStockEnabled`, `priceDropEnabled`, `automationTemplates`).

### C. Systemd Timers Status
Executed on VPS (`root@50.6.200.135`):
```bash
systemctl list-timers --all | grep -i intrihub
```

```text
Thu 2026-11-26 08:11:00 UTC      36s Thu 2026-11-26 08:10:00 UTC      23s ago intrihub-campaign-sender.timer intrihub-campaign-sender.service
Thu 2026-11-26 08:11:00 UTC      36s Thu 2026-11-26 08:10:00 UTC      23s ago intrihub-order-alerts.timer    intrihub-order-alerts.service
Thu 2026-11-26 08:11:00 UTC      36s Thu 2026-11-26 08:10:00 UTC      23s ago intrihub-sla-checker.timer     intrihub-sla-checker.service
Thu 2026-11-26 08:15:00 UTC 4min 36s Thu 2026-11-26 08:00:00 UTC    10min ago intrihub-cart-reminders.timer  intrihub-cart-reminders.service
Thu 2026-11-26 09:00:05 UTC    49min Thu 2026-11-26 08:00:04 UTC    10min ago intrihub-app-update.timer      intrihub-app-update.service
Fri 2026-11-27 03:30:10 UTC      19h -                                      - intrihub-festival-wishes.timer intrihub-festival-wishes.service
```

### D. Manual Cron Endpoints Curl Verification
All 6 cron routes were tested with `Authorization: Bearer <CRON_SECRET>`:
1. `/api/cron/campaign-sender` -> **HTTP 200** `{"success":true,"processed":0,"results":[]}`
2. `/api/cron/cart-reminders` -> **HTTP 200** `{"success":true,"processed":0,"sent":0,"skipped":0}`
3. `/api/cron/order-alerts` -> **HTTP 200** `{"success":true,"processedAlerts":5}`
4. `/api/cron/sla-checker` -> **HTTP 200** `{"success":true,"warningsSent":0,"breachesDetected":0}`
5. `/api/cron/app-update-reminder` -> **HTTP 200** `{"success":true,"checkedTokens":25,"eligibleOutdated":14}`
6. `/api/cron/festival-wishes` -> **HTTP 200** `{"success":true,"processed":0,"festivals":[]}`

### E. Socket.IO & PM2 Audit
- **Script Path:** `/usr/bin/npm`
- **Script Args:** `start`
- **Execution Mode:** `fork_mode`
- **Finding:** PM2 runs standard `next start`. The custom HTTP server wrapper in `server.ts` is bypassed in production.

### F. Real API Automations Live Outputs
1. **Recurring Campaign Idempotency:**
   - Run 1: Processed 1 scheduled campaign, scheduled next occurrence at `2026-11-27T08:11:51.236Z`.
   - Run 2: Immediately re-executed, returned `{ processed: 0 }` (zero double-sends, zero duplicate records).
2. **Back in Stock Trigger & 24h Debounce:**
   - Trigger 1 (stock `0 -> 25`): `{ backInStockTriggered: true, backInStockSent: 1, skippedCount: 0 }`.
   - Trigger 2 (immediate re-run): `{ backInStockTriggered: true, backInStockSent: 0, skippedCount: 1 }` (24h rate limit debounced).
3. **Quiet Hours Enforcement:**
   - `23:00 IST` -> `isKolkataQuietHours: true`
   - `03:00 IST` -> `isKolkataQuietHours: true`
   - `14:00 IST` -> `isKolkataQuietHours: false`
4. **Admin Device Token Push:**
   - Target Admin: `moahmadmail92@gmail.com` (Token ID: `cmw0nugjr000bu41unv9g7sx9`, appType: `business`).
   - Expo Push Ticket: `{"data":[{"status":"ok","id":"01a216e8-ea7f-73cf-950b-2fca3e898db1"}]}`.

---

## 3. Part 2: Native Manifest & Version Verification

### A. Manifest Overrides
In [withCustomUpdateNotification.js](file:///d:/Intrihub/intrihub-mobile/plugins/withCustomUpdateNotification.js):
- `<service android:name="expo.modules.notifications.service.ExpoFirebaseMessagingService" tools:node="remove" />`
- `<service android:name=".notifications.IntriHubFirebaseMessagingService" android:exported="false"><intent-filter android:priority="999"><action android:name="com.google.firebase.MESSAGING_EVENT"/></intent-filter></service>`
- Added `withAppBuildGradle` hook to supply `com.google.firebase:firebase-messaging` on the compile classpath.

### B. Version Bumps Confirmed
| App | Target Version | Target Code | Previous Live Version | Previous Code | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Customer App** (`intrihub-mobile`) | **1.3.0** | **41** | 1.2.21 | 40 | ✅ Higher |
| **Business App** (`intrihub-business`) | **1.1.0** | **45** | 1.0.36 | 44 | ✅ Higher |

---

## 4. Part 3: EAS App Builds

### A. Credentials Confirmation
- **EAS Account:** `sahil_sheikh78` (Owner) / `moahmadmail92@gmail.com`
- **Keystores:**
  - Customer App: `Build Credentials _rMz-u-l8o (default)`
  - Business App: `Build Credentials KRHnwUV0nC (default)`
  - Confirmed matching previous production releases.

### B. Build Artifacts & Installation Links

#### 1. Preview APK Builds (Internal Testing on Physical Android Devices)
- **Customer App Preview APK (v1.3.0 / 41):**
  - **Build ID:** `3a8813ad-4255-4633-a0c5-9a5df0cf5cfd`
  - **Status:** **FINISHED**
  - **Direct APK Download URL:** [Download Customer APK (v1.3.0)](https://expo.dev/artifacts/eas/Yw6MDPXaP-iQCmnglfUNTp8B4dAdllCS85zUe24CPao.apk)
  - **EAS Dashboard & QR Page:** [https://expo.dev/accounts/sahil_sheikh78/projects/intrihub/builds/3a8813ad-4255-4633-a0c5-9a5df0cf5cfd](https://expo.dev/accounts/sahil_sheikh78/projects/intrihub/builds/3a8813ad-4255-4633-a0c5-9a5df0cf5cfd)
- **Business App Preview APK (v1.1.0 / 45):**
  - **Build ID:** `aae14b7a-8cc1-41dd-8017-2ded7bbd4444`
  - **Status:** **FINISHED**
  - **Direct APK Download URL:** [Download Business APK (v1.1.0)](https://expo.dev/artifacts/eas/A-DFc3AAcuU8YCALnB9C7M1ujf7jJOX0nuf2B-OpDdk.apk)
  - **EAS Dashboard & QR Page:** [https://expo.dev/accounts/sahil_sheikh78/projects/intrihub-business/builds/aae14b7a-8cc1-41dd-8017-2ded7bbd4444](https://expo.dev/accounts/sahil_sheikh78/projects/intrihub-business/builds/aae14b7a-8cc1-41dd-8017-2ded7bbd4444)

#### 2. Production AAB Builds (Store Release Candidate — NOT SUBMITTED)
- **Customer App Production AAB (v1.3.0 / 41):**
  - **Build ID:** `21e789e2-6c5d-4a84-9b64-776d4780872b`
  - **Status:** **FINISHED**
  - **Direct AAB Download URL:** [Download Customer AAB (v1.3.0)](https://expo.dev/artifacts/eas/qkIJMFySaUvcojRDKzt2UcoZ_uQOTww6LPugH5yXrbk.aab)
  - **EAS Dashboard:** [https://expo.dev/accounts/sahil_sheikh78/projects/intrihub/builds/21e789e2-6c5d-4a84-9b64-776d4780872b](https://expo.dev/accounts/sahil_sheikh78/projects/intrihub/builds/21e789e2-6c5d-4a84-9b64-776d4780872b)
- **Business App Production AAB (v1.1.0 / 45):**
  - **Build ID:** `f0a73c40-1c74-4a36-92b7-654e27d900bc`
  - **Status:** **FINISHED**
  - **Direct AAB Download URL:** [Download Business AAB (v1.1.0)](https://expo.dev/artifacts/eas/fVv7qW8FMf1p_3Syb0P-ZdyCUkcavMEfo_iQjmC4mWs.aab)
  - **EAS Dashboard:** [https://expo.dev/accounts/sahil_sheikh78/projects/intrihub-business/builds/f0a73c40-1c74-4a36-92b7-654e27d900bc](https://expo.dev/accounts/sahil_sheikh78/projects/intrihub-business/builds/f0a73c40-1c74-4a36-92b7-654e27d900bc)
  - *(Confirmed: neither AAB has been submitted to Google Play).*

---

## 5. Rollback Guides

### A. Database Rollback
If a schema rollback is required:
```bash
gunzip -c /var/backups/intrihub/intrihub_neon_backup_20261126_080139.sql.gz | psql "$CLEAN_DATABASE_URL"
```

### B. Web Application Rollback
If the Next.js production build requires an instant rollback:
```bash
cd /var/www/intrihub
cp -r .next.prev .next
pm2 reload intrihub
```

### C. Systemd Timers Rollback
To restore previous timer units:
```bash
cp -p /var/backups/intrihub/systemd_units_backup/intrihub* /etc/systemd/system/
systemctl daemon-reload
systemctl restart intrihub-*.timer
```
