import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const requireFromServer = createRequire(pathToFileURL(path.join(SERVER_DIR, 'package.json')));

const express = (await import(pathToFileURL(requireFromServer.resolve('express')).href)).default;
const mongoose = (await import(pathToFileURL(requireFromServer.resolve('mongoose')).href)).default;
const dotenv = requireFromServer('dotenv');

const serverEnvPath = path.join(SERVER_DIR, '.env');
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
}

const { parseEnv } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/config/env.js')).href
);
const { Player } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/Player.js')).href
);
const { DailyPuzzle } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/DailyPuzzle.js')).href
);
const { GameSession, MAX_PROCESSED_REQUESTS } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/GameSession.js')).href
);
const { requestIdMiddleware } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/middleware/request-id.js')).href
);
const { createRateLimiter } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/middleware/rate-limit.js')).href
);
const { errorHandler, notFoundHandler } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/middleware/error-handler.js')).href
);
const { seedDevData } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'scripts/seed-dev.mjs')).href
);

function logStep(label) {
  console.log(`\n[verify:phase2] ${label}`);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : null;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function stopProcessTree(proc) {
  if (!proc || proc.exitCode !== null || proc.killed) return;
  if (process.platform === 'win32' && proc.pid) {
    spawnSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore' });
    return;
  }
  proc.kill('SIGTERM');
  await new Promise((resolve) => setTimeout(resolve, 400));
  if (proc.exitCode === null) proc.kill('SIGKILL');
}

function verifySyntax() {
  logStep('1. Checking server and Phase 2 script JavaScript syntax...');
  const files = [
    'server/src/server.js',
    'server/src/app.js',
    'server/src/config/env.js',
    'server/src/config/db.js',
    'server/src/utils/validation.js',
    'server/src/models/Player.js',
    'server/src/models/DailyPuzzle.js',
    'server/src/models/GameSession.js',
    'server/src/middleware/request-id.js',
    'server/src/middleware/rate-limit.js',
    'server/src/middleware/error-handler.js',
    'server/src/routes/health.routes.js',
    'server/src/controllers/health.controller.js',
    'scripts/seed-dev.mjs',
    'scripts/verify-phase2.mjs',
  ];

  for (const rel of files) {
    const abs = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(abs), `Missing file: ${rel}`);
    const res = spawnSync(process.execPath, ['--check', abs], { encoding: 'utf8' });
    assert.equal(res.status, 0, `Syntax check failed for ${rel}:\n${res.stderr}`);
  }
  console.log(`Syntax OK (${files.length} files).`);
}

function verifyEnvValidation() {
  logStep('2. Testing runtime environment validation and safe defaults...');
  const defaults = parseEnv({});
  assert.equal(defaults.nodeEnv, 'development');
  assert.equal(defaults.port, 5000);
  assert.equal(defaults.challengeTimezone, 'Asia/Kolkata');
  assert.equal(defaults.apiBaseUrl, 'http://localhost:5000');
  assert.equal(defaults.mongodbUri, '');
  assert.deepEqual(defaults.allowedOrigins, []);

  assert.throws(() => parseEnv({ NODE_ENV: 'staging' }), /Invalid NODE_ENV/);
  assert.throws(() => parseEnv({ PORT: '70000' }), /Invalid PORT/);
  assert.throws(() => parseEnv({ PORT: 'abc' }), /Invalid PORT/);
  assert.throws(() => parseEnv({ CHALLENGE_TIMEZONE: 'Mars/Olympus' }), /Invalid CHALLENGE_TIMEZONE/);
  assert.throws(() => parseEnv({ API_BASE_URL: 'ftp://example.com' }), /Invalid API_BASE_URL/);
  assert.throws(() => parseEnv({ CLIENT_EXTENSION_ORIGIN: '*' }), /Wildcard/);
  assert.throws(
    () => parseEnv({ CLIENT_EXTENSION_ORIGIN: 'https://example.com/path' }),
    /must not include a path/
  );
  assert.throws(() => parseEnv({ MONGODB_URI: 'http://localhost:27017/db' }), /Invalid MONGODB_URI/);

  const valid = parseEnv({
    NODE_ENV: 'production',
    PORT: '8080',
    CHALLENGE_TIMEZONE: 'Asia/Kolkata',
    API_BASE_URL: 'https://api.example.invalid/',
    CLIENT_EXTENSION_ORIGIN: 'chrome-extension://abcdefghijklmnop, http://localhost:5173',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/daily-cricket',
  });
  assert.equal(valid.isProduction, true);
  assert.equal(valid.apiBaseUrl, 'https://api.example.invalid');
  assert.equal(valid.allowedOrigins.length, 2);

  console.log('Environment validation passed.');
}

async function verifyModelSchemas() {
  logStep('3. Testing Player, DailyPuzzle, and GameSession schema validation...');

  // --- Player ---
  const validPlayer = new Player({
    playerId: 'player_test_001',
    canonicalName: 'Test Batter',
    normalizedName: 'test batter',
    acceptedAliases: ['T Batter', 'Batter One'],
    country: 'Testland',
    role: 'batter',
    formats: ['Test', 'ODI'],
    debutYear: 2014,
    contentStatus: 'approved',
  });
  await validPlayer.validate();

  await assert.rejects(
    () =>
      new Player({
        playerId: 'bad_id',
        canonicalName: 'Test',
        normalizedName: 'test',
        country: 'Testland',
        role: 'batter',
      }).validate(),
    /playerId/
  );
  await assert.rejects(
    () =>
      new Player({
        playerId: 'player_test_dup',
        canonicalName: 'Test Batter',
        normalizedName: 'test batter',
        acceptedAliases: ['Alias One', 'alias one'],
        country: 'Testland',
        role: 'batter',
      }).validate(),
    /acceptedAliases/
  );
  await assert.rejects(
    () =>
      new Player({
        playerId: 'player_test_enum',
        canonicalName: 'Test Batter',
        normalizedName: 'test batter',
        country: 'Testland',
        role: 'umpire',
        contentStatus: 'published',
      }).validate()
  );

  // --- DailyPuzzle ---
  const makeClues = () => [
    {
      order: 1,
      text: 'Fictional clue number one for schema verification.',
      category: 'test_fixture',
      difficulty: 'hard',
      sourceRefs: [
        { sourceId: 'src_1', url: 'https://example.invalid/1', title: 'Fixture Source 1' },
      ],
    },
    {
      order: 2,
      text: 'Fictional clue number two for schema verification.',
      category: 'test_fixture',
      difficulty: 'medium',
      sourceRefs: [
        { sourceId: 'src_2', url: 'https://example.invalid/2', title: 'Fixture Source 2' },
      ],
    },
    {
      order: 3,
      text: 'Fictional clue number three for schema verification.',
      category: 'test_fixture',
      difficulty: 'easy',
      sourceRefs: [
        { sourceId: 'src_3', url: 'https://example.invalid/3', title: 'Fixture Source 3' },
      ],
    },
  ];

  const validPuzzle = new DailyPuzzle({
    puzzleId: 'puzzle_test_001',
    challengeDate: '2099-01-01',
    playerId: 'player_test_001',
    clues: makeClues(),
    status: 'published',
    review: { approvedBy: 'editor_test', approvedAt: new Date() },
    publishedAt: new Date(),
  });
  await validPuzzle.validate();
  assert.equal(validPuzzle.timezone, 'Asia/Kolkata');

  // Invalid calendar date (Feb 30)
  await assert.rejects(
    () =>
      new DailyPuzzle({
        puzzleId: 'puzzle_bad_date',
        challengeDate: '2026-02-30',
        playerId: 'player_test_001',
        clues: makeClues(),
      }).validate(),
    /challengeDate/
  );

  // Wrong clue count (2 clues)
  await assert.rejects(
    () =>
      new DailyPuzzle({
        puzzleId: 'puzzle_two_clues',
        challengeDate: '2099-01-02',
        playerId: 'player_test_001',
        clues: makeClues().slice(0, 2),
      }).validate(),
    /clues/
  );

  // Duplicate clue order [1, 1, 2]
  const dupOrderClues = makeClues();
  dupOrderClues[2].order = 1;
  await assert.rejects(
    () =>
      new DailyPuzzle({
        puzzleId: 'puzzle_dup_order',
        challengeDate: '2099-01-03',
        playerId: 'player_test_001',
        clues: dupOrderClues,
      }).validate(),
    /clues/
  );

  // Missing sourceRefs / non-https URL
  const badUrlClues = makeClues();
  badUrlClues[0].sourceRefs[0].url = 'http://insecure.example.invalid/1';
  await assert.rejects(
    () =>
      new DailyPuzzle({
        puzzleId: 'puzzle_bad_url',
        challengeDate: '2099-01-04',
        playerId: 'player_test_001',
        clues: badUrlClues,
      }).validate()
  );

  // Published without approval metadata must fail
  await assert.rejects(
    () =>
      new DailyPuzzle({
        puzzleId: 'puzzle_unapproved_pub',
        challengeDate: '2099-01-05',
        playerId: 'player_test_001',
        clues: makeClues(),
        status: 'published',
      }).validate(),
    /approvedBy|publishedAt/
  );

  // --- GameSession ---
  const sha256Hash = crypto.createHash('sha256').update('install-1').digest('hex');
  const validSession = new GameSession({
    installationIdHash: sha256Hash,
    challengeDate: '2099-01-01',
    mode: 'daily',
    attemptsUsed: 1,
    normalizedGuesses: ['first guess'],
    status: 'playing',
    unlockedClues: 2,
    processedRequests: [{ requestId: 'req_12345678', responseCode: 'INCORRECT_GUESS' }],
  });
  await validSession.validate();
  assert.ok(validSession.sessionId.length >= 16);

  // Raw installation ID instead of SHA-256 hash
  await assert.rejects(
    () =>
      new GameSession({
        installationIdHash: 'raw-client-uuid-not-hashed',
        challengeDate: '2099-01-01',
      }).validate(),
    /installationIdHash/
  );

  // Duplicate normalized guesses
  await assert.rejects(
    () =>
      new GameSession({
        installationIdHash: sha256Hash,
        challengeDate: '2099-01-01',
        normalizedGuesses: ['same guess', 'SAME GUESS'],
      }).validate(),
    /normalizedGuesses/
  );

  // Exceeding processedRequests bound
  const tooManyReqs = Array.from({ length: MAX_PROCESSED_REQUESTS + 1 }, (_, i) => ({
    requestId: `req_overflow_${String(i).padStart(4, '0')}`,
    responseCode: 'OK',
  }));
  await assert.rejects(
    () =>
      new GameSession({
        installationIdHash: sha256Hash,
        challengeDate: '2099-01-01',
        processedRequests: tooManyReqs,
      }).validate(),
    /processedRequests/
  );

  console.log('Model validation tests passed.');
}

async function verifyServerEndpointsAndMiddleware() {
  logStep('4. Testing Express /health, /health/ready (503), request ID, and error format...');
  const port = await getFreePort();
  const logs = [];
  const proc = spawn(process.execPath, ['src/server.js'], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(port),
      MONGODB_URI: '',
      CHALLENGE_TIMEZONE: 'Asia/Kolkata',
      CLIENT_EXTENSION_ORIGIN: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (d) => logs.push(d.toString()));
  proc.stderr.on('data', (d) => logs.push(d.toString()));

  try {
    let healthRes = null;
    const deadline = Date.now() + 10000;
    const baseUrl = `http://127.0.0.1:${port}`;
    while (Date.now() < deadline) {
      if (proc.exitCode !== null) {
        throw new Error(`Server exited early (${proc.exitCode}):\n${logs.join('')}`);
      }
      try {
        healthRes = await fetch(`${baseUrl}/health`, {
          headers: { 'X-Request-Id': 'verify-req-0001' },
        });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    assert.ok(healthRes, 'Timed out waiting for server /health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-request-id'), 'verify-req-0001');
    const healthJson = await healthRes.json();
    assert.equal(healthJson.database, 'not_configured');
    assert.equal(healthJson.requestId, 'verify-req-0001');

    // Invalid X-Request-Id must be replaced cleanly
    const readyRes = await fetch(`${baseUrl}/health/ready`, {
      headers: { 'X-Request-Id': 'bad space <script>' },
    });
    assert.equal(readyRes.status, 503);
    const returnedReqId = readyRes.headers.get('x-request-id');
    assert.ok(returnedReqId && returnedReqId !== 'bad space <script>');
    const readyJson = await readyRes.json();
    assert.equal(readyJson.success, false);
    assert.equal(readyJson.database, 'not_configured');
    assert.equal(readyJson.error?.code, 'DATABASE_NOT_READY');
    assert.equal(readyJson.error?.requestId, returnedReqId);
    assert.ok(!JSON.stringify(readyJson).includes('mongodb'));

    // 404 structured PRD error
    const notFoundRes = await fetch(`${baseUrl}/api/nonexistent`);
    assert.equal(notFoundRes.status, 404);
    const notFoundJson = await notFoundRes.json();
    assert.equal(notFoundJson.error?.code, 'NOT_FOUND');
    assert.ok(notFoundJson.error?.requestId);
  } finally {
    await stopProcessTree(proc);
  }

  // Isolated test-only Express app for rate limiter & 5xx safe error handler
  logStep('5. Testing rate-limiter (429 + Retry-After) and safe 5xx error handler...');
  const testApp = express();
  testApp.set('trust proxy', false);
  testApp.use(requestIdMiddleware);
  testApp.use('/limited', createRateLimiter({ windowMs: 60_000, maxRequests: 2, maxEntries: 50 }));
  testApp.get('/limited', (_req, res) => res.json({ ok: true }));
  testApp.get('/boom', () => {
    throw new Error('mongodb+srv://secret:password@cluster.example/db internal detail');
  });
  testApp.use(notFoundHandler);
  testApp.use(errorHandler);

  const testPort = await getFreePort();
  const testServer = await new Promise((resolve) => {
    const s = testApp.listen(testPort, '127.0.0.1', () => resolve(s));
  });

  try {
    const testBase = `http://127.0.0.1:${testPort}`;
    const r1 = await fetch(`${testBase}/limited`);
    const r2 = await fetch(`${testBase}/limited`);
    const r3 = await fetch(`${testBase}/limited`);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
    assert.ok(Number(r3.headers.get('retry-after')) >= 1);
    const r3Json = await r3.json();
    assert.equal(r3Json.error?.code, 'RATE_LIMITED');
    assert.ok(r3Json.error?.requestId);

    const boomRes = await fetch(`${testBase}/boom`);
    assert.equal(boomRes.status, 500);
    const boomText = await boomRes.text();
    assert.ok(!boomText.includes('secret'), '5xx response must never leak internal error details');
    assert.ok(!boomText.includes('mongodb+srv'), '5xx response must never leak DB URI');
    const boomJson = JSON.parse(boomText);
    assert.equal(boomJson.error?.code, 'INTERNAL_ERROR');
    assert.ok(boomJson.error?.requestId);
  } finally {
    await new Promise((resolve) => testServer.close(resolve));
  }

  console.log('Express endpoints, rate limiter, and safe error handler passed.');
}

function verifySeedFailsSafelyWithoutUri() {
  logStep('6. Testing seed-dev.mjs fails safely and clearly without MONGODB_URI...');
  const cleanEnv = { ...process.env, MONGODB_URI: '' };
  const res = spawnSync(process.execPath, [path.join(ROOT_DIR, 'scripts/seed-dev.mjs')], {
    cwd: ROOT_DIR,
    env: cleanEnv,
    encoding: 'utf8',
  });
  assert.notEqual(res.status, 0, 'seed-dev.mjs must exit non-zero when MONGODB_URI is empty');
  assert.match(res.stderr, /Missing MONGODB_URI/i);
  console.log('Seed failure guard passed.');
}

async function verifyOptInMongoIntegration() {
  const baseUri = process.env.MONGODB_URI?.trim();
  if (!baseUri) {
    logStep('7. MongoDB integration verification (opt-in)...');
    console.log(
      '[verify:phase2] SKIPPED (pending): MONGODB_URI is not configured. Supply a local/test MONGODB_URI to run index and idempotent-seed integration checks.'
    );
    return;
  }

  logStep('7. Running opt-in MongoDB integration checks against a temporary verification database...');
  const tempDbName = `daily_cricket_verify_${crypto.randomBytes(4).toString('hex')}`;
  const parsed = new URL(baseUri);
  parsed.pathname = `/${tempDbName}`;
  const tempUri = parsed.toString();

  await mongoose.connect(tempUri, { serverSelectionTimeoutMS: 5000 });
  try {
    await Promise.all([
      Player.syncIndexes(),
      DailyPuzzle.syncIndexes(),
      GameSession.syncIndexes(),
    ]);

    // Idempotent seed twice
    await seedDevData(tempUri);
    await seedDevData(tempUri);
    const playerCount = await Player.countDocuments();
    const puzzleCount = await DailyPuzzle.countDocuments();
    const sessionCount = await GameSession.countDocuments();
    assert.equal(playerCount, 2, 'Expected 2 seeded players after two idempotent runs');
    assert.equal(puzzleCount, 1, 'Expected 1 seeded puzzle after two idempotent runs');
    assert.equal(sessionCount, 1, 'Expected 1 seeded session after two idempotent runs');

    // Unique challengeDate index check
    const existingPuzzle = await DailyPuzzle.findOne({ puzzleId: 'puzzle_test_2099_01_01' }).lean();
    await assert.rejects(
      () =>
        DailyPuzzle.create({
          ...existingPuzzle,
          _id: undefined,
          puzzleId: 'puzzle_test_duplicate_date',
        }),
      (err) => err?.code === 11000
    );

    // Unique { installationIdHash, challengeDate, mode } index check
    const existingSession = await GameSession.findOne({
      sessionId: 'session_test_daily_2099_01_01',
    }).lean();
    await assert.rejects(
      () =>
        GameSession.create({
          ...existingSession,
          _id: undefined,
          sessionId: 'session_test_duplicate_compound',
        }),
      (err) => err?.code === 11000
    );

    console.log(`MongoDB integration checks passed (temp DB "${tempDbName}").`);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

async function main() {
  verifySyntax();
  verifyEnvValidation();
  await verifyModelSchemas();
  await verifyServerEndpointsAndMiddleware();
  verifySeedFailsSafelyWithoutUri();
  await verifyOptInMongoIntegration();
  console.log('\n[verify:phase2] Phase 2 verification completed.');
}

main().catch((error) => {
  console.error('\n[verify:phase2] FAILED:', error);
  process.exit(1);
});
