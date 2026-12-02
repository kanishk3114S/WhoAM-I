import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const { isValidChallengeDate } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/utils/validation.js')).href
);

export const EXPECTED_START_DATE = '2026-12-01';
export const EXPECTED_END_DATE = '2026-12-30';
export const EXPECTED_COUNT = 30;
export const NON_REPEAT_LOOKBACK_DAYS = 365;
export const MAX_CONSECUTIVE_COUNTRY = 2;
export const MAX_CONSECUTIVE_ROLE = 2;

function buildExpectedDates(startDate, count) {
  const [y, m, d] = startDate.split('-').map(Number);
  const dates = [];
  for (let i = 0; i < count; i += 1) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    dates.push(dt.toISOString().slice(0, 10));
  }
  return dates;
}

function daysBetween(dateA, dateB) {
  const [ya, ma, da] = dateA.split('-').map(Number);
  const [yb, mb, db] = dateB.split('-').map(Number);
  const msA = Date.UTC(ya, ma - 1, da);
  const msB = Date.UTC(yb, mb - 1, db);
  return Math.abs(Math.round((msB - msA) / 86_400_000));
}

export function validateSchedule({ silent = false } = {}) {
  const players = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'content/players/players.json'), 'utf8')
  );
  const puzzles = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'content/puzzles/puzzles.json'), 'utf8')
  );

  const playerMap = new Map(players.map((p) => [p.playerId, p]));
  const errors = [];

  const expectedDates = buildExpectedDates(EXPECTED_START_DATE, EXPECTED_COUNT);
  if (expectedDates[expectedDates.length - 1] !== EXPECTED_END_DATE) {
    throw new Error('Internal expected-date configuration mismatch.');
  }

  if (puzzles.length !== EXPECTED_COUNT) {
    errors.push(`Expected exactly ${EXPECTED_COUNT} scheduled puzzles, found ${puzzles.length}.`);
  }

  const seenDates = new Set();
  const seenPlayerDates = new Map();

  const sortedPuzzles = [...puzzles].sort((a, b) =>
    String(a.challengeDate).localeCompare(String(b.challengeDate))
  );

  for (const puzzle of sortedPuzzles) {
    const date = puzzle.challengeDate;
    if (!isValidChallengeDate(date)) {
      errors.push(`Invalid challengeDate "${date}" in ${puzzle.puzzleId}.`);
      continue;
    }

    if (date < EXPECTED_START_DATE || date > EXPECTED_END_DATE) {
      errors.push(
        `Puzzle ${puzzle.puzzleId} date "${date}" is outside ${EXPECTED_START_DATE}..${EXPECTED_END_DATE}.`
      );
    }

    if (seenDates.has(date)) {
      errors.push(`Duplicate challengeDate "${date}".`);
    } else {
      seenDates.add(date);
    }

    if (puzzle.timezone !== 'Asia/Kolkata') {
      errors.push(`Puzzle ${puzzle.puzzleId} timezone must be "Asia/Kolkata", got "${puzzle.timezone}".`);
    }

    const prevDate = seenPlayerDates.get(puzzle.playerId);
    if (prevDate) {
      const gap = daysBetween(prevDate, date);
      errors.push(
        `Duplicate player "${puzzle.playerId}" on ${date} (previously scheduled on ${prevDate}, ${gap} days apart; rolling ${NON_REPEAT_LOOKBACK_DAYS}-day lookback forbids repeats).`
      );
    } else {
      seenPlayerDates.set(puzzle.playerId, date);
    }
  }

  for (const expectedDate of expectedDates) {
    if (!seenDates.has(expectedDate)) {
      errors.push(`Schedule gap: missing puzzle for ${expectedDate}.`);
    }
  }

  // Consecutive country and role diversity checks
  let prevCountry = null;
  let countryRun = 0;
  let prevRole = null;
  let roleRun = 0;

  for (const puzzle of sortedPuzzles) {
    const player = playerMap.get(puzzle.playerId);
    if (!player) continue;

    if (player.country === prevCountry) {
      countryRun += 1;
      if (countryRun > MAX_CONSECUTIVE_COUNTRY) {
        errors.push(
          `Excessive consecutive country concentration: "${player.country}" appears ${countryRun} times in a row ending on ${puzzle.challengeDate} (max allowed: ${MAX_CONSECUTIVE_COUNTRY}).`
        );
      }
    } else {
      prevCountry = player.country;
      countryRun = 1;
    }

    if (player.role === prevRole) {
      roleRun += 1;
      if (roleRun > MAX_CONSECUTIVE_ROLE) {
        errors.push(
          `Excessive consecutive role concentration: "${player.role}" appears ${roleRun} times in a row ending on ${puzzle.challengeDate} (max allowed: ${MAX_CONSECUTIVE_ROLE}).`
        );
      }
    } else {
      prevRole = player.role;
      roleRun = 1;
    }
  }

  if (errors.length > 0) {
    throw new Error(`Schedule validation failed (${errors.length} issue(s)):\n- ${errors.join('\n- ')}`);
  }

  const countries = new Set(sortedPuzzles.map((p) => playerMap.get(p.playerId)?.country));
  const roles = {};
  for (const p of sortedPuzzles) {
    const role = playerMap.get(p.playerId)?.role;
    roles[role] = (roles[role] || 0) + 1;
  }

  const summary = {
    range: `${EXPECTED_START_DATE}..${EXPECTED_END_DATE}`,
    scheduledCount: sortedPuzzles.length,
    uniquePlayers: seenPlayerDates.size,
    countriesRepresented: countries.size,
    roleCounts: roles,
    thresholds: {
      lookbackDays: NON_REPEAT_LOOKBACK_DAYS,
      maxConsecutiveCountry: MAX_CONSECUTIVE_COUNTRY,
      maxConsecutiveRole: MAX_CONSECUTIVE_ROLE,
    },
  };

  if (!silent) {
    console.log('[schedule:validate] Passed:', summary);
  }

  return summary;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  try {
    validateSchedule();
  } catch (err) {
    console.error(`[schedule:validate] ${err.message}`);
    process.exit(1);
  }
}
