# Daily Cricket — Content Review Checklist

Every player, source, and daily puzzle must pass this checklist before `contentStatus: "approved"` and `status: "published"` are assigned.

## 1. Source Verification
- [ ] Every clue references at least one `sourceId` in `content/sources/sources.json`.
- [ ] All source URLs use `https://` and were directly checked during curation.
- [ ] Primary/authoritative sources (ICC, national cricket boards, tournament organizers, official scorecards) are preferred; reference encyclopedias are used only as supplementary/corroborating sources.
- [ ] Exact numerical milestones, "first" claims, rankings, or tournament titles are backed by a primary authoritative record or corroborated across sources.
- [ ] Zero scraped HTML from prohibited sites (ESPNcricinfo, Cricbuzz, search engine result pages).

## 2. Clue Quality & Spoiler Prevention
- [ ] Exactly 3 clues ordered `1 (hard)` → `2 (medium)` → `3 (easy)`.
- [ ] At least 2 distinct fact categories are used across the 3 clues.
- [ ] Original, concise wording (no copied passages).
- [ ] Neither `canonicalName` nor any `acceptedAliases` appears in any clue text (normalized comparison).
- [ ] Clue 1 and Clue 2 do not make the answer trivially obvious.
- [ ] No unqualified subjective claims ("greatest", "legendary") or ambiguous claims that match multiple players equally.
- [ ] No player images are stored.

## 3. Identity & Schedule Integrity
- [ ] `playerId`, `puzzleId`, and `sourceId` follow the canonical slug conventions.
- [ ] `acceptedAliases` are unambiguous and do not collide with any other player's canonical name or aliases.
- [ ] Challenge dates form a contiguous `Asia/Kolkata` sequence (`2026-12-01` through `2026-12-30`) with no duplicate dates or duplicate players.
- [ ] `npm run content:validate` and `npm run schedule:validate` pass with zero errors before running `npm run content:import`.
