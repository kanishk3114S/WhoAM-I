import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const { isValidChallengeDate, isValidHttpsUrl } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/utils/validation.js')).href
);
const { PLAYER_FORMATS, PLAYER_ROLES } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/Player.js')).href
);
const { CLUE_CATEGORIES, CLUE_DIFFICULTIES } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/DailyPuzzle.js')).href
);

const PLAYER_ALLOWED_KEYS = new Set([
  'playerId',
  'canonicalName',
  'normalizedName',
  'acceptedAliases',
  'country',
  'role',
  'battingStyle',
  'bowlingStyle',
  'formats',
  'debutYear',
  'retired',
  'profileSummary',
  'sourceRefs',
  'contentStatus',
]);

const SOURCE_ALLOWED_KEYS = new Set([
  'sourceId',
  'playerId',
  'url',
  'title',
  'publisher',
  'sourceType',
  'relevantClaim',
  'accessedAt',
  'publishedAt',
  'licenseNotes',
  'reviewStatus',
]);

const PUZZLE_ALLOWED_KEYS = new Set([
  'puzzleId',
  'challengeDate',
  'timezone',
  'playerId',
  'clues',
  'status',
  'review',
  'publishedAt',
]);

const CLUE_ALLOWED_KEYS = new Set(['order', 'text', 'category', 'difficulty', 'sourceRefs']);

export function normalizeForComparison(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, "'")
    .replace(/[^a-zA-Z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(normalizedText, normalizedTerm) {
  if (!normalizedTerm) return false;
  const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(normalizedTerm)}(?:$|\\s)`);
  return pattern.test(normalizedText);
}

function isValidIsoDateString(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
}

function readJsonArray(relPath, errors) {
  const absPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(absPath)) {
    errors.push(`${relPath}: File does not exist.`);
    return [];
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(absPath, 'utf8'));
  } catch (err) {
    errors.push(`${relPath}: Malformed JSON (${err.message}).`);
    return [];
  }
  if (!Array.isArray(parsed)) {
    errors.push(`${relPath}: Top-level JSON value must be an array.`);
    return [];
  }
  return parsed;
}

function checkAllowedKeys(obj, allowedKeys, context, errors) {
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.has(key)) {
      errors.push(`${context}: Unsupported field "${key}".`);
    }
  }
}

export function validateContent({ silent = false } = {}) {
  const errors = [];

  const players = readJsonArray('content/players/players.json', errors);
  const sources = readJsonArray('content/sources/sources.json', errors);
  const puzzles = readJsonArray('content/puzzles/puzzles.json', errors);

  if (errors.length > 0) {
    throw new Error(`Content validation failed:\n- ${errors.join('\n- ')}`);
  }

  // 1. Validate sources
  const sourceMap = new Map();
  sources.forEach((src, idx) => {
    const ctx = `content/sources/sources.json[${idx}] (${src?.sourceId || 'missing-id'})`;
    if (!src || typeof src !== 'object' || Array.isArray(src)) {
      errors.push(`${ctx}: Source record must be an object.`);
      return;
    }
    checkAllowedKeys(src, SOURCE_ALLOWED_KEYS, ctx, errors);

    if (typeof src.sourceId !== 'string' || !/^source_[a-z0-9_]{2,60}$/.test(src.sourceId)) {
      errors.push(`${ctx}: Invalid sourceId format.`);
    } else if (sourceMap.has(src.sourceId)) {
      errors.push(`${ctx}: Duplicate sourceId "${src.sourceId}".`);
    } else {
      sourceMap.set(src.sourceId, src);
    }

    if (typeof src.playerId !== 'string' || !/^player_[a-z0-9_]{2,60}$/.test(src.playerId)) {
      errors.push(`${ctx}: Invalid playerId reference.`);
    }
    if (!isValidHttpsUrl(src.url)) {
      errors.push(`${ctx}: url must be a valid https:// URL.`);
    }
    if (typeof src.title !== 'string' || src.title.trim().length < 2 || src.title.trim().length > 200) {
      errors.push(`${ctx}: title must be 2–200 characters.`);
    }
    if (typeof src.publisher !== 'string' || src.publisher.trim().length < 2) {
      errors.push(`${ctx}: publisher is required.`);
    }
    if (typeof src.sourceType !== 'string' || src.sourceType.trim().length < 2) {
      errors.push(`${ctx}: sourceType is required.`);
    }
    if (
      typeof src.relevantClaim !== 'string' ||
      src.relevantClaim.trim().length < 10 ||
      src.relevantClaim.trim().length > 280
    ) {
      errors.push(`${ctx}: relevantClaim must be 10–280 characters.`);
    }
    if (!isValidIsoDateString(src.accessedAt)) {
      errors.push(`${ctx}: accessedAt must be a valid ISO date.`);
    }
    if (src.publishedAt !== undefined && src.publishedAt !== null && !isValidIsoDateString(src.publishedAt)) {
      errors.push(`${ctx}: publishedAt must be null or a valid ISO date.`);
    }
    if (src.reviewStatus !== 'verified') {
      errors.push(`${ctx}: reviewStatus must be "verified".`);
    }
  });

  // 2. Validate players & global name/alias uniqueness
  const playerMap = new Map();
  const globalNameRegistry = new Map(); // normalized term -> { playerId, kind }

  players.forEach((player, idx) => {
    const ctx = `content/players/players.json[${idx}] (${player?.playerId || 'missing-id'})`;
    if (!player || typeof player !== 'object' || Array.isArray(player)) {
      errors.push(`${ctx}: Player record must be an object.`);
      return;
    }
    checkAllowedKeys(player, PLAYER_ALLOWED_KEYS, ctx, errors);

    if (typeof player.playerId !== 'string' || !/^player_[a-z0-9_]{2,60}$/.test(player.playerId)) {
      errors.push(`${ctx}: Invalid playerId format.`);
    } else if (playerMap.has(player.playerId)) {
      errors.push(`${ctx}: Duplicate playerId "${player.playerId}".`);
    } else {
      playerMap.set(player.playerId, player);
    }

    if (typeof player.canonicalName !== 'string' || player.canonicalName.trim().length < 2) {
      errors.push(`${ctx}: canonicalName is required.`);
    }
    const expectedNorm = normalizeForComparison(player.canonicalName);
    if (normalizeForComparison(player.normalizedName) !== expectedNorm) {
      errors.push(`${ctx}: normalizedName must match normalized canonicalName ("${expectedNorm}").`);
    }

    if (expectedNorm) {
      if (globalNameRegistry.has(expectedNorm)) {
        const prev = globalNameRegistry.get(expectedNorm);
        errors.push(`${ctx}: canonicalName collides with ${prev.playerId} (${prev.kind}).`);
      } else {
        globalNameRegistry.set(expectedNorm, { playerId: player.playerId, kind: 'canonicalName' });
      }
    }

    if (!Array.isArray(player.acceptedAliases)) {
      errors.push(`${ctx}: acceptedAliases must be an array.`);
    } else {
      const localAliases = new Set();
      for (const alias of player.acceptedAliases) {
        const normAlias = normalizeForComparison(alias);
        if (!normAlias || normAlias.length < 2) {
          errors.push(`${ctx}: Invalid alias "${alias}".`);
          continue;
        }
        if (normAlias === expectedNorm || localAliases.has(normAlias)) {
          errors.push(`${ctx}: Duplicate or self-identical alias "${alias}".`);
          continue;
        }
        localAliases.add(normAlias);

        if (globalNameRegistry.has(normAlias)) {
          const prev = globalNameRegistry.get(normAlias);
          errors.push(`${ctx}: Alias "${alias}" collides with ${prev.playerId} (${prev.kind}).`);
        } else {
          globalNameRegistry.set(normAlias, { playerId: player.playerId, kind: 'acceptedAlias' });
        }
      }
    }

    if (typeof player.country !== 'string' || player.country.trim().length < 2) {
      errors.push(`${ctx}: country is required.`);
    }
    if (!PLAYER_ROLES.includes(player.role)) {
      errors.push(`${ctx}: Invalid role "${player.role}".`);
    }
    if (!Array.isArray(player.formats) || player.formats.length === 0) {
      errors.push(`${ctx}: formats must be a non-empty array.`);
    } else if (!player.formats.every((f) => PLAYER_FORMATS.includes(f))) {
      errors.push(`${ctx}: formats contains unsupported format.`);
    }
    if (
      player.debutYear !== undefined &&
      player.debutYear !== null &&
      (!Number.isInteger(player.debutYear) || player.debutYear < 1877 || player.debutYear > 2100)
    ) {
      errors.push(`${ctx}: debutYear must be null or integer 1877..2100.`);
    }
    if (typeof player.retired !== 'boolean') {
      errors.push(`${ctx}: retired must be boolean.`);
    }
    if (typeof player.profileSummary !== 'string' || player.profileSummary.trim().length < 10) {
      errors.push(`${ctx}: profileSummary must be at least 10 characters.`);
    }
    if (player.contentStatus !== 'approved') {
      errors.push(`${ctx}: contentStatus must be "approved".`);
    }

    if (!Array.isArray(player.sourceRefs) || player.sourceRefs.length === 0) {
      errors.push(`${ctx}: sourceRefs must be non-empty.`);
    } else {
      for (const sid of player.sourceRefs) {
        const src = sourceMap.get(sid);
        if (!src) {
          errors.push(`${ctx}: Unknown sourceId "${sid}".`);
        } else if (src.playerId !== player.playerId) {
          errors.push(`${ctx}: sourceId "${sid}" belongs to ${src.playerId}, not ${player.playerId}.`);
        }
      }
    }
  });

  // Verify every source points to an existing player
  for (const src of sources) {
    if (!playerMap.has(src.playerId)) {
      errors.push(`content/sources/sources.json (${src.sourceId}): Unknown playerId "${src.playerId}".`);
    }
  }

  // 3. Validate puzzles
  const puzzleIds = new Set();
  const seenClueTexts = new Set();

  puzzles.forEach((puzzle, idx) => {
    const ctx = `content/puzzles/puzzles.json[${idx}] (${puzzle?.puzzleId || 'missing-id'})`;
    if (!puzzle || typeof puzzle !== 'object' || Array.isArray(puzzle)) {
      errors.push(`${ctx}: Puzzle record must be an object.`);
      return;
    }
    checkAllowedKeys(puzzle, PUZZLE_ALLOWED_KEYS, ctx, errors);

    if (!isValidChallengeDate(puzzle.challengeDate)) {
      errors.push(`${ctx}: Invalid challengeDate "${puzzle.challengeDate}".`);
    } else {
      const expectedPuzzleId = `puzzle_${puzzle.challengeDate.replaceAll('-', '_')}`;
      if (puzzle.puzzleId !== expectedPuzzleId) {
        errors.push(`${ctx}: puzzleId must equal "${expectedPuzzleId}".`);
      }
    }

    if (puzzleIds.has(puzzle.puzzleId)) {
      errors.push(`${ctx}: Duplicate puzzleId "${puzzle.puzzleId}".`);
    } else {
      puzzleIds.add(puzzle.puzzleId);
    }

    if (puzzle.timezone !== 'Asia/Kolkata') {
      errors.push(`${ctx}: timezone must be "Asia/Kolkata".`);
    }

    const player = playerMap.get(puzzle.playerId);
    if (!player) {
      errors.push(`${ctx}: Unknown playerId "${puzzle.playerId}".`);
    } else if (player.contentStatus !== 'approved') {
      errors.push(`${ctx}: Referenced player "${puzzle.playerId}" is not approved.`);
    }

    if (puzzle.status !== 'published') {
      errors.push(`${ctx}: status must be "published".`);
    }
    if (
      !puzzle.review ||
      typeof puzzle.review.approvedBy !== 'string' ||
      puzzle.review.approvedBy.trim().length < 2 ||
      !isValidIsoDateString(puzzle.review.approvedAt)
    ) {
      errors.push(`${ctx}: review.approvedBy and review.approvedAt are required.`);
    }
    if (!isValidIsoDateString(puzzle.publishedAt)) {
      errors.push(`${ctx}: publishedAt must be a valid ISO date.`);
    }

    if (!Array.isArray(puzzle.clues) || puzzle.clues.length !== 3) {
      errors.push(`${ctx}: Must contain exactly 3 clues.`);
      return;
    }

    const expectedDifficulties = ['hard', 'medium', 'easy'];
    const puzzleCategories = new Set();
    const puzzleClueTexts = new Set();

    puzzle.clues.forEach((clue, cIdx) => {
      const cCtx = `${ctx}.clues[${cIdx}]`;
      if (!clue || typeof clue !== 'object') {
        errors.push(`${cCtx}: Clue must be an object.`);
        return;
      }
      checkAllowedKeys(clue, CLUE_ALLOWED_KEYS, cCtx, errors);

      if (clue.order !== cIdx + 1) {
        errors.push(`${cCtx}: Clue order must be ${cIdx + 1}, got ${clue.order}.`);
      }
      if (clue.difficulty !== expectedDifficulties[cIdx]) {
        errors.push(
          `${cCtx}: Clue ${cIdx + 1} difficulty must be "${expectedDifficulties[cIdx]}", got "${clue.difficulty}".`
        );
      }
      if (!CLUE_CATEGORIES.includes(clue.category) || clue.category === 'test_fixture') {
        errors.push(`${cCtx}: Invalid or fixture clue category "${clue.category}".`);
      } else {
        puzzleCategories.add(clue.category);
      }

      if (
        typeof clue.text !== 'string' ||
        clue.text.trim().length < 10 ||
        clue.text.trim().length > 280
      ) {
        errors.push(`${cCtx}: Clue text must be 10–280 characters.`);
      } else {
        const normText = normalizeForComparison(clue.text);
        if (puzzleClueTexts.has(normText) || seenClueTexts.has(normText)) {
          errors.push(`${cCtx}: Duplicate clue text detected.`);
        }
        puzzleClueTexts.add(normText);
        seenClueTexts.add(normText);

        if (player) {
          const forbiddenTerms = [
            player.canonicalName,
            ...(player.acceptedAliases || []),
          ].map(normalizeForComparison);

          for (const term of forbiddenTerms) {
            if (containsTerm(normText, term)) {
              errors.push(
                `${cCtx}: Clue text leaks player name or accepted alias ("${term}").`
              );
            }
          }
        }
      }

      if (!Array.isArray(clue.sourceRefs) || clue.sourceRefs.length === 0) {
        errors.push(`${cCtx}: sourceRefs must contain at least one sourceId.`);
      } else {
        for (const sid of clue.sourceRefs) {
          const src = sourceMap.get(sid);
          if (!src) {
            errors.push(`${cCtx}: Unknown sourceId "${sid}".`);
          } else {
            if (src.reviewStatus !== 'verified') {
              errors.push(`${cCtx}: Referenced source "${sid}" is not verified.`);
            }
            if (src.playerId !== puzzle.playerId) {
              errors.push(
                `${cCtx}: Referenced source "${sid}" belongs to ${src.playerId}, not ${puzzle.playerId}.`
              );
            }
          }
        }
      }
    });

    if (puzzleCategories.size < 2) {
      errors.push(`${ctx}: Clues must span at least 2 distinct categories.`);
    }
  });

  if (errors.length > 0) {
    throw new Error(`Content validation failed (${errors.length} issue(s)):\n- ${errors.join('\n- ')}`);
  }

  const summary = {
    players: players.length,
    sources: sources.length,
    puzzles: puzzles.length,
    clues: puzzles.reduce((sum, p) => sum + p.clues.length, 0),
  };

  if (!silent) {
    console.log('[content:validate] Passed:', summary);
  }

  return { players, sources, puzzles, summary };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  try {
    validateContent();
  } catch (err) {
    console.error(`[content:validate] ${err.message}`);
    process.exit(1);
  }
}
