import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

const dotenv = requireFromServer('dotenv');
const mongoose = (await import(pathToFileURL(requireFromServer.resolve('mongoose')).href)).default;

const serverEnvPath = path.join(SERVER_DIR, '.env');
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
}

const { createApp } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/app.js')).href
);
const { createRateLimiter } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/middleware/rate-limit.js')).href
);
const { getChallengeDate } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/services/challenge-date.service.js')).href
);
const { normalizeGuess } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/utils/normalize-guess.js')).href
);
const {
  validateGuessDailyBody,
  validateStartDailyBody,
} = await import(pathToFileURL(path.join(ROOT_DIR, 'server/src/validators/game.validator.js')).href);
const { GameSession, MAX_PROCESSED_REQUESTS } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/GameSession.js')).href
);
const { importReviewedContent, REQUIRED_IMPORT_CONFIRM } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'scripts/import-content.mjs')).href
);

function logStep(label) {
  console.log(`\n[verify:phase4] ${label}`);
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

async function postJson(baseUrl, routePath, body, headers = {}) {
  const res = await fetch(`${baseUrl}${routePath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response (${res.status}) from ${routePath}: ${text}`);
  }
  return { status: res.status, headers: res.headers, json };
}

const FORBIDDEN_ACTIVE_KEYS = new Set([
  '_id',
  '__v',
  'createdAt',
  'updatedAt',
  'installationIdHash',
  'playerId',
  'canonicalName',
  'normalizedName',
  'acceptedAliases',
  'sourceRefs',
  'review',
  'approvedBy',
  'approvedAt',
  'publishedAt',
  'profileSummary',
  'country',
  'role',
  'processedRequests',
  'normalizedGuesses',
]);

function assertNoActiveLeakage(payload, player, hiddenClueTexts) {
  const forbiddenTerms = [
    player.canonicalName,
    player.normalizedName,
    player.playerId,
    ...(player.acceptedAliases || []),
  ]
    .map((t) => normalizeGuess(t))
    .filter(Boolean);

  function walk(node, keyPath) {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) {
      node.forEach((item, idx) => walk(item, `${keyPath}[${idx}]`));
      return;
    }
    if (typeof node === 'object') {
      for (const [key, val] of Object.entries(node)) {
        assert.ok(
          !FORBIDDEN_ACTIVE_KEYS.has(key),
          `Forbidden key "${key}" leaked in active payload at ${keyPath}.${key}`
        );
        walk(val, `${keyPath}.${key}`);
      }
      return;
    }
    if (typeof node === 'string') {
      const normVal = normalizeGuess(node);
      for (const term of forbiddenTerms) {
        assert.ok(
          !normVal.includes(term),
          `Forbidden answer/identity term leaked in active payload string at ${keyPath}`
        );
      }
      for (const hidden of hiddenClueTexts) {
        assert.ok(
          !node.includes(hidden),
          `Hidden clue text leaked in active payload at ${keyPath}`
        );
      }
    }
  }

  walk(payload, 'root');
}

function assertCompletedSafeReveal(payload) {
  assert.ok(payload.playerReveal && typeof payload.playerReveal === 'object');
  assert.deepEqual(
    Object.keys(payload.playerReveal).sort(),
    ['canonicalName', 'country', 'profileSummary', 'role']
  );
  const forbiddenCompletedKeys = [
    '_id',
    '__v',
    'playerId',
    'acceptedAliases',
    'normalizedName',
    'sourceRefs',
    'review',
    'installationIdHash',
  ];
  const serialized = JSON.stringify(payload);
  for (const key of forbiddenCompletedKeys) {
    assert.ok(!serialized.includes(`"${key}"`), `Forbidden key "${key}" in completed response`);
  }
}

function verifySyntax() {
  logStep('1. Checking syntax of all Phase 4 server and script files...');
  const files = [
    'server/src/app.js',
    'server/src/models/GameSession.js',
    'server/src/middleware/error-handler.js',
    'server/src/middleware/require-db.js',
    'server/src/services/challenge-date.service.js',
    'server/src/utils/normalize-guess.js',
    'server/src/validators/game.validator.js',
    'server/src/dtos/daily-game.dto.js',
    'server/src/services/game.service.js',
    'server/src/controllers/game.controller.js',
    'server/src/routes/game.routes.js',
    'scripts/verify-phase4.mjs',
  ];
  for (const rel of files) {
    const res = spawnSync(process.execPath, ['--check', path.join(ROOT_DIR, rel)], {
      encoding: 'utf8',
    });
    assert.equal(res.status, 0, `Syntax error in ${rel}:\n${res.stderr}`);
  }
  console.log(`Syntax OK (${files.length} files).`);
}

function verifyDateAuthorityAndValidators() {
  logStep('2. Testing Asia/Kolkata date boundary, guess normalization, and input validators...');
  // 18:29:59.999Z === 23:59:59.999 IST
  assert.equal(
    getChallengeDate(new Date('2026-12-01T18:29:59.999Z'), 'Asia/Kolkata'),
    '2026-12-01'
  );
  // 18:30:00.000Z === 00:00:00.000 IST (next day)
  assert.equal(
    getChallengeDate(new Date('2026-12-01T18:30:00.000Z'), 'Asia/Kolkata'),
    '2026-12-02'
  );
  // UTC rollover protection: 18:30Z on Dec 2 is Dec 3 in IST
  assert.equal(
    getChallengeDate(new Date('2026-12-02T18:30:00.000Z'), 'Asia/Kolkata'),
    '2026-12-03'
  );

  assert.equal(normalizeGuess("  M.S.   Dhoni  "), 'm s dhoni');
  assert.equal(normalizeGuess("Kevin O’Brien"), "kevin o'brien");
  assert.equal(normalizeGuess("Éllyse   Pérry"), 'ellyse perry');

  assert.throws(() => validateStartDailyBody(null), /JSON object/);
  assert.throws(() => validateStartDailyBody({ installationId: 'not-a-uuid' }), /UUID/);
  assert.throws(
    () =>
      validateGuessDailyBody({
        installationId: crypto.randomUUID(),
        sessionId: crypto.randomUUID(),
        requestId: 'req-12345678',
        guess: '   ',
      }),
    (e) => e.code === 'EMPTY_GUESS'
  );
  assert.throws(
    () =>
      validateGuessDailyBody({
        installationId: crypto.randomUUID(),
        sessionId: crypto.randomUUID(),
        requestId: 'req-12345678',
        guess: 'x'.repeat(121),
      }),
    (e) => e.code === 'VALIDATION_ERROR'
  );

  console.log('Date authority, normalization, and validators passed.');
}

async function verifyDatabaseNotReadyGuard() {
  logStep('3. Testing DATABASE_NOT_READY (503) when MongoDB is disconnected...');
  assert.equal(mongoose.connection.readyState, 0);
  const app = createApp();
  const port = await getFreePort();
  const server = await new Promise((resolve) => {
    const s = app.listen(port, '127.0.0.1', () => resolve(s));
  });
  try {
    const baseUrl = `http://127.0.0.1:${port}`;
    const res = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: crypto.randomUUID(),
    });
    assert.equal(res.status, 503);
    assert.equal(res.json.error?.code, 'DATABASE_NOT_READY');
    assert.ok(res.headers.get('x-request-id'));
    assert.equal(res.json.error?.requestId, res.headers.get('x-request-id'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  console.log('DATABASE_NOT_READY guard passed.');
}

async function verifyFullGameFlowWithTempDb() {
  const baseUri = process.env.MONGODB_URI?.trim() || '';
  if (!baseUri) {
    throw new Error('MONGODB_URI is required in server/.env to run Phase 4 integration tests.');
  }

  logStep('4. Preparing isolated temporary MongoDB database for Phase 4 integration tests...');
  const tempDbName = `daily_cricket_phase4_verify_${crypto.randomBytes(4).toString('hex')}`;
  const parsed = new URL(baseUri);
  parsed.pathname = `/${tempDbName}`;
  const tempUri = parsed.toString();

  const playersFixture = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'content/players/players.json'), 'utf8')
  );
  const puzzlesFixture = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'content/puzzles/puzzles.json'), 'utf8')
  );
  const targetPuzzle = puzzlesFixture.find((p) => p.challengeDate === '2026-12-02');
  const targetPlayer = playersFixture.find((p) => p.playerId === targetPuzzle.playerId);
  assert.ok(targetPuzzle && targetPlayer, 'Fixture for 2026-12-02 must exist');

  const clue2Text = targetPuzzle.clues.find((c) => c.order === 2).text;
  const clue3Text = targetPuzzle.clues.find((c) => c.order === 3).text;

  let currentClock = new Date('2026-12-02T10:00:00+05:30');
  let httpServer = null;

  await mongoose.connect(tempUri, { serverSelectionTimeoutMS: 5000 });
  try {
    await importReviewedContent({
      uri: tempUri,
      confirm: REQUIRED_IMPORT_CONFIRM,
      nodeEnv: 'development',
      silent: true,
    });
    await GameSession.syncIndexes();

    const app = createApp({ nowProvider: () => currentClock });
    const port = await getFreePort();
    httpServer = await new Promise((resolve) => {
      const s = app.listen(port, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${port}`;

    logStep('5. Testing daily session start, restore, multi-install parity, and missing schedule...');
    const installA = crypto.randomUUID();
    const installB = crypto.randomUUID();

    const startA1 = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installA,
    });
    assert.equal(startA1.status, 200);
    assert.ok(startA1.headers.get('x-request-id'));
    assert.ok(startA1.headers.get('ratelimit-limit'));
    assert.equal(startA1.json.challengeDate, '2026-12-02');
    assert.equal(startA1.json.timezone, 'Asia/Kolkata');
    assert.equal(startA1.json.status, 'playing');
    assert.equal(startA1.json.attemptsUsed, 0);
    assert.equal(startA1.json.attemptsRemaining, 3);
    assert.equal(startA1.json.unlockedClues, 1);
    assert.equal(startA1.json.clues.length, 1);
    assert.equal(startA1.json.playerReveal, null);
    assertNoActiveLeakage(startA1.json, targetPlayer, [clue2Text, clue3Text]);

    const startA2 = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installA,
    });
    assert.equal(startA2.json.sessionId, startA1.json.sessionId);

    const startB = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installB,
    });
    assert.equal(startB.status, 200);
    assert.equal(startB.json.puzzleId, startA1.json.puzzleId);
    assert.notEqual(startB.json.sessionId, startA1.json.sessionId);

    // Unscheduled date check (2026-12-31 has no puzzle)
    currentClock = new Date('2026-12-31T10:00:00+05:30');
    const unscheduledRes = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: crypto.randomUUID(),
    });
    assert.equal(unscheduledRes.status, 503);
    assert.equal(unscheduledRes.json.error?.code, 'PUZZLE_UNAVAILABLE');
    const unscheduledSessions = await GameSession.countDocuments({ challengeDate: '2026-12-31' });
    assert.equal(unscheduledSessions, 0);
    currentClock = new Date('2026-12-02T10:00:00+05:30');

    logStep('6. Testing attempt 1/2/3 wins, alias matching, wrong clues, loss, duplicate, and guards...');
    // Attempt 1 win via normalized alias
    const installC = crypto.randomUUID();
    const startC = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installC,
    });
    const aliasWithPunct = `  ${targetPlayer.acceptedAliases[0]}. `;
    const win1 = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installC,
      sessionId: startC.json.sessionId,
      guess: aliasWithPunct,
      requestId: crypto.randomUUID(),
    });
    assert.equal(win1.status, 200);
    assert.equal(win1.json.correct, true);
    assert.equal(win1.json.status, 'won');
    assert.equal(win1.json.attemptsUsed, 1);
    assert.equal(win1.json.attemptsRemaining, 2);
    assert.equal(win1.json.clues.length, 3);
    assertCompletedSafeReveal(win1.json);

    // Completed start restore
    const restoreC = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installC,
    });
    assert.equal(restoreC.json.status, 'won');
    assert.equal(restoreC.json.clues.length, 3);
    assertCompletedSafeReveal(restoreC.json);

    // Guess after completion rejected
    const afterWinC = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installC,
      sessionId: startC.json.sessionId,
      guess: 'Another Player Name',
      requestId: crypto.randomUUID(),
    });
    assert.equal(afterWinC.status, 409);
    assert.equal(afterWinC.json.error?.code, 'SESSION_COMPLETED');

    // Win on attempt 2
    const installD = crypto.randomUUID();
    const startD = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installD,
    });
    const dWrong1 = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installD,
      sessionId: startD.json.sessionId,
      guess: 'Incorrect Candidate One',
      requestId: crypto.randomUUID(),
    });
    assert.equal(dWrong1.status, 200);
    assert.equal(dWrong1.json.correct, false);
    assert.equal(dWrong1.json.status, 'playing');
    assert.equal(dWrong1.json.attemptsUsed, 1);
    assert.equal(dWrong1.json.unlockedClues, 2);
    assert.equal(dWrong1.json.newlyUnlockedClue?.order, 2);
    assert.equal(dWrong1.json.playerReveal, null);
    assertNoActiveLeakage(dWrong1.json, targetPlayer, [clue3Text]);

    const dWin2 = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installD,
      sessionId: startD.json.sessionId,
      guess: targetPlayer.canonicalName,
      requestId: crypto.randomUUID(),
    });
    assert.equal(dWin2.status, 200);
    assert.equal(dWin2.json.correct, true);
    assert.equal(dWin2.json.status, 'won');
    assert.equal(dWin2.json.attemptsUsed, 2);
    assert.equal(dWin2.json.attemptsRemaining, 1);
    assertCompletedSafeReveal(dWin2.json);

    // Win on attempt 3
    const installE = crypto.randomUUID();
    const startE = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installE,
    });
    await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installE,
      sessionId: startE.json.sessionId,
      guess: 'Wrong Candidate Alpha',
      requestId: crypto.randomUUID(),
    });
    const eWrong2 = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installE,
      sessionId: startE.json.sessionId,
      guess: 'Wrong Candidate Beta',
      requestId: crypto.randomUUID(),
    });
    assert.equal(eWrong2.status, 200);
    assert.equal(eWrong2.json.unlockedClues, 3);
    assert.equal(eWrong2.json.newlyUnlockedClue?.order, 3);
    assertNoActiveLeakage(eWrong2.json, targetPlayer, []);

    const eWin3 = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installE,
      sessionId: startE.json.sessionId,
      guess: targetPlayer.canonicalName.toUpperCase(),
      requestId: crypto.randomUUID(),
    });
    assert.equal(eWin3.status, 200);
    assert.equal(eWin3.json.status, 'won');
    assert.equal(eWin3.json.attemptsUsed, 3);
    assert.equal(eWin3.json.attemptsRemaining, 0);

    // Loss on attempt 3 + duplicate + empty + mismatched installationId
    const installF = crypto.randomUUID();
    const startF = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installF,
    });
    await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installF,
      sessionId: startF.json.sessionId,
      guess: 'Wrong First Try',
      requestId: crypto.randomUUID(),
    });
    const dupF = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installF,
      sessionId: startF.json.sessionId,
      guess: '  wrong   first try ',
      requestId: crypto.randomUUID(),
    });
    assert.equal(dupF.status, 409);
    assert.equal(dupF.json.error?.code, 'DUPLICATE_GUESS');

    const emptyF = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installF,
      sessionId: startF.json.sessionId,
      guess: '   ',
      requestId: crypto.randomUUID(),
    });
    assert.equal(emptyF.status, 400);
    assert.equal(emptyF.json.error?.code, 'EMPTY_GUESS');

    const wrongInstallF = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: crypto.randomUUID(),
      sessionId: startF.json.sessionId,
      guess: 'Another Wrong Name',
      requestId: crypto.randomUUID(),
    });
    assert.equal(wrongInstallF.status, 404);
    assert.equal(wrongInstallF.json.error?.code, 'SESSION_NOT_FOUND');

    await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installF,
      sessionId: startF.json.sessionId,
      guess: 'Wrong Second Try',
      requestId: crypto.randomUUID(),
    });
    const fLost3 = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installF,
      sessionId: startF.json.sessionId,
      guess: 'Wrong Third Try',
      requestId: crypto.randomUUID(),
    });
    assert.equal(fLost3.status, 200);
    assert.equal(fLost3.json.correct, false);
    assert.equal(fLost3.json.status, 'lost');
    assert.equal(fLost3.json.attemptsUsed, 3);
    assert.equal(fLost3.json.attemptsRemaining, 0);
    assert.equal(fLost3.json.clues.length, 3);
    assertCompletedSafeReveal(fLost3.json);

    logStep('7. Testing idempotency replay, conflict, and parallel concurrency...');
    const installG = crypto.randomUUID();
    const startG = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installG,
    });
    const reqG1 = crypto.randomUUID();
    const gFirst = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installG,
      sessionId: startG.json.sessionId,
      guess: 'Idempotent Wrong Name',
      requestId: reqG1,
    });
    assert.equal(gFirst.status, 200);
    assert.equal(gFirst.json.attemptsUsed, 1);

    const gRetry = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installG,
      sessionId: startG.json.sessionId,
      guess: '  idempotent   wrong name ',
      requestId: reqG1,
    });
    assert.equal(gRetry.status, 200);
    assert.deepEqual(gRetry.json, gFirst.json);

    const gConflict = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installG,
      sessionId: startG.json.sessionId,
      guess: 'Different Guess Same Req',
      requestId: reqG1,
    });
    assert.equal(gConflict.status, 409);
    assert.equal(gConflict.json.error?.code, 'IDEMPOTENCY_CONFLICT');

    // Parallel identical requests must consume exactly 1 attempt
    const installH = crypto.randomUUID();
    const startH = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installH,
    });
    const reqH1 = crypto.randomUUID();
    const parallelSame = await Promise.all([
      postJson(baseUrl, '/api/v1/games/daily/guess', {
        installationId: installH,
        sessionId: startH.json.sessionId,
        guess: 'Parallel Same Guess',
        requestId: reqH1,
      }),
      postJson(baseUrl, '/api/v1/games/daily/guess', {
        installationId: installH,
        sessionId: startH.json.sessionId,
        guess: 'Parallel Same Guess',
        requestId: reqH1,
      }),
      postJson(baseUrl, '/api/v1/games/daily/guess', {
        installationId: installH,
        sessionId: startH.json.sessionId,
        guess: 'Parallel Same Guess',
        requestId: reqH1,
      }),
    ]);
    for (const r of parallelSame) {
      assert.equal(r.status, 200);
      assert.equal(r.json.attemptsUsed, 1);
    }
    const dbSessionH = await GameSession.findOne({ sessionId: startH.json.sessionId }).lean();
    assert.equal(dbSessionH.attemptsUsed, 1);
    assert.equal(dbSessionH.processedRequests.length, 1);

    // Parallel distinct guesses must never exceed 3 attempts
    const installI = crypto.randomUUID();
    const startI = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installI,
    });
    await Promise.all(
      ['One', 'Two', 'Three', 'Four', 'Five'].map((suffix) =>
        postJson(baseUrl, '/api/v1/games/daily/guess', {
          installationId: installI,
          sessionId: startI.json.sessionId,
          guess: `Parallel Distinct ${suffix}`,
          requestId: crypto.randomUUID(),
        })
      )
    );
    const dbSessionI = await GameSession.findOne({ sessionId: startI.json.sessionId }).lean();
    assert.equal(dbSessionI.attemptsUsed, 3);
    assert.equal(dbSessionI.status, 'lost');
    assert.equal(dbSessionI.normalizedGuesses.length, 3);
    assert.ok(dbSessionI.processedRequests.length <= MAX_PROCESSED_REQUESTS);

    logStep('8. Testing active session expiration at Asia/Kolkata midnight boundary & CORS...');
    const installJ = crypto.randomUUID();
    const startJ = await postJson(baseUrl, '/api/v1/games/daily/start', {
      installationId: installJ,
    });
    currentClock = new Date('2026-12-03T00:05:00+05:30');
    const expiredGuess = await postJson(baseUrl, '/api/v1/games/daily/guess', {
      installationId: installJ,
      sessionId: startJ.json.sessionId,
      guess: 'Late Night Guess',
      requestId: crypto.randomUUID(),
    });
    assert.equal(expiredGuess.status, 409);
    assert.equal(expiredGuess.json.error?.code, 'SESSION_EXPIRED');
    const dbSessionJ = await GameSession.findOne({ sessionId: startJ.json.sessionId }).lean();
    assert.equal(dbSessionJ.status, 'expired');
    assert.equal(dbSessionJ.attemptsUsed, 0);

    // Untrusted CORS origin rejected
    const corsReject = await postJson(
      baseUrl,
      '/api/v1/games/daily/start',
      { installationId: crypto.randomUUID() },
      { Origin: 'https://untrusted.example' }
    );
    assert.equal(corsReject.status, 403);
    assert.equal(corsReject.json.error?.code, 'CORS_FORBIDDEN');

    // /api rate limiting enforced on game routes
    const tightApp = createApp({
      nowProvider: () => new Date('2026-12-02T10:00:00+05:30'),
      rateLimiter: createRateLimiter({ windowMs: 60_000, maxRequests: 2, maxEntries: 50 }),
    });
    const tightPort = await getFreePort();
    const tightServer = await new Promise((resolve) => {
      const s = tightApp.listen(tightPort, '127.0.0.1', () => resolve(s));
    });
    try {
      const tightBase = `http://127.0.0.1:${tightPort}`;
      const rl1 = await postJson(tightBase, '/api/v1/games/daily/start', {
        installationId: crypto.randomUUID(),
      });
      const rl2 = await postJson(tightBase, '/api/v1/games/daily/start', {
        installationId: crypto.randomUUID(),
      });
      const rl3 = await postJson(tightBase, '/api/v1/games/daily/start', {
        installationId: crypto.randomUUID(),
      });
      assert.equal(rl1.status, 200);
      assert.equal(rl2.status, 200);
      assert.equal(rl3.status, 429);
      assert.equal(rl3.json.error?.code, 'RATE_LIMITED');
      assert.ok(Number(rl3.headers.get('retry-after')) >= 1);
    } finally {
      await new Promise((resolve) => tightServer.close(resolve));
    }

    console.log('All Phase 4 integration, concurrency, idempotency, and security checks passed.');
  } finally {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

async function main() {
  verifySyntax();
  verifyDateAuthorityAndValidators();
  await verifyDatabaseNotReadyGuard();
  await verifyFullGameFlowWithTempDb();
  console.log('\n[verify:phase4] All Phase 4 verification checks passed.');
}

main().catch((error) => {
  console.error('\n[verify:phase4] FAILED:', error);
  process.exit(1);
});
