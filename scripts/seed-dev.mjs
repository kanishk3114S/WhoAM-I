import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_PKG_URL = pathToFileURL(path.join(ROOT_DIR, 'server', 'package.json'));
const requireFromServer = createRequire(SERVER_PKG_URL);

const dotenv = requireFromServer('dotenv');
const mongoose = (await import(pathToFileURL(requireFromServer.resolve('mongoose')).href)).default;

const { Player } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/Player.js')).href
);
const { DailyPuzzle } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/DailyPuzzle.js')).href
);
const { GameSession } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/GameSession.js')).href
);

function buildFixtures() {
  const approvedAt = new Date('2026-11-30T00:00:00.000Z');
  const installationIdHash = crypto
    .createHash('sha256')
    .update('dev-seed-fictional-installation')
    .digest('hex');

  const players = [
    {
      playerId: 'player_test_batter_001',
      canonicalName: 'Fictional Test Batter',
      normalizedName: 'fictional test batter',
      acceptedAliases: ['Test Batter One', 'F. Test Batter'],
      country: 'Testland',
      role: 'batter',
      battingStyle: 'Right-hand bat',
      bowlingStyle: null,
      formats: ['Test', 'ODI', 'T20I'],
      debutYear: 2015,
      retired: false,
      profileSummary: 'Fictional development test player fixture for Phase 2 schema verification.',
      sourceRefs: ['source_test_001'],
      contentStatus: 'approved',
    },
    {
      playerId: 'player_test_bowler_002',
      canonicalName: 'Fictional Test Bowler',
      normalizedName: 'fictional test bowler',
      acceptedAliases: ['Test Bowler Two'],
      country: 'Exampleia',
      role: 'bowler',
      battingStyle: 'Left-hand bat',
      bowlingStyle: 'Left-arm fast',
      formats: ['Test', 'ODI'],
      debutYear: 2012,
      retired: true,
      profileSummary: 'Second fictional development test fixture (non-published backup player).',
      sourceRefs: ['source_test_002'],
      contentStatus: 'approved',
    },
  ];

  const puzzles = [
    {
      puzzleId: 'puzzle_test_2099_01_01',
      challengeDate: '2099-01-01',
      timezone: 'Asia/Kolkata',
      playerId: 'player_test_batter_001',
      clues: [
        {
          order: 1,
          text: 'Fictional test clue one: debuted in international matches for Testland in 2015.',
          category: 'test_fixture',
          difficulty: 'hard',
          sourceRefs: [
            {
              sourceId: 'source_test_001_a',
              url: 'https://example.invalid/fixtures/player-test-batter-001/clue-1',
              title: 'Fictional Fixture Reference 1',
            },
          ],
        },
        {
          order: 2,
          text: 'Fictional test clue two: right-hand batter featured in Test, ODI, and T20I test fixtures.',
          category: 'test_fixture',
          difficulty: 'medium',
          sourceRefs: [
            {
              sourceId: 'source_test_001_b',
              url: 'https://example.invalid/fixtures/player-test-batter-001/clue-2',
              title: 'Fictional Fixture Reference 2',
            },
          ],
        },
        {
          order: 3,
          text: 'Fictional test clue three: placeholder record identified as Fictional Test Batter.',
          category: 'test_fixture',
          difficulty: 'easy',
          sourceRefs: [
            {
              sourceId: 'source_test_001_c',
              url: 'https://example.invalid/fixtures/player-test-batter-001/clue-3',
              title: 'Fictional Fixture Reference 3',
            },
          ],
        },
      ],
      status: 'approved',
      review: {
        approvedBy: 'dev_seed_script',
        approvedAt,
        notes: 'Fictional test fixture only; not real cricket content.',
      },
      publishedAt: null,
    },
  ];

  const sessions = [
    {
      sessionId: 'session_test_daily_2099_01_01',
      installationIdHash,
      challengeDate: '2099-01-01',
      mode: 'daily',
      attemptsUsed: 1,
      normalizedGuesses: ['fictional wrong guess'],
      status: 'playing',
      unlockedClues: 2,
      processedRequests: [
        {
          requestId: 'req_test_fixture_0001',
          responseCode: 'INCORRECT_GUESS',
        },
      ],
      result: null,
      completedAt: null,
    },
  ];

  return { players, puzzles, sessions };
}

export async function seedDevData(uri) {
  if (!uri || !String(uri).trim()) {
    throw new Error(
      'MONGODB_URI is required to run the development seed. Set it in server/.env or the environment.'
    );
  }

  const { players, puzzles, sessions } = buildFixtures();

  // Validate every fixture against Mongoose hooks & schema before writing
  for (const p of players) await new Player(p).validate();
  for (const z of puzzles) await new DailyPuzzle(z).validate();
  for (const s of sessions) await new GameSession(s).validate();

  const shouldManageConnection = mongoose.connection.readyState === 0;
  if (shouldManageConnection) {
    await mongoose.connect(uri.trim(), { serverSelectionTimeoutMS: 5000 });
  }

  try {
    await Promise.all([
      Player.syncIndexes(),
      DailyPuzzle.syncIndexes(),
      GameSession.syncIndexes(),
    ]);

    for (const player of players) {
      await Player.updateOne(
        { playerId: player.playerId },
        { $set: player },
        { upsert: true, runValidators: true }
      );
    }

    for (const puzzle of puzzles) {
      await DailyPuzzle.updateOne(
        { puzzleId: puzzle.puzzleId },
        { $set: puzzle },
        { upsert: true, runValidators: true }
      );
    }

    for (const session of sessions) {
      await GameSession.updateOne(
        {
          installationIdHash: session.installationIdHash,
          challengeDate: session.challengeDate,
          mode: session.mode,
        },
        { $set: session },
        { upsert: true, runValidators: true }
      );
    }

    return {
      playersSeeded: players.length,
      puzzlesSeeded: puzzles.length,
      sessionsSeeded: sessions.length,
    };
  } finally {
    if (shouldManageConnection && mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

async function runCli() {
  const serverEnvPath = path.join(ROOT_DIR, 'server', '.env');
  if (fs.existsSync(serverEnvPath)) {
    dotenv.config({ path: serverEnvPath });
  }

  if (process.env.NODE_ENV === 'production') {
    console.error('[seed:dev] Refusing to run development seed when NODE_ENV=production.');
    process.exit(1);
  }

  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    console.error(
      '[seed:dev] Missing MONGODB_URI. Copy server/.env.example to server/.env and set a local/test MONGODB_URI before seeding.'
    );
    process.exit(1);
  }

  const summary = await seedDevData(uri);
  console.log('[seed:dev] Idempotent development seed complete:', summary);
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  runCli().catch((error) => {
    console.error('[seed:dev] Seed failed:', error.message);
    process.exit(1);
  });
}
