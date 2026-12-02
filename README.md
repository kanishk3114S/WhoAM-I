<div align="center">

# Daily Cricket

**One cricketer. Three clues. Three guesses. A compact daily ritual inside Chrome's Side Panel.**

![Status](https://img.shields.io/badge/Phase-5%20Connected%20Side%20Panel-10b981?style=flat-square)
![Platform](https://img.shields.io/badge/Chrome-Manifest%20V3%20Side%20Panel-18181b?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%208%20%2B%20Tailwind%204-0f172a?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-Express%205%20%2B%20Mongoose%209-0f172a?style=flat-square)

</div>

> **Current Status — Phase 5 (Connected React Side Panel UI):**  
> - **Completed:** The Chrome Side Panel `Today` experience is connected end-to-end to `/api/v1/games/daily/start` and `/api/v1/games/daily/guess` with `chrome.storage.local` persistence (`schemaVersion: 1`), `requestId` idempotent retry recovery, subtle `prefers-reduced-motion`-safe animations, and strict answer isolation.  
> - **Local Development Target:** Currently configured for `http://localhost:5000/api/v1`. Production deployment requires updating `VITE_API_BASE_URL`, `manifest.json` `host_permissions`, and `content_security_policy.extension_pages` `connect-src` to an explicit `https://` API origin.  
> - **Runtime Independence:** Live gameplay uses MongoDB editorial content only. Third-party provider adapters (`CricketData`, `Sportmonks`, `Cricsheet`) are never called during gameplay.

---

## Quick Navigation

- [Phased Roadmap](#1-phased-roadmap)
- [Client & Extension Security Configuration](#2-client--extension-security-configuration)
- [CORS Setup for Unpacked Extension Testing](#3-cors-setup-for-unpacked-extension-testing)
- [Verification Commands](#4-verification-commands)
- [Manual Chrome Extension Verification Checklist](#5-manual-chrome-extension-verification-checklist)

---

## 1. Phased Roadmap

| Phase | Scope | Status |
|---|---|---|
| **Phase 0** | Repo foundation, MV3 Side Panel, Express `/health`, isolated MongoDB config | Complete |
| **Phase 1** | Extension shell, design tokens, accessibility, narrow-first Side Panel layout | Complete |
| **Phase 2** | Mongoose models (`Player`, `DailyPuzzle`, `GameSession`), readiness, request IDs, rate limit | Complete |
| **Phase 3** | 30 approved players, 60 verified HTTPS sources, 30 published puzzles (`2026-12-01`–`2026-12-30`), Sportmonks PoC | Complete (CricketData PoC pending optional key) |
| **Phase 4** | Daily puzzle engine (`/api/v1/games/daily/start`, `/api/v1/games/daily/guess`), `Asia/Kolkata` date authority, idempotency | Complete |
| **Phase 5** | Connected `Today` UI, `chrome.storage.local` cache, idempotent retry UX, narrow host/CSP rules | **Current** (Manual Chrome host check pending) |
| **Phase 6–7** | Archive & practice APIs/UI, `chrome.storage.local` daily statistics & streaks | Upcoming |

---

## 2. Client & Extension Security Configuration

### Client Environment (`client/.env.example`)

```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

- Copy `client/.env.example` to `client/.env` if you need to override the local API URL.
- `client/src/config/env.js` permits `http:` **only** for loopback hosts (`localhost`, `127.0.0.1`, `[::1]`) and enforces `https:` for all non-local hosts.
- Never place database URIs, provider keys, or secrets in `VITE_*` variables.

### Manifest Permissions & CSP (`client/public/manifest.json`)

- **Permissions:** Strictly `["sidePanel", "storage"]`.
- **Host Permissions (local dev):** Strictly `["http://localhost:5000/*"]` (no wildcards or `<all_urls>`).
- **Extension Pages CSP:** `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; connect-src 'self' http://localhost:5000;`

### Production Configuration Requirements

Before shipping a production build:
1. Set `VITE_API_BASE_URL=https://<your-api-domain>/api/v1` during `vite build`.
2. Replace `http://localhost:5000/*` in `manifest.json` `host_permissions` with `https://<your-api-domain>/*`.
3. Replace `http://localhost:5000` in `manifest.json` `content_security_policy.extension_pages` `connect-src` with `https://<your-api-domain>`.
4. Configure `CLIENT_EXTENSION_ORIGIN=chrome-extension://<published-extension-id>` on the backend.

---

## 3. CORS Setup for Unpacked Extension Testing

1. Build the extension bundle:
   ```bash
   npm run build:client
   ```
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `client/dist`.
3. Copy the generated Extension ID shown on the **Daily Cricket** card.
4. Set `CLIENT_EXTENSION_ORIGIN` in your local ignored `server/.env` (no wildcards):
   ```env
   CLIENT_EXTENSION_ORIGIN=chrome-extension://<YOUR_UNPACKED_EXTENSION_ID>
   ```
5. Start the Express backend:
   ```bash
   npm run dev:server
   ```

---

## 4. Verification Commands

```bash
npm run verify:phase0
npm run verify:phase1
npm run verify:phase2
npm run content:validate
npm run schedule:validate
npm run verify:phase3
npm run verify:phase4
npm run verify:phase5
npm run build:client
```

---

## 5. Manual Chrome Extension Verification Checklist

Desktop Chrome extension-host behavior cannot be executed from CLI tools. Complete these manual checks in Google Chrome:

- [ ] Load unpacked `client/dist` in `chrome://extensions` and configure `CLIENT_EXTENSION_ORIGIN=chrome-extension://<ID>` in `server/.env`.
- [ ] Verify zero extension errors on `chrome://extensions` and zero CSP or CORS errors in the Side Panel DevTools console.
- [ ] Click the **Daily Cricket** toolbar icon and confirm the native Side Panel loads today's challenge from `http://localhost:5000/api/v1/games/daily/start`.
- [ ] Submit a wrong guess, close and reopen the Side Panel (or restart Chrome), and verify `chrome.storage.local` restores progress and reconciles with the server.
- [ ] Inspect the **Network** tab while the session is `playing` and confirm no canonical player name, aliases, sources, or hidden clues appear in responses.
- [ ] Stop the backend temporarily, submit a guess to confirm input + `requestId` preservation, then restart the backend and click **Retry guess** to confirm idempotent completion without losing an extra attempt.
