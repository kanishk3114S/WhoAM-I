# DAILY CRICKET — Product Requirements Document

> **Product:** Daily Cricket  
> **Document:** Product Requirements Document (PRD)  
> **Version:** 1.0  
> **Status:** Product and technical baseline for implementation  
> **Last reviewed:** 29 November 2026  
> **Primary client:** Google Chrome Extension, Manifest V3  
> **Primary experience:** Chrome Side Panel  
> **Game format:** One mystery cricketer per day, three progressive clues  
> **Initial audience:** Cricket fans, initially optimized for India and an Asia/Kolkata daily challenge boundary

---

## 0. Executive summary

Daily Cricket is a small, polished cricket-trivia game that lives inside the Chrome browser as an extension. The user opens the Chrome Side Panel, reads a clue about one mystery cricketer, submits a guess, and unlocks progressively easier clues until they identify the player or use all three attempts.

There is **one shared daily challenge**, not a new random challenge every time the extension is opened. Every installation receives the same player for a given challenge date. The user's progress survives closing and reopening Chrome. Completed challenges remain available in an archive and can be replayed in practice mode without changing the daily streak.

The product is deliberately an extension, not a full website. React is used to build the Side Panel interface. A separate Node.js + Express API and MongoDB database provide a central source of truth for daily puzzles, player records, fact verification, answer checking, and archive data. The browser extension never connects directly to MongoDB and never contains database credentials or third-party cricket API secrets.

The game must not depend on generating a new player and three facts at request time. A daily clue is a factual promise. Players and clues must be reviewed and published before the challenge date. Cricket data APIs can assist with player records and statistical research, but they do not replace editorial verification.

### Product principle

**A tiny daily cricket ritual: one player, three clues, three guesses, one shared answer.**

### Important terminology

- **Player:** A cricketer represented in the canonical player dataset.
- **Puzzle:** The three clues and answer associated with a player.
- **Challenge date:** The canonical calendar date for the daily puzzle, using `Asia/Kolkata` in V1.
- **Daily mode:** The one official puzzle for the current challenge date.
- **Archive mode:** A previous daily puzzle played after its challenge date.
- **Practice replay:** Replaying an archived puzzle without affecting daily statistics or streaks.
- **Fact source:** A source URL and reference explaining why a clue is true.
- **Installation ID:** A random anonymous identifier stored in the extension, used to restore a local game session without requiring an account.

---

# 1. Product goals and non-goals

## 1.1 Primary goals

1. Deliver a quick, enjoyable cricket guessing game inside Chrome's native Side Panel.
2. Publish exactly one canonical daily challenge per challenge date.
3. Show three clues in a deliberate difficulty progression: hard, medium, then easier.
4. Allow up to three guesses for the daily player.
5. Preserve today's attempts, unlocked clue, result, and local statistics across browser restarts.
6. Make every previous daily challenge discoverable in an archive.
7. Allow old challenges to be replayed without affecting the official daily streak or stats.
8. Maintain a trusted, reviewed player/fact dataset and prevent unverified facts from being published.
9. Keep the first release simple to operate: no authentication, no user accounts, no subscriptions, no live-score dashboard, and no generative AI requirement at runtime.
10. Keep the extension secure and narrowly permissioned.

## 1.2 Secondary goals

- Build a foundation that can later support additional cricket categories, tournaments, women cricketers, domestic players, and international eras.
- Make it possible to add an editorial/admin workflow without rebuilding the game engine.
- Keep cricket-data-provider integration behind an adapter so the provider can be changed later.
- Make the application testable locally with seeded data and a predictable development puzzle.

## 1.3 Non-goals for V1

The following are deliberately excluded from the first release:

- A public full-screen website.
- A user login, social sign-in, profiles, leaderboards, friends, or cloud-synced personal stats.
- Multiple daily cricketers or multiple game modes.
- Live scores, live commentary, fantasy cricket, betting, or match notifications.
- Automatic scraping of ESPNcricinfo, Cricbuzz, Google search results, or other websites.
- Unreviewed AI-generated trivia published directly to users.
- User-created puzzles.
- Multiplayer competitions.
- A public admin dashboard. V1 content can be maintained through validated seed/import scripts.
- Mobile browser support as a release requirement.
- A guaranteed offline answer-checking mode. The extension may cache already received public puzzle information, but answer validation requires the backend.

---

# 2. Product decisions already made

| Decision | V1 choice | Reason |
|---|---|---|
| Product form | Chrome extension | User explicitly wants an extension, not a website |
| Main UI | Chrome Side Panel | Persistent, medium-width companion interface |
| Extension platform | Manifest V3 | Current Chrome extension platform |
| Frontend | React + Vite | Familiar, quick to iterate, suitable for a bundled extension page |
| Styling | Tailwind CSS | Fast UI development and consistent design tokens |
| Backend | Node.js + Express | Central API, content management, answer validation, and future admin support |
| Database | MongoDB Atlas + Mongoose | Natural fit for player documents, clue arrays, source references, and daily puzzle documents |
| Language | JavaScript (ES modules) for V1 | Reduce friction; add TypeScript later only if the codebase benefits from it |
| User accounts | None in V1 | Avoid authentication and user-data complexity |
| Local persistence | `chrome.storage.local` | Durable local game state and stats |
| Server persistence | MongoDB | Shared puzzle schedule, player dataset, sessions, and reviewed content |
| Cricket API | Not required to run the first game | Curated puzzle facts matter more than live scores |
| AI | Optional research/drafting assistant only | Human verification remains required |
| Daily boundary | `Asia/Kolkata` | One consistent daily challenge date for the initial audience |

These are deliberate choices, not statements that this is the only possible architecture. If the product later becomes a multi-user public game with accounts, leaderboards, or cross-device sync, the backend can evolve without replacing the extension UI.

---

# 3. Target users and core use cases

## 3.1 Primary user

A cricket fan who uses Chrome daily and wants a short, repeatable game that can be played during a browsing break. The user may know international cricket, IPL, major tournaments, famous records, and well-known players, but should not need to be a cricket statistician to enjoy the game.

## 3.2 Core user stories

### Daily challenge

- As a user, I want to open the extension and immediately see today's clue.
- As a user, I want to type a cricketer's name and submit a guess.
- As a user, I want a wrong guess to reveal the next clue, not reset my progress.
- As a user, I want to know how many guesses I have left.
- As a user, I want the game to reveal the answer after the third incorrect guess.
- As a user, I want to see how many attempts I used when I solve the puzzle.
- As a user, I want the same challenge to remain available throughout the day.

### Persistence

- As a user, I want today's attempts and unlocked clue to survive closing the Side Panel or Chrome.
- As a user, I want yesterday's result to remain in my archive.
- As a user, I want a new challenge to appear when the canonical challenge date changes.

### Archive

- As a user, I want to browse previous challenge dates.
- As a user, I want to see the answer to an archived puzzle.
- As a user, I want to replay an archived puzzle for fun.
- As a user, I want archive replays to be separate from my official daily streak and statistics.

### Reliability

- As a user, I want a clear message if the API is temporarily unavailable.
- As a user, I want to retry a failed guess request without accidentally consuming another attempt.
- As a user, I want clear feedback when I enter an empty or invalid guess.

---

# 4. Game rules and interaction design

## 4.1 Daily puzzle format

- Exactly one target cricketer is assigned to each challenge date.
- Each puzzle contains exactly three clues.
- Clue 1 is the most challenging and should avoid giving away the player immediately.
- Clue 2 provides a stronger career, team, format, or performance hint.
- Clue 3 is the most direct clue and should make the answer reasonably discoverable.
- The clues must all refer to the same player and must not contradict one another.
- The answer is one canonical player record with a list of accepted aliases.

## 4.2 Attempt progression

V1 uses three attempts, with one progressive clue per attempt:

| State | Visible clue | User action | Result |
|---|---|---|---|
| Initial | Clue 1 | Submit guess 1 | Correct = win; incorrect = unlock clue 2 |
| Second | Clues 1 and 2 | Submit guess 2 | Correct = win; incorrect = unlock clue 3 |
| Third | Clues 1, 2 and 3 | Submit guess 3 | Correct = win; incorrect = reveal answer and mark failed |
| Completed | All clues and answer | No further daily guesses | Result remains visible for the rest of the day and in archive |

A correct answer at any stage completes the challenge immediately. The user cannot submit more official guesses after winning or losing.

## 4.3 Guess validation

The backend validates the guess against the target player's canonical name and approved aliases.

Normalization rules:

1. Trim leading/trailing whitespace.
2. Convert repeated internal whitespace to one space.
3. Normalize Unicode and remove diacritics for comparison.
4. Convert to lowercase.
5. Normalize punctuation and common apostrophe variants.
6. Compare against the normalized canonical name and explicit aliases.

Examples of approved alias design:

- Canonical: `Mahendra Singh Dhoni`
- Accepted aliases may include: `MS Dhoni`, `M S Dhoni`, `Dhoni` only if content review explicitly approves the shorter form.
- Avoid ambiguous initials or surnames when they can match multiple players.

**V1 matching rule:** normalized exact match against a canonical name or approved alias. Do not use unconstrained fuzzy matching in the first release. False-positive fuzzy matches are worse than asking the user to enter a clearer name.

A later release may add typo tolerance only after tests show it does not accept the wrong player.

## 4.4 Input behavior

- Free-text input; do not use a full player autocomplete list in V1 because it could expose the answer.
- Enter key submits when the input is valid and the submit button is enabled.
- Submit button shows a loading state while the server checks the answer.
- Disable double submission while a request is in flight.
- Keep the user's entered text visible after an API/network error so the user can retry.
- Clear the input after a definitive incorrect response; retain the input after a network failure.
- Show inline validation for an empty input.
- A guess is consumed only after the server successfully processes it.

## 4.5 Completion states

### Won

Display:
- A concise success message.
- The canonical player name.
- A short player reveal card (country, role, and one optional verified context line).
- Attempts used: 1, 2, or 3.
- All three clues.
- A compact result summary.

### Lost

Display:
- The correct player name.
- All three clues.
- Attempts used: 3.
- A friendly retry-tomorrow message.

### Already completed

When the panel is reopened, restore the same completed state. Do not restart the challenge.

## 4.6 Daily streak calculation

- A win counts as a solved day.
- A loss counts as a played but unsolved day and breaks the current win streak.
- A day with no submitted guess does not count as a played day. Whether it breaks a streak is a product decision to finalize during statistics implementation; recommended V1 rule: a missed challenge breaks a consecutive-day streak.
- The first completed win starts a streak of 1.
- A win on the immediately following challenge date increments the streak.
- A loss, expired session, or missed challenge resets the current streak to 0.
- Streaks use canonical `Asia/Kolkata` challenge dates, not the browser's machine timezone.
- At the canonical date boundary, an unfinished daily session becomes `expired`; it cannot accept further official guesses. Its answer becomes available in the archive.
- An expired/missed challenge breaks a consecutive-day streak under the recommended V1 rule.
- Practice replays never affect the daily streak.

## 4.7 Duplicate guesses

- Do not allow the same normalized guess to be submitted more than once for one puzzle session.
- Duplicate submission returns a non-consuming `DUPLICATE_GUESS` response.
- The same name can be guessed again in a separate practice replay if desired.

## 4.8 Archive replay rules

- Past puzzles are available in the archive after their challenge date has ended.
- The archive reveals the player and all three clues.
- A user may replay an old puzzle in practice mode.
- Practice attempts are not added to daily attempts, daily wins, streaks, or official daily statistics.
- Archive replay should be clearly labelled `PRACTICE`.
- V1 can provide a simple `Play again` interaction for an archived puzzle; it does not need a separate unlimited practice history.

---

# 5. Daily schedule, dates, and player rotation

## 5.1 Canonical challenge timezone

V1 uses the IANA timezone `Asia/Kolkata` for challenge dates. The backend is the authority for the challenge date. The extension must not create a new puzzle merely because the user's computer timezone differs or the user travels.

Example:
- The challenge date is `2026-11-29` in `Asia/Kolkata`.
- Every user querying the daily endpoint during that canonical date receives the puzzle assigned to `2026-11-29`.
- At the next canonical date boundary, the endpoint returns the next scheduled challenge.

Do not compute challenge dates by assuming that the server runs in India. Use a timezone-aware date library or the built-in `Intl.DateTimeFormat` with `timeZone: 'Asia/Kolkata'`. All stored challenge dates are `YYYY-MM-DD` strings, not timezone-naive JavaScript `Date` values.

## 5.2 One player per date

The database must enforce one puzzle per challenge date with a unique index on `challengeDate`.

The player assignment is fixed before publication. The extension must never randomly select a player when it opens. Otherwise, different users could get different daily puzzles and reopening could change the answer.

## 5.3 Player rotation rules

The scheduler/content process should aim to:

- Avoid repeating the same player until the eligible pool is exhausted.
- Prefer no repeat within a rolling 365-day period where the content pool allows it.
- Avoid too many consecutive players from the same country.
- Vary player roles (batter, bowler, all-rounder, wicketkeeper) over time.
- Vary formats and eras.
- Balance globally famous players with recognizable but less obvious players.
- Avoid scheduling a player whose clues are not fully verified.

## 5.4 Manual schedule first, automatic schedule later

V1 should use a pre-published schedule created through a seed/import script. Prepare at least 30 daily puzzles before a public or friend-group test. A 60- to 90-day content runway is a better target before wider release.

A future scheduler may select from approved, unused players, but it must only assign puzzles that have passed all validation checks. Automatic assignment is not permission to auto-generate or auto-publish facts.

## 5.5 Missing daily puzzle behavior

If no puzzle is scheduled for today's challenge date:
- Do not silently select a random player from the extension.
- Do not show yesterday's puzzle as if it were today's.
- Show a clear maintenance message: `Today's challenge is being prepared. Please check again soon.`
- Log a backend health/operations error.
- Provide a controlled admin/seed workflow to publish a replacement puzzle.

This is an operational failure to prevent through content runway and schedule checks, not a reason to invent a puzzle at runtime.

---

# 6. Content strategy and cricket-data API decision

## 6.1 Core content principle

A data API can supply player identifiers, squads, scorecards, match statistics, career figures, and team information. It may not provide three entertaining, progressively difficult, editorially verified clues for every historic player.

Therefore:

- The product's canonical content is our own curated player and puzzle dataset.
- Third-party APIs are research/enrichment sources, not the runtime source of the daily answer.
- Every published clue must have a source reference and an internal review status.
- AI may draft a clue, but AI output must be verified before publication.
- A provider outage must not prevent already-published daily puzzles from working.

## 6.2 Candidate data sources

Provider details below were checked on 29 November 2026. Pricing, quotas, coverage, terms, and endpoints can change. Re-check official documentation and legal reuse terms before integrating or paying for a plan.

### Option A — CricketData.org / CricAPI

Official site: https://cricketdata.org/  
Pricing: https://cricketdata.org/pricing/  
Player listing: https://cricketdata.org/cricket-data-formats/players

What it appears useful for:
- Cricket data API access with a free tier.
- A player listing containing player names, roles, countries, and in some cases birth-place data.
- Researching and cross-checking player metadata.

Published pricing information currently lists a lifetime free tier with 100 hits per day, and paid tiers with higher daily hit volumes. Its pricing page says the free/paid difference is usage volume rather than data type. The public player listing includes links to player details and a Players API, but the documentation route inspected during PRD research returned a server error. Endpoint behavior and exact historical coverage therefore require a hands-on proof-of-concept before selection.

**PRD decision:** Candidate for a low-cost initial experiment, not a committed runtime dependency.

### Option B — Sportmonks Cricket API

Official product page: https://www.sportmonks.com/cricket-api/  
Documentation: https://docs.sportmonks.com/v2/cricket-api  
Pricing: https://www.sportmonks.com/cricket-api/plans-pricing/

What it appears useful for:
- Structured REST/JSON cricket data.
- Fixtures, scorecards, batting and bowling information, lineups, ball-by-ball information, player profiles, career/season statistics, and venue data.
- A more structured option if the project later needs deeper player/match-stat research or broad competition coverage.

The current public pricing page lists a Major tier at €29/month for 20+ leagues, including several major franchise competitions, and a World tier at €75/month for 60+ leagues, including additional international coverage. The page advertises 2,000 API calls per hour per endpoint and historical results back to the 2005/2006 season. Exact coverage must be checked against the required competitions before paying.

**PRD decision:** Stronger paid candidate if deeper structured stats and coverage are needed. Do not subscribe for V1 until a specific data gap justifies the cost and a trial proves the required player endpoints.

### Option C — Cricsheet

Official downloads: https://cricsheet.org/downloads/  
Format documentation: https://cricsheet.org/format/  
Licensing: https://cricsheet.org/licensing/

What it appears useful for:
- Open downloadable ball-by-ball match datasets.
- Historical match-performance facts that can be derived from match data.
- Offline research/analysis without making a live API request for every clue.

Cricsheet currently describes its main data as JSON and lists a large collection of match downloads. Its licensing page states that most data is under the Open Data Commons Attribution License, while XML match data is under CC BY 4.0. Attribution and the full applicable license terms must be followed. Cricsheet also documents coverage gaps and withheld matches; it is not a complete global player biography database.

**PRD decision:** Useful optional research/verification dataset for match-performance clues. It does not replace player identity and biography data.

### Option D — Wikipedia / Wikidata / official cricket boards

These can be used as supplementary research sources for birth details, career milestones, player identities, and biographical context. They should not be assumed to provide a single complete or error-free structured cricket API. Check each source's terms, licensing, and attribution requirements. Prefer primary scorecards, official board records, tournament records, or well-established cricket reference sources for specific statistics.

## 6.3 Provider selection recommendation

Do not choose a paid provider before we have a concrete endpoint test. The recommended order is:

1. Build the game and content model using manually curated seed data.
2. Run a small proof-of-concept against CricketData.org to test player lookup, player detail, historical records, coverage, rate limits, and response stability.
3. Compare the missing fields against Sportmonks trial responses.
4. Use Cricsheet where ball-by-ball historical match data can validate a performance clue and its license/attribution conditions are acceptable.
5. Choose one primary enrichment provider only if it demonstrably reduces research effort enough to justify cost and terms.

A provider adapter should isolate external API calls from the core game logic. The rest of the app should work with our own normalized `Player` and `FactSource` records.

## 6.4 No scraping policy

Do not scrape ESPNcricinfo, Cricbuzz, search engine result pages, player profile pages, or other third-party websites without reviewing their terms and obtaining the necessary permission. HTML scraping is brittle, can break without warning, and can create copyright/terms issues. Use documented APIs, licensed/open datasets, or manual editorial research instead.

## 6.5 Fact categories

Use a mix of categories so the game does not become three clues that all say the same thing:

- International debut / career timeline.
- Country and domestic/franchise teams.
- Batting or bowling style.
- Tournament participation.
- Major match performance.
- Verified career milestone or record.
- Role, captaincy, wicketkeeping, or all-round contribution.
- Memorable but objectively verifiable event.

## 6.6 Clue quality rules

Each clue must:
- Be true for the target player.
- Be written in original wording; avoid copying long passages from sources.
- Be specific enough to be meaningful.
- Avoid accidentally identifying a different player.
- Avoid unqualified claims such as `the greatest` or `the first ever` unless precisely sourced and carefully scoped.
- Include a source URL or source record.
- Be understandable without requiring external cricket jargon knowledge.
- Be ordered from more difficult to easier.

A puzzle is not publishable if any clue is unsupported, ambiguous, contradictory, time-sensitive without a dated source, or too revealing for its intended position.

## 6.7 Fact verification workflow

Minimum process:

1. Research a candidate player.
2. Identify at least three fact candidates.
3. Record source URL, page title, relevant detail, and date accessed.
4. Verify numerical records and disputed claims against a primary/authoritative source or two independent reliable sources.
5. Rewrite the fact in original, concise wording.
6. Confirm clue difficulty order and answer uniqueness.
7. Run automated schema and schedule validation.
8. Mark the puzzle `approved` before publishing.

For high-impact records or claims involving rankings, world records, debut dates, tournament titles, or exact statistics, use two independent sources unless one authoritative primary source is available.

---

# 7. User experience and interface requirements

## 7.1 Main layout

The extension opens as a Chrome Side Panel. The browser owns the panel width and placement; the application must adapt to the available width rather than assuming a fixed 30% screen width.

Recommended visual direction:
- Premium, compact cricket companion.
- Dark-first theme with a restrained green accent inspired by the cricket field.
- High contrast and readable typography.
- Minimal decorative clutter.
- No full-screen website shell.
- No large hero image that pushes the clue below the fold.
- Small, subtle cricket visual details: seam pattern, pitch line, scorecard-like dividers, or understated stadium lighting.

## 7.2 Global shell

The Side Panel should contain:
- App mark/name: `Daily Cricket`.
- Challenge date and daily challenge number.
- Main navigation: `Today`, `Archive`, `Stats`.
- A small settings/about entry if required.
- A visible API/offline state only when relevant.

Navigation should be compact. Avoid a large tab bar that consumes too much vertical space.

## 7.3 Today screen

Required elements:
- Challenge date.
- `Who am I?` or equivalent short title.
- Three-clue progress indicator.
- Visible clues with clear unlocked/locked states.
- Guess input.
- Submit button.
- Attempts remaining.
- Inline response state.
- Completed result/reveal state.

Locked clue copy should not reveal the fact itself. Example: `Unlock the next clue after an incorrect guess.`

## 7.4 Archive screen

Required elements:
- Previous challenge dates, newest first.
- Solved/lost/unplayed marker where known locally.
- Revealed player name for past puzzles.
- Optional country or role metadata.
- Open puzzle details.
- Replay button for practice mode.

The archive list should paginate or incrementally load if it grows. Do not download the full history on every extension open.

## 7.5 Statistics screen

V1 statistics:
- Total daily challenges played.
- Total daily challenges solved.
- Current streak.
- Best streak.
- Win percentage.
- Guess distribution: solved in 1, 2, or 3 attempts.

Statistics are based on local daily history. Practice replays are excluded.

## 7.6 Responsive behavior

- Design for a narrow side panel first.
- Avoid fixed widths that overflow when the user narrows the panel.
- Inputs and buttons should use the available width.
- Clue cards should wrap text naturally.
- Keep the primary guess action visible without excessive scrolling where practical.
- Archive and statistics may scroll vertically.
- Validate at narrow, medium, and wide Side Panel widths.

## 7.7 Accessibility

- Semantic headings and buttons.
- Keyboard navigation for all interactive controls.
- Visible focus state.
- Labels for input fields; do not rely on placeholder text alone.
- Sufficient text/background contrast.
- Loading and result states announced via an accessible live region.
- Do not communicate success/failure using color alone.
- Respect reduced-motion preferences.

---

# 8. Technical architecture

## 8.1 High-level system

```text
┌─────────────────────────────────────────────────────┐
│                  Google Chrome                      │
│                                                     │
│  Extension icon                                     │
│       │                                             │
│       ▼                                             │
│  Chrome Side Panel (Manifest V3)                    │
│       │                                             │
│       ▼                                             │
│  React + Vite + Tailwind UI                         │
│       │                  │                          │
│       │                  └── chrome.storage.local   │
│       │                      - installation ID      │
│       │                      - daily session cache  │
│       │                      - archive/stat cache   │
└───────┼─────────────────────────────────────────────┘
        │ HTTPS requests
        ▼
┌─────────────────────────────────────────────────────┐
│                 Express API Server                  │
│                                                     │
│  Routes → Controllers → Services → Mongoose         │
│                         │                           │
│                         └── Guess validation        │
│                         └── Daily puzzle service    │
│                         └── Archive service         │
│                         └── Content validation      │
└────────────────────────┬────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────┐
│                    MongoDB Atlas                    │
│  Players | DailyPuzzles | GameSessions              │
└─────────────────────────────────────────────────────┘

External research sources (optional, server/admin only):
CricketData.org | Sportmonks | Cricsheet | official records
```

## 8.2 Why Express and MongoDB are included

The extension is the client, not the database. MongoDB stores the canonical player and daily puzzle content. Express provides a controlled API so that:
- Every installation receives the same challenge for a date.
- The answer is not sent to the browser before the game is complete.
- The server can validate guesses and enforce the three-attempt rule.
- New puzzles can be added centrally without shipping a new extension build.
- Archive data can grow independently of the extension package.
- A future admin/content workflow can reuse the same data layer.

Do not put a MongoDB URI, cricket API token, or other server secret in the extension build. The extension calls the Express API; only Express talks to MongoDB and external providers.

## 8.3 Monorepo recommendation

Use one Git repository with separate client and server applications. Keep shared API contracts and content files organized, but do not create complicated workspace tooling until needed.

Recommended structure:

```text
daily-cricket/
│
├── README.md
├── prd.md
├── .gitignore
├── package.json                 # root scripts / optional workspaces
│
├── client/                      # Chrome Extension frontend
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html                # Vite entry; emitted as extension page
│   ├── public/
│   │   ├── manifest.json         # Manifest V3
│   │   ├── service-worker.js     # Extension service worker
│   │   └── icons/
│   │       ├── icon16.png
│   │       ├── icon32.png
│   │       ├── icon48.png
│   │       └── icon128.png
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── app/
│       │   ├── router.jsx
│       │   └── providers.jsx
│       ├── components/
│       │   ├── layout/
│       │   ├── ui/
│       │   └── feedback/
│       ├── features/
│       │   ├── daily-game/
│       │   │   ├── components/
│       │   │   ├── hooks/
│       │   │   ├── services/
│       │   │   └── utils/
│       │   ├── archive/
│       │   └── statistics/
│       ├── services/
│       │   ├── api-client.js
│       │   ├── extension-storage.js
│       │   └── cache-service.js
│       ├── hooks/
│       ├── utils/
│       │   ├── date.js
│       │   ├── normalize-guess.js
│       │   └── formatters.js
│       └── styles/
│           ├── index.css
│           └── tokens.css
│
├── server/                      # Express backend
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── server.js
│       ├── app.js
│       ├── config/
│       │   ├── db.js
│       │   ├── env.js
│       │   └── cors.js
│       ├── models/
│       │   ├── Player.js
│       │   ├── DailyPuzzle.js
│       │   └── GameSession.js
│       ├── routes/
│       │   ├── health.routes.js
│       │   ├── puzzle.routes.js
│       │   ├── game.routes.js
│       │   └── archive.routes.js
│       ├── controllers/
│       ├── services/
│       │   ├── puzzle.service.js
│       │   ├── guess.service.js
│       │   ├── archive.service.js
│       │   ├── date.service.js
│       │   └── player.service.js
│       ├── middleware/
│       │   ├── error-handler.js
│       │   ├── rate-limit.js
│       │   └── request-id.js
│       ├── validators/
│       │   ├── guess.validator.js
│       │   └── puzzle.validator.js
│       ├── providers/
│       │   ├── cricket-provider.interface.js
│       │   ├── cricketdata.provider.js   # optional, later
│       │   └── sportmonks.provider.js    # optional, later
│       └── utils/
│
├── content/                     # Reviewed source content
│   ├── players/
│   ├── puzzles/
│   ├── sources/
│   └── README.md
│
├── scripts/
│   ├── seed-players.js
│   ├── seed-puzzles.js
│   ├── validate-content.js
│   └── validate-schedule.js
│
├── shared/                      # Optional shared constants/contracts
│   ├── api-contracts/
│   └── constants/
│
└── docs/
    ├── architecture.md
    ├── api-contract.md
    ├── content-guidelines.md
    └── release-checklist.md
```

The exact folder layout may be adjusted during Phase 0, but the separation between `client`, `server`, `content`, and `scripts` must remain clear.

## 8.4 Chrome extension behavior

The extension uses Chrome Manifest V3 and the native Side Panel API.

Required behavior:
- Clicking the extension action icon opens the Side Panel.
- The manifest points `side_panel.default_path` to the built extension entry page.
- A minimal service worker configures `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` where supported.
- The side panel is available on normal browser pages, not restricted to one site.
- The extension does not inject UI into websites.

Likely minimum permissions:
- `sidePanel`
- `storage`

Host permissions:
- The production API origin only.
- Local development API origin only in development builds if required.

Do not request broad permissions such as `tabs`, `history`, `activeTab`, `scripting`, or `<all_urls>` unless a future feature provides a documented need. V1 does not need content scripts.

Chrome's Side Panel API is documented for Manifest V3 and Chrome 114+. Official reference: https://developer.chrome.com/docs/extensions/reference/api/sidePanel

## 8.5 Manifest outline

The real manifest will be created during Phase 0. Its shape should be similar to:

```json
{
  "manifest_version": 3,
  "name": "Daily Cricket",
  "version": "0.1.0",
  "description": "One cricketer. Three clues. A new daily cricket challenge.",
  "permissions": ["sidePanel", "storage"],
  "host_permissions": ["https://YOUR_API_HOST/*"],
  "action": {
    "default_title": "Open Daily Cricket"
  },
  "background": {
    "service_worker": "service-worker.js",
    "type": "module"
  },
  "side_panel": {
    "default_path": "index.html"
  },
  "icons": {
    "16": "icons/icon16.png",
    "32": "icons/icon32.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  }
}
```

The production API host permission must be replaced with the real API origin. Avoid wildcard permissions. If the Vite build requires a generated service worker path, ensure the final `dist` folder contains the service worker and the manifest references the correct file.

## 8.6 Frontend responsibilities

The React extension is responsible for:
- Rendering the Side Panel experience.
- Navigating Today, Archive, and Stats.
- Calling the Express API.
- Storing the anonymous installation ID.
- Caching the current puzzle's public state and local daily history.
- Showing loading, empty, error, offline, won, and lost states.
- Rendering local statistics from recorded daily results.

The frontend is not responsible for:
- Connecting directly to MongoDB.
- Storing API provider secrets.
- Selecting the official player for the day.
- Being the authoritative judge of a guess.
- Deciding the official challenge date without server confirmation.

## 8.7 Backend responsibilities

The Express backend is responsible for:
- Connecting to MongoDB.
- Serving the canonical daily puzzle.
- Enforcing challenge-date and puzzle-publication rules.
- Starting and restoring anonymous game sessions.
- Normalizing and validating guesses.
- Enforcing a maximum of three official attempts.
- Preventing duplicate requests from consuming extra attempts.
- Providing archive summaries and puzzle details.
- Returning consistent error codes.
- Applying request validation, rate limiting, security headers, and CORS policy.
- Exposing health checks and useful operational logs.

## 8.8 Database responsibilities

MongoDB stores:
- Canonical player records.
- Daily puzzles and their three reviewed clues.
- Fact sources and verification metadata.
- Anonymous game session state needed to enforce attempts.

Personal long-term statistics are stored locally in the extension for V1. No account is required to use the game.

---

# 9. Data model

## 9.1 Player collection

Suggested document:

```json
{
  "playerId": "player_0001",
  "canonicalName": "Example Cricketer",
  "normalizedName": "example cricketer",
  "acceptedAliases": ["Example C", "E Cricketer"],
  "country": "Example Country",
  "role": "batter",
  "battingStyle": "Right-hand bat",
  "bowlingStyle": null,
  "formats": ["Test", "ODI", "T20I", "IPL"],
  "debutYear": 2008,
  "retired": false,
  "profileSummary": "Short reviewed neutral summary.",
  "sourceRefs": ["source_0001", "source_0002"],
  "contentStatus": "approved",
  "createdAt": "ISO_DATE",
  "updatedAt": "ISO_DATE"
}
```

Rules:
- `playerId` is a stable slug/string identifier.
- `canonicalName` is required.
- `acceptedAliases` must be reviewed for ambiguity.
- `contentStatus` should be `draft`, `review`, or `approved`.
- Avoid storing unnecessary personal data.
- Birth dates/places are optional and must have a credible source before use.
- Do not assume every player has the same level of available metadata.

## 9.2 DailyPuzzle collection

Suggested document:

```json
{
  "puzzleId": "puzzle_2026_11_29",
  "challengeDate": "2026-11-29",
  "timezone": "Asia/Kolkata",
  "playerId": "player_0001",
  "clues": [
    {
      "order": 1,
      "text": "A verified but relatively difficult clue.",
      "category": "career_milestone",
      "difficulty": "hard",
      "sourceRefs": ["source_0001"]
    },
    {
      "order": 2,
      "text": "A verified medium-difficulty clue.",
      "category": "tournament_performance",
      "difficulty": "medium",
      "sourceRefs": ["source_0002"]
    },
    {
      "order": 3,
      "text": "A verified, more direct clue.",
      "category": "team_or_role",
      "difficulty": "easy",
      "sourceRefs": ["source_0003"]
    }
  ],
  "status": "published",
  "review": {
    "approvedBy": "content_editor",
    "approvedAt": "ISO_DATE",
    "notes": "All three facts checked."
  },
  "publishedAt": "ISO_DATE",
  "createdAt": "ISO_DATE",
  "updatedAt": "ISO_DATE"
}
```

Indexes:
- Unique index on `challengeDate`.
- Index on `playerId`.
- Index on `status` + `challengeDate`.

Validation:
- Exactly three clues.
- Clue order must be 1, 2, 3.
- Each clue must contain at least one source reference.
- Player must exist and be approved.
- Puzzle must be approved before it can be published.
- No duplicate player in the configured non-repeat window unless explicitly overridden and logged.

## 9.3 FactSource collection or embedded source references

A source record should capture:

```json
{
  "sourceId": "source_0001",
  "playerId": "player_0001",
  "url": "https://official-source.example/path",
  "title": "Source page or match scorecard title",
  "publisher": "Publisher or organization",
  "sourceType": "official_scorecard",
  "relevantClaim": "The exact fact supported by this reference.",
  "accessedAt": "ISO_DATE",
  "publishedAt": null,
  "licenseNotes": "Reuse/attribution notes where relevant.",
  "reviewStatus": "verified"
}
```

For V1, source documents may be stored as embedded objects in puzzle/player documents if this is simpler. The important requirement is that every fact remains traceable to its evidence.

## 9.4 GameSession collection

Suggested document:

```json
{
  "sessionId": "random-server-issued-id",
  "installationIdHash": "sha256-hash",
  "challengeDate": "2026-11-29",
  "mode": "daily",
  "attemptsUsed": 1,
  "normalizedGuesses": ["example name"],
  "status": "playing",
  "unlockedClues": 2,
  "processedRequests": [
    {
      "requestId": "unique-request-id",
      "responsePayload": { "correct": false, "status": "playing" },
      "createdAt": "ISO_DATE"
    }
  ],
  "result": null,
  "createdAt": "ISO_DATE",
  "updatedAt": "ISO_DATE",
  "completedAt": null
}
```

Suggested rules:
- Unique index for one daily session per installation/date/mode.
- The extension generates a cryptographically random installation ID once and stores it in `chrome.storage.local`.
- The server stores a hash of the installation ID, not the raw value.
- Store the most recent processed request IDs and their responses in the session (or an equivalent idempotency collection) so retried requests can return the original response. Retain only the small amount needed for the session; do not build an unbounded request log.
- Session data does not require a real identity.
- A practice session is distinct from the official daily session.
- Store no email, real name, browsing history, or page URL.

Limitations:
- Without user accounts, clearing extension storage or reinstalling can reset the anonymous installation identity and local statistics.
- This is acceptable for a casual V1 game. It is not an anti-cheat or identity system.
- Rate limiting reduces abuse but cannot prove one human equals one installation.

## 9.5 Local extension storage schema

Suggested `chrome.storage.local` keys:

```json
{
  "installationId": "random-uuid",
  "schemaVersion": 1,
  "lastKnownChallengeDate": "2026-11-29",
  "dailySessions": {
    "2026-11-29": {
      "sessionId": "server-session-id",
      "attemptsUsed": 1,
      "guesses": ["Example Name"],
      "unlockedClues": 2,
      "status": "playing",
      "result": null,
      "updatedAt": "ISO_DATE"
    }
  },
  "statistics": {
    "played": 10,
    "solved": 8,
    "currentStreak": 3,
    "bestStreak": 5,
    "guessDistribution": {
      "1": 2,
      "2": 4,
      "3": 2
    }
  },
  "archiveCache": {
    "lastFetchedAt": "ISO_DATE",
    "items": []
  }
}
```

Important:
- Local state is a cache and personal history, not the authority for whether a guess is correct.
- Server response wins if local state conflicts with the server's current session state.
- Add a `schemaVersion` and a migration path before changing the stored structure.
- Treat `dailySessions` as the source for local personal history; `statistics` should be derived from that history or treated only as a rebuildable cache.
- Do not store API secrets or the correct answer for the active puzzle in local storage.

---

# 10. API contract

Base URL example: `https://api.example.com/api/v1`  
All requests and responses use JSON.  
All dates use ISO `YYYY-MM-DD` challenge-date strings.  
The API returns structured error codes, not only human-readable messages.

## 10.1 Health check

`GET /health`

Purpose:
- Confirm the service is reachable.
- Confirm the database connection status at a basic operational level.

Example response:

```json
{
  "status": "ok",
  "service": "daily-cricket-api",
  "database": "connected"
}
```

Do not expose database connection strings, host details, stack traces, or secrets.

## 10.2 Get today's challenge / start or restore daily session

`POST /api/v1/games/daily/start`

Request:

```json
{
  "installationId": "client-generated-random-uuid"
}
```

The server:
1. Determines today's challenge date in `Asia/Kolkata`.
2. Finds the published puzzle for that date.
3. Finds or creates the installation's daily session.
4. Returns only the currently unlocked clue(s), never the answer while the game is active.

Example response:

```json
{
  "challengeDate": "2026-11-29",
  "timezone": "Asia/Kolkata",
  "puzzleId": "puzzle_2026_11_29",
  "sessionId": "server-session-id",
  "mode": "daily",
  "status": "playing",
  "attemptsUsed": 0,
  "attemptsRemaining": 3,
  "unlockedClues": 1,
  "clues": [
    {
      "order": 1,
      "text": "A verified first clue.",
      "difficulty": "hard"
    }
  ],
  "playerReveal": null
}
```

If the session is completed, response includes all clues, result, attempts used, and the canonical player reveal. The answer must not be included in an active-session response.

## 10.3 Submit a daily guess

`POST /api/v1/games/daily/guess`

Request:

```json
{
  "installationId": "client-generated-random-uuid",
  "sessionId": "server-session-id",
  "guess": "Example Cricketer",
  "requestId": "unique-client-generated-request-id"
}
```

Server behavior:
- Validate required fields and string length.
- Locate the session and its challenge.
- Reject a completed session.
- Reject an already-used normalized guess without consuming an attempt.
- Enforce the maximum of three attempts.
- Normalize and compare the guess against canonical name and accepted aliases.
- Increment attempts exactly once for a definitive valid guess.
- Return the next clue if the guess is incorrect and attempts remain.
- Return all clues and player reveal if correct or if the third attempt is incorrect.

Correct response example:

```json
{
  "correct": true,
  "status": "won",
  "attemptsUsed": 2,
  "attemptsRemaining": 1,
  "unlockedClues": 3,
  "clues": [
    { "order": 1, "text": "Clue one.", "difficulty": "hard" },
    { "order": 2, "text": "Clue two.", "difficulty": "medium" },
    { "order": 3, "text": "Clue three.", "difficulty": "easy" }
  ],
  "playerReveal": {
    "canonicalName": "Example Cricketer",
    "country": "Example Country",
    "role": "batter"
  }
}
```

Incorrect response example:

```json
{
  "correct": false,
  "status": "playing",
  "attemptsUsed": 1,
  "attemptsRemaining": 2,
  "unlockedClues": 2,
  "newlyUnlockedClue": {
    "order": 2,
    "text": "The second verified clue.",
    "difficulty": "medium"
  },
  "playerReveal": null
}
```

Final incorrect response includes `status: "lost"` and the player reveal.

## 10.4 Request idempotency

The client sends a unique `requestId` for each user-initiated guess request. The server stores the processed request ID and its response (or an equivalent idempotency record) for the session.

If the same request is retried because the client timed out or lost the response:
- Return the original result.
- Do not increment attempts twice.
- Do not unlock an additional clue twice.

A new deliberate guess must use a new request ID.

This is required because network retries and double-clicks must not consume two attempts.

## 10.5 Archive list

`GET /api/v1/archive?limit=20&cursor=...`

Returns previous challenge dates only, newest first. The server must not include the current day's answer in an archive response.

Example:

```json
{
  "items": [
    {
      "challengeDate": "2026-11-28",
      "puzzleId": "puzzle_2026_11_28",
      "player": {
        "canonicalName": "Archived Player",
        "country": "Example Country",
        "role": "bowler"
      }
    }
  ],
  "nextCursor": null
}
```

Archive list visibility is permitted after the challenge date has ended. For local win/loss status, the client merges its local history with the public archive metadata.

## 10.6 Archive puzzle detail

`GET /api/v1/archive/:challengeDate`

Returns all three clues, player reveal, and source summary for an archived puzzle. Sources can be shown as attribution links; avoid returning internal reviewer notes.

## 10.7 Practice replay

`POST /api/v1/games/practice/start`

Request:

```json
{
  "installationId": "client-generated-random-uuid",
  "challengeDate": "2026-11-28"
}
```

Creates or restores a practice session for an archived puzzle. Practice attempts do not affect the official daily session or stats.

A corresponding practice guess endpoint can use the same guess validation engine with `mode: practice`.

## 10.8 Standard API error format

```json
{
  "error": {
    "code": "DUPLICATE_GUESS",
    "message": "You have already tried that name.",
    "requestId": "request-id"
  }
}
```

Suggested error codes:

| Code | Meaning | Consumes attempt? |
|---|---|---:|
| `VALIDATION_ERROR` | Missing or invalid request fields | No |
| `EMPTY_GUESS` | Guess is blank | No |
| `DUPLICATE_GUESS` | Same normalized guess already submitted | No |
| `SESSION_NOT_FOUND` | Session does not exist or is invalid | No |
| `SESSION_COMPLETED` | Daily session is already won/lost | No |
| `ATTEMPTS_EXHAUSTED` | No guesses remain | No |
| `PUZZLE_NOT_FOUND` | No challenge scheduled for requested date | No |
| `PUZZLE_NOT_PUBLISHED` | Puzzle exists but is not published | No |
| `RATE_LIMITED` | Too many requests | No |
| `IDEMPOTENCY_CONFLICT` | Request ID reused with different request body | No |
| `INTERNAL_ERROR` | Unexpected server error | No |

---

# 11. Security, privacy, and reliability requirements

## 11.1 Extension security

- Use Manifest V3.
- Keep permissions minimal.
- Do not inject content scripts in V1.
- Do not read browsing history, tab URLs, page text, cookies, or user browsing activity.
- Do not use `eval` or dynamically execute remote code.
- Bundle all executable extension code locally.
- Restrict host permissions to the API domain.
- Validate all API responses before using them where practical.
- Do not render untrusted API strings as raw HTML.

## 11.2 Backend security

- Keep MongoDB credentials and third-party API tokens only on the server.
- Use HTTPS in production.
- Use Helmet or equivalent security headers.
- Configure CORS for the actual extension origin and required development origin; do not use a permissive wildcard in production.
- Validate and limit request body size.
- Rate-limit guess submissions and session creation.
- Validate all path and query parameters.
- Avoid leaking stack traces or internal IDs in public error messages.
- Use MongoDB indexes for unique daily challenge/session constraints.
- Use a database user with only the permissions required by the application.
- Keep secrets in environment variables, never in Git.

## 11.3 Correct answer protection

For an active daily puzzle:
- Never send the canonical player name in the initial response.
- Never send accepted aliases to the extension.
- Never send hidden clue text before it is unlocked if the goal is to preserve progression.
- Never bundle the active puzzle's answer in the Vite build or static JSON package.
- Perform answer comparison on the server.

A casual user may still inspect browser network traffic and application behavior, so the API must be designed not to reveal the answer in the first place. No purely client-side hiding technique is reliable.

## 11.4 Privacy

V1 does not require accounts. Store only:
- A random installation identifier.
- Anonymous game-session data needed to enforce attempts and idempotency.
- Public puzzle/guess status data.
- User statistics locally in extension storage.

Do not collect:
- Name, email, phone number, exact location, browsing history, visited URLs, or page content.

A privacy policy will be required before Chrome Web Store publication. It must describe anonymous IDs, API requests, local storage, server-side session records, and any third-party data provider usage.

## 11.5 Reliability

- Published puzzles are stored in MongoDB, not fetched live from a third-party provider at game-open time.
- A provider outage must not break a published puzzle.
- API errors must be retryable and clearly presented.
- A failed network request must not consume a guess.
- A repeated request ID must not consume a second guess.
- A missing puzzle must produce a controlled message and monitoring event.
- The extension must restore the server's session state when reopened.
- If local cache and server session disagree, server state is authoritative for daily attempts and result.

## 11.6 Offline behavior

V1 does not promise offline answer validation.

When offline:
- If a public clue has been cached, the extension may continue showing it.
- The guess input should clearly indicate that a connection is required to submit.
- Preserve typed input during connection loss.
- Do not locally mark a guess correct or incorrect without the server.
- Reconnect and restore session state when the network returns.

An offline practice mode using previously downloaded, fully revealed archive puzzles may be considered later.

---

# 12. Content operations and admin workflow

## 12.1 V1 content workflow

There is no public admin UI in V1. Use structured JSON seed files and scripts.

Workflow:
1. Add or update a player JSON record.
2. Add a source record for each relevant fact.
3. Draft a puzzle with exactly three clues.
4. Run schema/content validation.
5. Review facts manually.
6. Mark the player and puzzle approved.
7. Run schedule validation for date uniqueness and player repetition.
8. Import/publish the puzzle into MongoDB.
9. Verify the public daily endpoint returns the expected clue and hides the answer.

## 12.2 Content validation script

The validation script should check:
- Required player fields are present.
- Every puzzle has a valid player ID.
- Exactly three clues exist.
- Clue order is correct and unique.
- Each clue has at least one source reference.
- All source URLs are syntactically valid HTTPS URLs unless an approved exception exists.
- The puzzle is not assigned to a duplicate challenge date.
- The same player is not repeated within the configured lookback window.
- Aliases do not collide with another player's canonical name or aliases unless explicitly reviewed.
- No active puzzle contains answer fields in the public response serializer.
- The challenge date is in `YYYY-MM-DD` form.

## 12.3 Initial content target

Before meaningful user testing:
- Minimum: 30 approved players and 30 scheduled puzzles.
- Preferred: 60-90 scheduled puzzles.
- Every player has three verified clues.
- Player pool includes a mix of countries, roles, eras, and formats.
- The first 10 puzzles should be tested by people with different levels of cricket knowledge.

A small but accurate pool is better than a large unreliable pool.

## 12.4 Future admin dashboard (later phase)

Potential later capabilities:
- Admin login.
- Player CRUD.
- Fact/source editor.
- Puzzle clue editor and difficulty ordering.
- Duplicate player/alias detection.
- Content review and approval status.
- Calendar scheduling.
- Schedule preview.
- Rollback/unpublish controls.
- Provider sync tools.
- AI clue drafting with mandatory human approval.

This is not required to ship V1.

---

# 13. AI and automation strategy

## 13.1 AI is not required in the live game loop

Do not call an LLM every time a user opens the extension or submits a guess. The game is deterministic trivia, not a chat product. Live AI generation introduces latency, cost, hallucination risk, and inconsistent clues.

## 13.2 Appropriate future AI use

An internal content helper may:
- Summarize official scorecards or player source pages for an editor.
- Suggest candidate clue wording.
- Suggest clue difficulty order.
- Identify possible ambiguity or answer leakage.
- Generate candidate accepted aliases for human review.
- Produce a research checklist for a player.

## 13.3 Required safeguards

- Every generated fact must include a source reference.
- The model must not invent a source URL or claim that it verified a fact.
- Numeric records must be checked against a real source.
- AI-generated clues remain in `draft` state.
- Human review is mandatory before publication.
- The final stored clue text must be stable and not regenerated when the player opens the game.

---

# 14. Non-functional requirements

## 14.1 Performance targets

Targets for a typical broadband connection, not hard guarantees:
- Side Panel shell should become interactive quickly after opening.
- Initial JS bundle should remain modest; avoid large UI libraries for a simple game.
- Today's puzzle should be fetched with one session-start request.
- Guess submission should normally complete in under 1 second after the server receives the request.
- Archive should use pagination and avoid fetching all historical puzzles at once.
- Do not fetch player photos or large image assets in V1 unless there is a clear value.

## 14.2 Availability

- The extension should render its shell even if the API is down.
- Backend should expose a health endpoint.
- Use database connection retry behavior appropriate for the hosting provider.
- Log errors with a request ID and route context.
- Never log database secrets or sensitive environment variables.

## 14.3 Maintainability

- Separate routes, controllers, services, models, and validators.
- Keep provider-specific integration code out of core game services.
- Centralize guess normalization so API and tests use the same implementation.
- Centralize challenge-date logic.
- Use explicit API response DTOs so database documents are never returned directly.
- Use seed scripts that can be rerun safely without duplicating records.
- Keep code comments focused on decisions and non-obvious logic.

## 14.4 Browser support

V1 target:
- Google Chrome desktop supporting the Side Panel API and Manifest V3.
- Chrome 114+ is the documented Side Panel API baseline; test against the current stable Chrome version at release time.
- Other Chromium browsers are best-effort only until individually tested.
- Firefox and Safari are out of scope for V1 because their extension APIs and side-panel behavior differ.

---

# 15. Testing strategy

## 15.1 Unit tests

Frontend/game utilities:
- Guess normalization examples.
- Date display and challenge-date formatting.
- Statistics calculations.
- Local storage migrations.
- Result state rendering.

Backend:
- Correct alias match.
- Incorrect guess.
- Third wrong guess marks session lost.
- Correct guess on attempt 1, 2, and 3.
- Duplicate guess does not consume attempt.
- Repeated request ID returns the same response.
- Completed session rejects new guesses.
- Attempt count never exceeds three.
- Player alias collision validation.
- Puzzle must have three clues.
- Unapproved puzzle cannot be published.
- One puzzle per date.
- Challenge-date boundary around midnight in `Asia/Kolkata`.

## 15.2 Integration tests

- Start daily session creates or restores a session.
- Multiple installations on the same date receive the same player/puzzle.
- A user cannot retrieve the active answer through the normal daily endpoint.
- Guessing unlocks only the next clue.
- Server returns the player reveal only after win/loss.
- Archive detail returns the completed historical puzzle.
- Practice replay does not change daily session stats.
- MongoDB indexes prevent duplicate daily puzzle dates and duplicate daily sessions.

## 15.3 Extension manual tests

- Load the unpacked `client/dist` folder in Chrome.
- Click extension icon; Side Panel opens.
- Refresh/close/reopen panel; state is restored.
- Close and reopen Chrome; state is restored.
- Resize the Side Panel narrow and wide; no horizontal overflow.
- Navigate between tabs; panel behavior remains correct.
- Test offline, slow network, timeout, and server error states.
- Test keyboard-only play.
- Confirm no unnecessary permission warning appears.

## 15.4 Content tests

- A cricket-aware reviewer checks every clue and answer.
- A second person attempts to solve each clue progression.
- Clue 1 should be challenging but not impossible.
- Clue 3 should be a fair final clue.
- All three facts must be accurate and sourced.
- The answer must not be ambiguous among players with similar names.

---

# 16. Phased implementation roadmap

The project must be built in small, verified phases. Do not ask an AI coding tool to generate the entire application in one prompt. Each phase must finish with a working build, test evidence, and a short checkpoint note.

## Phase 0 — Product baseline and repository foundation

**Goal:** Create the project structure and establish the development workflow without implementing the full game.

Tasks:
1. Create the `daily-cricket` repository.
2. Add this PRD as root `prd.md`.
3. Create `client`, `server`, `content`, `scripts`, `shared`, and `docs` folders.
4. Initialize the React + Vite client.
5. Initialize the Express server.
6. Add root README and `.gitignore`.
7. Add `.env.example` for the server, with placeholder values only.
8. Add a basic `/health` endpoint.
9. Add MongoDB connection module, but ensure the app can report a useful configuration error when the URI is missing.
10. Add initial extension manifest and service worker skeleton.
11. Configure Vite output so Chrome can load the extension build.
12. Document how to run client/server locally and load the unpacked extension.

Acceptance criteria:
- `npm install` succeeds in each app.
- Client development server starts.
- Client production build succeeds.
- Built `dist` contains a valid Manifest V3 file and Side Panel entry page.
- Express server starts.
- `/health` returns a JSON response.
- MongoDB connection configuration is isolated and no secrets are committed.
- Chrome can load the unpacked extension build and open a placeholder Side Panel.
- No game functionality is required yet.

## Phase 1 — Extension shell and visual system

**Goal:** Build the compact Side Panel layout.

Tasks:
1. Create app shell and navigation for Today, Archive, Stats.
2. Establish color, spacing, typography, button, card, input, and badge tokens.
3. Create responsive loading, empty, error, and placeholder states.
4. Build the static daily challenge design using mock data.
5. Implement accessible input and button behavior without backend calls.
6. Verify narrow and wide panel layouts.

Acceptance criteria:
- UI is usable inside Chrome Side Panel.
- Navigation works.
- No layout overflow at tested widths.
- Visual hierarchy keeps the daily clue and guess action central.
- Keyboard focus and basic accessibility are present.

## Phase 2 — Backend foundation and database models

**Goal:** Connect Express to MongoDB and create the core schemas.

Tasks:
1. Add Mongoose models for Player, DailyPuzzle, GameSession.
2. Add indexes and schema validation.
3. Add seed script with a tiny fake/test dataset.
4. Add environment validation.
5. Add error middleware, request IDs, Helmet, CORS, and rate limiting.
6. Add health/readiness checks.

Acceptance criteria:
- API connects to development MongoDB.
- Seed script is repeatable.
- Unique date/session indexes behave correctly.
- API errors use a consistent JSON format.
- No production secrets are committed or exposed to the client.

## Phase 3 — Curated cricket content and research proof-of-concept

**Goal:** Create a small verified player/puzzle collection and test optional provider APIs.

Tasks:
1. Define JSON format for players, facts, sources, and puzzles.
2. Add 30 approved players and 30 scheduled puzzles as the minimum test target.
3. Add content validation and schedule validation scripts.
4. Test CricketData.org player lookup and document its response quality, coverage, quota, and terms.
5. Test Sportmonks trial only if required to compare missing fields.
6. Test Cricsheet for a small number of match-derived clues and record attribution requirements.
7. Decide whether any provider is necessary for future content operations.

Acceptance criteria:
- Every puzzle has exactly three sourced clues.
- Content validation passes.
- Schedule validation passes.
- No third-party provider is required to open an already-published puzzle.
- Provider decision is recorded with actual endpoint tests, not assumptions.

## Phase 4 — Daily puzzle engine and API

**Goal:** Serve the same daily puzzle to every installation and protect the answer until completion.

Tasks:
1. Implement canonical Asia/Kolkata date service.
2. Implement daily session start/restore route.
3. Implement puzzle selection by scheduled date.
4. Implement public puzzle DTO with hidden answer.
5. Implement server-side guess normalization and alias matching.
6. Implement three-attempt state progression.
7. Implement idempotent guess request handling.
8. Implement completed-session behavior.

Acceptance criteria:
- All clients receive the same puzzle for one challenge date.
- Reopening the extension restores the same session.
- Correct answers work on any of the three attempts.
- Wrong answers unlock the next clue.
- Third wrong answer reveals the player and ends the game.
- Duplicate network retries do not consume extra attempts.
- Active puzzle answer/aliases are not included in public API payloads.

## Phase 5 — Connect the React game UI

**Goal:** Make the daily guessing game fully playable.

Tasks:
1. Build API client and error handling.
2. Generate and persist installation ID.
3. Connect Today screen to daily start endpoint.
4. Connect guess submission to guess endpoint.
5. Render clue unlock progression.
6. Render win/loss result cards.
7. Restore state on panel reopen.
8. Add loading/disabled/retry states.

Acceptance criteria:
- Complete game can be played through Chrome Side Panel.
- Attempts are not lost on panel refresh.
- Failed API requests can be retried safely.
- No answer is visible before a completed result.

## Phase 6 — Archive and practice mode

**Goal:** Make historical puzzles discoverable and replayable.

Tasks:
1. Implement paginated archive endpoint.
2. Implement archive detail endpoint.
3. Build archive list and puzzle detail UI.
4. Add practice session start and guess endpoints.
5. Clearly label practice mode.
6. Ensure practice does not alter daily statistics.

Acceptance criteria:
- Previous challenge dates appear in archive.
- Archived answer and clues are visible.
- Practice replay functions independently.
- Daily history and streak are unchanged after practice.

## Phase 7 — Statistics, streaks, and polish

**Goal:** Add user-facing progress and finalize the game experience.

Tasks:
1. Calculate daily statistics from local history.
2. Implement current and best streak.
3. Implement win percentage and guess distribution.
4. Add storage schema version/migration.
5. Add animations only where they improve feedback.
6. Add empty states and reset-local-data confirmation.
7. Add accessibility and responsive pass.

Acceptance criteria:
- Stats are internally consistent after win/loss/missed-day scenarios.
- Practice mode does not affect stats.
- Storage migration does not erase valid local history.
- UI remains usable at narrow panel width.

## Phase 8 — Hardening, release, and packaging

**Goal:** Prepare a reliable local beta and Chrome Web Store candidate.

Tasks:
1. Run all unit and integration tests.
2. Run manual extension test matrix.
3. Verify API host permissions and production CORS.
4. Verify no secrets in extension output.
5. Create icons and listing assets.
6. Write privacy policy and support contact details.
7. Test install/update behavior and storage migration.
8. Add production monitoring/logging.
9. Prepare Chrome Web Store submission package.

Acceptance criteria:
- No critical/high-severity known issue remains.
- Production extension communicates only with intended API origin.
- Privacy disclosures match actual behavior.
- All published puzzles pass content review.
- Rollback/recovery instructions exist for bad content or API deployment.

## Phase 9 — Optional future enhancements

Only consider after V1 is stable:
- Admin dashboard for puzzle publishing.
- AI-assisted fact research and clue drafting with human approval.
- Better typo tolerance for guesses.
- More cricket categories and leagues.
- User accounts and cross-device sync.
- Global timezone challenge selection if a product requirement emerges.
- Optional images/player portraits after confirming image rights and source licensing.
- More puzzle modes, such as team, venue, match, or record guessing.

---

# 17. Release acceptance checklist

A V1 release candidate is ready only when all of the following are true:

### Product
- [ ] One daily cricketer is assigned per canonical date.
- [ ] Three clues are ordered hard → medium → easy.
- [ ] Three attempts are enforced.
- [ ] Correct answer ends the game immediately.
- [ ] Third incorrect guess reveals the answer.
- [ ] Completed result remains visible after reopening.
- [ ] Past puzzles appear in archive.
- [ ] Practice replay does not affect daily stats.

### Data quality
- [ ] Every player has a stable ID and canonical name.
- [ ] Every accepted alias is reviewed.
- [ ] Every clue has source evidence.
- [ ] Every puzzle is human-approved.
- [ ] No scheduled date is duplicated.
- [ ] No accidental player repeat exists in the configured rotation window.
- [ ] All initial schedule dates have published puzzles.

### Technical
- [ ] Manifest V3 build loads in Chrome.
- [ ] Extension action opens Side Panel.
- [ ] API health endpoint works.
- [ ] MongoDB connection and indexes work.
- [ ] Server owns answer validation.
- [ ] Request retry is idempotent.
- [ ] Server errors do not consume attempts.
- [ ] Active answer is not exposed in the client bundle or initial API payload.
- [ ] No secrets are present in `client/dist`.
- [ ] No unnecessary extension permissions exist.

### UX and reliability
- [ ] Loading state exists.
- [ ] Empty schedule state exists.
- [ ] Offline/API error state exists.
- [ ] Side Panel layout works at narrow and wide widths.
- [ ] Keyboard navigation works.
- [ ] Local state restores after browser restart.
- [ ] A failed request can be safely retried.

### Legal and release
- [ ] Third-party data terms have been checked.
- [ ] Required dataset attribution is present.
- [ ] No unlicensed images or copied article text are used.
- [ ] Privacy policy accurately describes storage and server requests.
- [ ] Support/contact and store listing information are ready.

---

# 18. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Incorrect trivia clue | User loses trust | Source each clue; human review; two-source check for important records |
| API provider changes or outage | Research workflow blocked | Keep provider optional; store approved facts in our database |
| No puzzle scheduled for a date | Daily game unavailable | Maintain at least 30-90 days of scheduled content; schedule validation |
| Answer exposed in client | Puzzle can be spoiled | Server-side guess checking; never send active answer/aliases |
| Duplicate guess request consumes two attempts | Frustrating unfair gameplay | Request ID idempotency and disabled double-submit |
| Browser storage is cleared | Local stats/session identity lost | Explain local-only stats; allow graceful fresh installation |
| Users manipulate local storage | Stats may be altered | Server is source of truth for daily attempts; accept that anonymous casual stats are not tamper-proof |
| Ambiguous player alias | Wrong answer accepted or rejected | Manual alias review; exact normalized match only in V1 |
| Timezone boundary bug | Users receive wrong daily puzzle | Backend-owned Asia/Kolkata date service and boundary tests |
| Provider license/terms issue | Legal or store compliance risk | Review provider/dataset terms before use; preserve attribution |
| Chrome Side Panel behavior changes | Extension UI issue | Test current Chrome stable before release; keep API surface minimal |
| Backend hosting costs | Running cost | Low request volume, small Mongo documents, free/low-cost hosting during private beta; re-evaluate quotas before public launch |

---

# 19. Success metrics

For a small beta, focus on product usability rather than vanity metrics.

Track only anonymous/aggregate metrics that do not require personal identity:
- Daily challenge opens.
- Daily challenge starts.
- Completion rate.
- Win rate.
- Guess distribution.
- Archive opens and practice replays.
- API failure rate.
- Missing-puzzle incidents.

V1 can calculate personal stats locally without sending analytics. If remote product analytics are added later, make them optional/transparent and include them in the privacy policy.

Suggested early qualitative success criteria:
- Users understand the rules without an external tutorial.
- Users can complete a puzzle in approximately 1-3 minutes.
- Users trust that clues are factual.
- Users reopen the Side Panel on subsequent days.
- Archive replay is discoverable but does not distract from today's puzzle.

Do not add invasive tracking merely to measure these metrics.

---

# 20. Environment variables and configuration

Server `.env.example`:

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/daily-cricket
CLIENT_EXTENSION_ORIGIN=chrome-extension://YOUR_EXTENSION_ID
API_BASE_URL=http://localhost:5000
CHALLENGE_TIMEZONE=Asia/Kolkata

# Optional provider integrations. Leave empty until selected.
CRICKETDATA_API_KEY=
SPORTMONKS_API_TOKEN=
```

Rules:
- `.env` must be gitignored.
- `.env.example` contains placeholders only.
- Do not expose provider keys through Vite variables.
- Do not put `MONGODB_URI` in the client environment.
- Vite variables are bundled into frontend code and must be treated as public.

Client development configuration can point to `http://localhost:5000/api/v1`; production build points to the deployed API origin. The extension manifest host permission must match the environment's API host.

---

# 21. Development commands (target convention)

Exact scripts will be created during Phase 0, but the desired developer experience is:

```bash
# Terminal 1: backend
cd server
npm install
npm run dev

# Terminal 2: extension frontend
cd client
npm install
npm run dev

# Build the extension bundle
cd client
npm run build
```

Then:
1. Open `chrome://extensions` in Chrome.
2. Enable Developer mode.
3. Click `Load unpacked`.
4. Select the built `client/dist` directory.
5. Click the Daily Cricket extension icon.
6. Confirm the Side Panel opens.

For code changes, rebuild the extension and use the extension reload control on `chrome://extensions` when the manifest or bundled output changes.

---

# 22. Open decisions to revisit only when evidence requires it

These are not blockers for Phase 0 because the PRD sets a sensible default:

1. **External provider:** begin without a runtime cricket API; run a proof-of-concept before choosing CricketData.org or Sportmonks.
2. **Player images:** omit from V1 until image rights and a reliable source are confirmed.
3. **Global timezone:** use `Asia/Kolkata` in V1; revisit only if users outside the initial audience need a different daily boundary.
4. **Accounts/cloud sync:** omit in V1; local personal stats are sufficient for a casual game.
5. **Admin dashboard:** use JSON seed/import scripts in V1; build UI only when content volume justifies it.
6. **Fuzzy guessing:** exact canonical/approved alias match first; add typo tolerance only after precision testing.
7. **Automatic puzzle scheduler:** manual published schedule first; automate selection only from fully approved content.

---

# 23. Official references checked during PRD preparation

The following sources informed the technical and provider assessment. Re-check them before implementation decisions that involve pricing, quotas, terms, coverage, and licensing.

## Chrome extension platform

- Chrome Side Panel API: https://developer.chrome.com/docs/extensions/reference/api/sidePanel
- Chrome Side Panel launch/usage guide: https://developer.chrome.com/blog/extension-side-panel-launch

## Cricket data options

- CricketData.org pricing: https://cricketdata.org/pricing/
- CricketData.org player listing: https://cricketdata.org/cricket-data-formats/players
- Sportmonks Cricket API: https://www.sportmonks.com/cricket-api/
- Sportmonks Cricket API documentation: https://docs.sportmonks.com/v2/cricket-api
- Sportmonks Cricket API pricing: https://www.sportmonks.com/cricket-api/plans-pricing/
- Cricsheet downloads: https://cricsheet.org/downloads/
- Cricsheet format documentation: https://cricsheet.org/format/
- Cricsheet licensing: https://cricsheet.org/licensing/

---

# 24. Final implementation direction

Build Daily Cricket as a **Chrome Side Panel extension backed by a small Express API and MongoDB database**.

Do not overengineer the first release:
- No login.
- No full website.
- No direct database access from the extension.
- No live AI generation in the game loop.
- No dependency on a paid cricket API before proving the need.
- No publishing unverified facts.

The most important V1 quality bar is not the number of cricketers in the database. It is that the daily puzzle is consistent for everyone, the clues are correct, the game state survives reopening, and the archive works.

**Phase 0 is complete when the repository, React/Vite extension shell, Manifest V3 Side Panel, Express server, environment configuration, and basic health endpoint are in place and can all be run locally.**
