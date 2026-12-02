import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const requireFromServer = createRequire(pathToFileURL(path.join(SERVER_DIR, 'package.json')));

const dotenv = requireFromServer('dotenv');
const mongoose = (await import(pathToFileURL(requireFromServer.resolve('mongoose')).href)).default;

const { Player } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/Player.js')).href
);
const { DailyPuzzle } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/DailyPuzzle.js')).href
);
const { validateContent } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'scripts/validate-content.mjs')).href
);
const { validateSchedule } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'scripts/validate-schedule.mjs')).href
);

export const REQUIRED_IMPORT_CONFIRM = 'IMPORT_REVIEWED_CONTENT';

export async function importReviewedContent({
  uri,
  confirm,
  nodeEnv = process.env.NODE_ENV || 'development',
  silent = false,
} = {}) {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to run content importer when NODE_ENV=production.');
  }

  if (confirm !== REQUIRED_IMPORT_CONFIRM) {
    throw new Error(
      `Explicit confirmation required. Set CONTENT_IMPORT_CONFIRM=${REQUIRED_IMPORT_CONFIRM} before running import.`
    );
  }

  if (!uri || !String(uri).trim()) {
    throw new Error(
      'MONGODB_URI is required to import reviewed content. Configure it in server/.env or the environment.'
    );
  }

  // Run deterministic content & schedule validation before any DB access
  const { players, sources, puzzles } = validateContent({ silent: true });
  validateSchedule({ silent: true });

  const sourceMap = new Map(sources.map((s) => [s.sourceId, s]));

  const resolvedPuzzles = puzzles.map((puzzle) => ({
    puzzleId: puzzle.puzzleId,
    challengeDate: puzzle.challengeDate,
    timezone: puzzle.timezone,
    playerId: puzzle.playerId,
    clues: puzzle.clues.map((clue) => ({
      order: clue.order,
      text: clue.text,
      category: clue.category,
      difficulty: clue.difficulty,
      sourceRefs: clue.sourceRefs.map((sid) => {
        const src = sourceMap.get(sid);
        return {
          sourceId: src.sourceId,
          url: src.url,
          title: src.title,
        };
      }),
    })),
    status: puzzle.status,
    review: {
      approvedBy: puzzle.review.approvedBy,
      approvedAt: new Date(puzzle.review.approvedAt),
      notes: puzzle.review.notes || '',
    },
    publishedAt: new Date(puzzle.publishedAt),
  }));

  // Validate all Mongoose documents prior to DB writes
  for (const player of players) {
    await new Player(player).validate();
  }
  for (const puzzle of resolvedPuzzles) {
    await new DailyPuzzle(puzzle).validate();
  }

  const manageConnection = mongoose.connection.readyState === 0;
  if (manageConnection) {
    await mongoose.connect(uri.trim(), { serverSelectionTimeoutMS: 5000 });
  }

  try {
    await Promise.all([Player.syncIndexes(), DailyPuzzle.syncIndexes()]);

    // Upsert players safely (check for canonicalName collision with a different playerId)
    for (const player of players) {
      const existingByName = await Player.findOne({
        normalizedName: player.normalizedName,
        playerId: { $ne: player.playerId },
      })
        .select('playerId')
        .lean();

      if (existingByName) {
        throw new Error(
          `Conflict in database: normalizedName "${player.normalizedName}" is already assigned to ${existingByName.playerId}.`
        );
      }

      await Player.updateOne(
        { playerId: player.playerId },
        { $set: player },
        { upsert: true, runValidators: true }
      );
    }

    // Verify all referenced players exist and are approved in DB before importing puzzles
    const approvedPlayers = await Player.find({
      playerId: { $in: resolvedPuzzles.map((p) => p.playerId) },
      contentStatus: 'approved',
    })
      .select('playerId')
      .lean();
    const approvedSet = new Set(approvedPlayers.map((p) => p.playerId));

    for (const puzzle of resolvedPuzzles) {
      if (!approvedSet.has(puzzle.playerId)) {
        throw new Error(
          `Cannot import ${puzzle.puzzleId}: player "${puzzle.playerId}" is missing or not approved in MongoDB.`
        );
      }

      const dateConflict = await DailyPuzzle.findOne({
        challengeDate: puzzle.challengeDate,
        puzzleId: { $ne: puzzle.puzzleId },
      })
        .select('puzzleId playerId')
        .lean();

      if (dateConflict) {
        throw new Error(
          `Conflict on challengeDate ${puzzle.challengeDate}: existing record "${dateConflict.puzzleId}" does not match "${puzzle.puzzleId}".`
        );
      }

      const idConflict = await DailyPuzzle.findOne({
        puzzleId: puzzle.puzzleId,
        playerId: { $ne: puzzle.playerId },
      })
        .select('puzzleId playerId')
        .lean();

      if (idConflict) {
        throw new Error(
          `Conflict on puzzleId ${puzzle.puzzleId}: existing record is assigned to "${idConflict.playerId}", not "${puzzle.playerId}".`
        );
      }

      await DailyPuzzle.updateOne(
        { puzzleId: puzzle.puzzleId },
        { $set: puzzle },
        { upsert: true, runValidators: true }
      );
    }

    const summary = {
      playersImported: players.length,
      puzzlesImported: resolvedPuzzles.length,
      playerIds: players.map((p) => p.playerId),
      puzzleIds: resolvedPuzzles.map((p) => p.puzzleId),
    };

    if (!silent) {
      console.log('[content:import] Reviewed content import complete:', {
        playersImported: summary.playersImported,
        puzzlesImported: summary.puzzlesImported,
        firstPuzzleId: summary.puzzleIds[0],
        lastPuzzleId: summary.puzzleIds[summary.puzzleIds.length - 1],
      });
    }

    return summary;
  } finally {
    if (manageConnection && mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

async function runCli() {
  const serverEnvPath = path.join(ROOT_DIR, 'server', '.env');
  if (fs.existsSync(serverEnvPath)) {
    dotenv.config({ path: serverEnvPath });
  }

  await importReviewedContent({
    uri: process.env.MONGODB_URI,
    confirm: process.env.CONTENT_IMPORT_CONFIRM,
    nodeEnv: process.env.NODE_ENV || 'development',
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  runCli().catch((error) => {
    console.error(`[content:import] FAILED: ${error.message}`);
    process.exit(1);
  });
}
