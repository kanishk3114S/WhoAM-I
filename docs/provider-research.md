# Cricket Data Provider Research Record

> **Assessment date:** 2026-11-30  
> **Runtime policy:** Published Daily Cricket puzzles are served exclusively from reviewed editorial content imported into MongoDB. No third-party cricket API or dataset is required at runtime.

---

## 1. CricketData.org (CricAPI)

### Status: Documentation Review Complete — Live Endpoint PoC Blocked (Missing Key)

- **Blocked reason:** `CRICKETDATA_API_KEY` is currently unset in `server/.env` and the process environment. No live endpoint requests were fabricated or executed.
- **Required user action to unblock:** Add a valid `CRICKETDATA_API_KEY` to your ignored local `server/.env` and run `npm run research:cricketdata`.
- **Adapter ready:** [cricketdata.provider.js](file:///c:/Users/ASUS/OneDrive/Desktop/Coding/web%20dev%20playground/PROJECTS/WhoAMi/server/src/services/providers/cricketdata.provider.js) and [research-cricketdata.mjs](file:///c:/Users/ASUS/OneDrive/Desktop/Coding/web%20dev%20playground/PROJECTS/WhoAMi/scripts/research-cricketdata.mjs) implement strict 5s timeouts, max-request bounds, zero automatic retries, schema validation, and secret redaction.

### Documentation Review Findings (Checked 2026-11-30)

- **Endpoints documented (without query secrets):**
  - `/v1/players` (player search/listing)
  - `/v1/players_info` (player details/metadata)
  - Series/match squad endpoints
- **Expected fields (per public docs; awaiting live PoC verification):** Player ID, name, country, role, batting/bowling style, and basic metadata. Public FAQ notes player photographs are not returned.
- **Quota & pricing:** Lifetime free tier documented at ~100 hits/day with full endpoint access; paid tiers raise daily hit caps.
- **Terms & limitations:** Valid API key required; unregistered requests may have data lag; sharing keys or creating multiple accounts for free credits is prohibited; betting odds are excluded.
- **Editorial suitability:** Suitable only as an optional research/metadata cross-check tool once a live PoC confirms historical coverage and response stability. Never a runtime dependency.

---

## 2. Sportmonks Cricket API

### Status: Live Endpoint PoC Completed (`2026-12-02`)

- **Endpoints tested (without query secrets):**
  - `GET /api/v2.0/players?filter[lastname]=Bumrah` → **HTTP 200** (`2` matching records)
  - `GET /api/v2.0/players/{id}?include=country,career` → **HTTP 200**
- **Observed fields:**
  - `/players`: `id`, `firstname`, `lastname`, `fullname`, `country_id`, `dateofbirth`, `gender`, `battingstyle`, `bowlingstyle`, `position`, `image_path`, `resource`, `updated_at`
  - `/players/{id}?include=country,career`: adds `country` and `career` objects.
- **Operational & coverage findings:**
  - Sportmonks Cricket API v2.0 authenticates via `?api_token=` query parameter (using `Authorization: Bearer` returned HTTP `400`).
  - Unfiltered `GET /players` is large and timed out under a 5s client timeout; filtering via `filter[lastname]` resolved rapidly.
  - Note: `image_path` is returned by the API, but Daily Cricket V1 intentionally omits player images to avoid image licensing risks.
- **Adapter:** [sportmonks.provider.js](file:///c:/Users/ASUS/OneDrive/Desktop/Coding/web%20dev%20playground/PROJECTS/WhoAMi/server/src/services/providers/sportmonks.provider.js) and [research-sportmonks.mjs](file:///c:/Users/ASUS/OneDrive/Desktop/Coding/web%20dev%20playground/PROJECTS/WhoAMi/scripts/research-sportmonks.mjs) (`npm run research:sportmonks`).
- **Recommendation:** Suitable as an optional editorial metadata/career-stats cross-check tool if needed; **not** a runtime dependency for published puzzles.

---

## 3. Cricsheet

### Status: Documentation & Licensing Review Only (No Broad Download)

- **Official formats:** JSON (primary), YAML (legacy), CSV, and XML ball-by-ball match files plus person/venue registers (`cricsheet.org`).
- **Licensing & attribution:**
  - JSON/YAML/Register data: **Open Data Commons Attribution License (`ODC-By`)** — requires attribution and preserving license notice (`LICENSE.txt`).
  - XML match data: **Creative Commons Attribution 4.0 (`CC BY 4.0`)** — requires attribution.
- **Coverage limitations:**
  - Focuses on ball-by-ball match events for international and major T20 leagues, not full player biographies.
  - Men's international historical coverage is broader than women's coverage due to historical sourcing availability.
  - Certain matches (e.g. involving Afghanistan / APL) are withheld due to regional restrictions.
- **Recommendation:** Useful optional offline dataset for verifying specific ball-by-ball match facts in future phases, provided attribution requirements are followed. Never a runtime dependency.
