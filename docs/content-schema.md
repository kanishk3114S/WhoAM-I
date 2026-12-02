# Daily Cricket — Curated Content Schema

Canonical editorial content lives in JSON files under `content/`. MongoDB holds the imported runtime copy.

## 1. Players (`content/players/players.json`)

Top-level JSON array of player objects.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `playerId` | `string` | Yes | Unique slug matching `^player_[a-z0-9_]{2,60}$` |
| `canonicalName` | `string` | Yes | Unique across dataset, `2..100` chars |
| `normalizedName` | `string` | Yes | Lowercase normalized `canonicalName`, `2..100` chars |
| `acceptedAliases` | `string[]` | Yes | `0..20` unique strings (`2..100` chars), distinct from `normalizedName` and non-colliding across all players |
| `country` | `string` | Yes | `2..80` chars |
| `role` | `string` | Yes | One of `batter`, `bowler`, `all-rounder`, `wicketkeeper` |
| `battingStyle` | `string \| null` | No | Max `60` chars |
| `bowlingStyle` | `string \| null` | No | Max `60` chars |
| `formats` | `string[]` | Yes | Unique subset of `Test`, `ODI`, `T20I`, `IPL`, `First-Class`, `List A`, `T20` |
| `debutYear` | `number \| null` | No | Verified integer `1877..2100` |
| `retired` | `boolean` | Yes | Retirement status as of content review date |
| `profileSummary` | `string` | Yes | Concise neutral summary, max `280` chars |
| `sourceRefs` | `string[]` | Yes | Non-empty array of `sourceId` values belonging to this player |
| `contentStatus` | `string` | Yes | Must be `"approved"` for published puzzles |

## 2. Sources (`content/sources/sources.json`)

Top-level JSON array of source evidence objects.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `sourceId` | `string` | Yes | Unique slug matching `^source_[a-z0-9_]{2,60}$` |
| `playerId` | `string` | Yes | Must match an existing `playerId` in `players.json` |
| `url` | `string` | Yes | Valid `https://` URL |
| `title` | `string` | Yes | `2..200` chars |
| `publisher` | `string` | Yes | `2..120` chars |
| `sourceType` | `string` | Yes | e.g. `official_board`, `icc_official`, `tournament_official`, `official_scorecard`, `reference_encyclopedia` |
| `relevantClaim` | `string` | Yes | Concise verified claim (`10..280` chars) |
| `accessedAt` | `string` | Yes | ISO date (`YYYY-MM-DD` or ISO timestamp) |
| `publishedAt` | `string \| null` | No | Optional ISO date or `null` |
| `licenseNotes` | `string` | No | Attribution/reuse notes |
| `reviewStatus` | `string` | Yes | Must be `"verified"` |

## 3. Puzzles (`content/puzzles/puzzles.json`)

Top-level JSON array of daily puzzle objects.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `puzzleId` | `string` | Yes | Must equal `puzzle_${challengeDate.replaceAll('-', '_')}` |
| `challengeDate` | `string` | Yes | Unique valid calendar `YYYY-MM-DD` (`2026-12-01`..`2026-12-30` for initial launch set) |
| `timezone` | `string` | Yes | `"Asia/Kolkata"` |
| `playerId` | `string` | Yes | References an `"approved"` player; no repeated player in schedule |
| `clues` | `Clue[3]` | Yes | Exactly 3 clues with orders `1`, `2`, `3` and difficulties `hard`, `medium`, `easy` |
| `status` | `string` | Yes | `"published"` |
| `review` | `object` | Yes | `{ approvedBy, approvedAt, notes }` |
| `publishedAt` | `string` | Yes | Valid ISO timestamp |

Each clue object in `clues`:
- `order`: `1` (`hard`), `2` (`medium`), `3` (`easy`)
- `text`: `10..280` chars, original wording, must **not** contain the target player's `canonicalName` or any `acceptedAliases`
- `category`: one of `debut_timeline`, `teams_format`, `playing_style`, `tournament_performance`, `match_performance`, `career_milestone`, `team_or_role`, `notable_event` (at least 2 distinct categories per puzzle)
- `sourceRefs`: `1..10` `sourceId` references pointing to `sources.json` records for the same `playerId`
