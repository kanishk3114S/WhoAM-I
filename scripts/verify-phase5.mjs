import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');
const CLIENT_SRC = path.join(CLIENT_DIR, 'src');
const CLIENT_DIST = path.join(CLIENT_DIR, 'dist');
const NPM_CMD = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const { parseClientApiBaseUrl } = await import(
  pathToFileURL(path.join(CLIENT_SRC, 'config/env.js')).href
);
const { postJson } = await import(
  pathToFileURL(path.join(CLIENT_SRC, 'services/api-client.js')).href
);
const { createRequestId, startDailyGame, submitDailyGuess } = await import(
  pathToFileURL(path.join(CLIENT_SRC, 'services/daily-game.api.js')).href
);
const { ApiError } = await import(
  pathToFileURL(path.join(CLIENT_SRC, 'services/api-error.js')).href
);
const {
  MAX_CACHED_SESSIONS,
  MAX_PENDING_GUESS_LENGTH,
  clearPendingGuess,
  createInMemoryStorageAdapter,
  migrateStorageState,
  readAppStorage,
  writeCachedSession,
  writePendingGuess,
} = await import(
  pathToFileURL(path.join(CLIENT_SRC, 'services/storage.service.js')).href
);
const { getOrCreateInstallationId } = await import(
  pathToFileURL(path.join(CLIENT_SRC, 'services/installation.service.js')).href
);

function logStep(label) {
  console.log(`\n[verify:phase5] ${label}`);
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function verifyConfigAndManifest() {
  logStep('1. Testing client API URL validation and Manifest V3 host/CSP restrictions...');

  assert.throws(() => parseClientApiBaseUrl(''), /not configured/);
  assert.throws(() => parseClientApiBaseUrl('not-a-url'), /invalid/);
  assert.throws(() => parseClientApiBaseUrl('https://user:pass@api.example.com/api/v1'), /credentials/);
  assert.throws(() => parseClientApiBaseUrl('ftp://api.example.com/api/v1'), /http: or https:/);
  assert.throws(() => parseClientApiBaseUrl('http://api.example.com/api/v1'), /must use https:/);

  const localRes = parseClientApiBaseUrl('http://localhost:5000/api/v1/');
  assert.equal(localRes.apiBaseUrl, 'http://localhost:5000/api/v1');
  assert.equal(localRes.apiOrigin, 'http://localhost:5000');

  const loopbackRes = parseClientApiBaseUrl('http://127.0.0.1:5000/api/v1');
  assert.equal(loopbackRes.apiOrigin, 'http://127.0.0.1:5000');

  const prodRes = parseClientApiBaseUrl('https://api.dailycricket.example/api/v1/');
  assert.equal(prodRes.apiBaseUrl, 'https://api.dailycricket.example/api/v1');
  assert.equal(prodRes.apiOrigin, 'https://api.dailycricket.example');

  const manifest = JSON.parse(
    fs.readFileSync(path.join(CLIENT_DIR, 'public/manifest.json'), 'utf8')
  );
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual([...(manifest.permissions || [])].sort(), ['sidePanel', 'storage']);
  assert.deepEqual(manifest.host_permissions, ['http://localhost:5000/*']);
  assert.ok(!manifest.content_scripts || manifest.content_scripts.length === 0);

  const csp = manifest.content_security_policy?.extension_pages || '';
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /connect-src 'self' http:\/\/localhost:5000\b/);
  assert.ok(!csp.includes('*') && !csp.includes('unsafe-inline') && !csp.includes('unsafe-eval'));

  console.log('Config and Manifest V3 security checks passed.');
}

async function verifyApiClient() {
  logStep('2. Testing API client options, timeout abort, content-type, errors, and retry isolation...');

  // Verify request shapes, fetch options, and no automatic retry
  const calls = [];
  const fakeOkFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ status: 'playing', sessionId: 'sess-1' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  };

  const startRes = await startDailyGame(
    { installationId: '11111111-2222-4333-8444-555555555555' },
    {
      baseUrl: 'http://localhost:5000/api/v1',
      postJsonImpl: (p, b, o) => postJson(p, b, { ...o, fetchImpl: fakeOkFetch }),
    }
  );
  assert.equal(startRes.status, 'playing');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://localhost:5000/api/v1/games/daily/start');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');

  const reqId = createRequestId();
  assert.match(reqId, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

  await submitDailyGuess(
    {
      installationId: '11111111-2222-4333-8444-555555555555',
      sessionId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      guess: 'Sample Name',
      requestId: reqId,
    },
    {
      baseUrl: 'http://localhost:5000/api/v1',
      postJsonImpl: (p, b, o) => postJson(p, b, { ...o, fetchImpl: fakeOkFetch }),
    }
  );
  assert.equal(calls[1].url, 'http://localhost:5000/api/v1/games/daily/guess');
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    installationId: '11111111-2222-4333-8444-555555555555',
    sessionId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    guess: 'Sample Name',
    requestId: reqId,
  });

  // Verify timeout abort
  const slowFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  await assert.rejects(
    () =>
      postJson('/games/daily/start', { installationId: 'id' }, {
        baseUrl: 'http://localhost:5000/api/v1',
        timeoutMs: 25,
        fetchImpl: slowFetch,
      }),
    (err) => err instanceof ApiError && err.kind === 'timeout' && err.retryable === true
  );

  // Verify non-JSON response rejection
  await assert.rejects(
    () =>
      postJson('/games/daily/start', { installationId: 'id' }, {
        baseUrl: 'http://localhost:5000/api/v1',
        fetchImpl: async () =>
          new Response('<html>oops</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
      }),
    (err) => err instanceof ApiError && err.code === 'INVALID_CONTENT_TYPE'
  );

  // Verify 429 Retry-After parsing and zero auto-retry
  let rateCalls = 0;
  await assert.rejects(
    () =>
      postJson('/games/daily/guess', {}, {
        baseUrl: 'http://localhost:5000/api/v1',
        fetchImpl: async () => {
          rateCalls += 1;
          return new Response(
            JSON.stringify({
              error: { code: 'RATE_LIMITED', message: 'Slow down', requestId: 'r-1' },
            }),
            {
              status: 429,
              headers: { 'Content-Type': 'application/json', 'Retry-After': '15' },
            }
          );
        },
      }),
    (err) =>
      err instanceof ApiError &&
      err.kind === 'rate_limited' &&
      err.retryAfterSeconds === 15 &&
      err.retryable === true
  );
  assert.equal(rateCalls, 1, 'API client must never retry POST requests automatically');

  console.log('API client checks passed.');
}

async function verifyStorageService() {
  logStep('3. Testing versioned chrome.storage schema, sanitization, bounds, and error resilience...');

  const adapter = createInMemoryStorageAdapter();
  const idRes1 = await getOrCreateInstallationId(adapter);
  const idRes2 = await getOrCreateInstallationId(adapter);
  assert.equal(idRes1.installationId, idRes2.installationId);

  // Migration and forbidden-field stripping
  const migrated = migrateStorageState({
    schemaVersion: 0,
    installationId: idRes1.installationId,
    extraSecretField: 'must-drop',
    dailySessions: {
      '2026-12-02': {
        challengeDate: '2026-12-02',
        sessionId: 'sess-active',
        status: 'playing',
        attemptsUsed: 1,
        unlockedClues: 2,
        clues: [{ order: 1, text: 'Clue 1', difficulty: 'hard', sourceRefs: ['must-drop'] }],
        playerReveal: { canonicalName: 'Should Never Persist While Playing' },
        acceptedAliases: ['must-drop'],
        playerId: 'must-drop',
      },
    },
  });

  assert.equal(migrated.schemaVersion, 1);
  assert.equal(migrated.dailySessions['2026-12-02'].playerReveal, null);
  assert.equal(migrated.dailySessions['2026-12-02'].acceptedAliases, undefined);
  assert.equal(migrated.dailySessions['2026-12-02'].playerId, undefined);
  assert.equal(migrated.dailySessions['2026-12-02'].clues[0].sourceRefs, undefined);

  // Bounded sessions (MAX_CACHED_SESSIONS = 7)
  for (let d = 1; d <= MAX_CACHED_SESSIONS + 3; d += 1) {
    const day = String(d).padStart(2, '0');
    await writeCachedSession(
      {
        challengeDate: `2026-12-${day}`,
        sessionId: `sess-${day}`,
        status: 'playing',
        attemptsUsed: 0,
        attemptsRemaining: 3,
        unlockedClues: 1,
        clues: [{ order: 1, text: `Clue ${day}`, difficulty: 'hard' }],
      },
      adapter
    );
  }
  const readAfterCap = await readAppStorage(adapter);
  assert.equal(
    Object.keys(readAfterCap.state.dailySessions).length,
    MAX_CACHED_SESSIONS
  );

  // Bounded pending guess + clear
  const longGuess = 'x'.repeat(MAX_PENDING_GUESS_LENGTH + 40);
  await writePendingGuess(
    {
      challengeDate: '2026-12-10',
      sessionId: 'sess-10',
      requestId: 'req-12345678',
      guess: longGuess,
    },
    adapter
  );
  const withPending = await readAppStorage(adapter);
  assert.equal(withPending.state.pendingGuess.guess.length, MAX_PENDING_GUESS_LENGTH);

  await clearPendingGuess(adapter);
  const afterClear = await readAppStorage(adapter);
  assert.equal(afterClear.state.pendingGuess, null);

  // Storage failure resilience
  const brokenAdapter = {
    isPersistent: true,
    async get() {
      throw new Error('storage read failed');
    },
    async set() {
      throw new Error('storage quota exceeded');
    },
    async remove() {
      throw new Error('storage remove failed');
    },
  };
  const fallbackId = await getOrCreateInstallationId(brokenAdapter);
  assert.ok(fallbackId.installationId);
  assert.ok(fallbackId.warning);

  console.log('Storage service checks passed.');
}

function verifySourceAndBuildSecurity() {
  logStep('4. Building client bundle and scanning for leakage, mock answers, and reduced motion...');

  const buildRes = spawnSync(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'build'],
    {
      cwd: CLIENT_DIR,
      encoding: 'utf8',
      shell: process.platform === 'win32',
    }
  );
  assert.equal(buildRes.status, 0, 'Client production build failed');

  // Ensure Phase 1 mock files are gone
  for (const mockRel of [
    'client/src/features/today/todayMock.js',
    'client/src/features/archive/archiveMock.js',
    'client/src/features/stats/statsMock.js',
  ]) {
    assert.ok(!fs.existsSync(path.join(ROOT_DIR, mockRel)), `Mock file must be removed: ${mockRel}`);
  }

  const css = fs.readFileSync(path.join(CLIENT_SRC, 'styles/index.css'), 'utf8');
  assert.match(css, /prefers-reduced-motion:\s*reduce/);

  const todayViewSrc = fs.readFileSync(
    path.join(CLIENT_SRC, 'features/today/TodayView.jsx'),
    'utf8'
  );
  assert.match(todayViewSrc, /isCompleted\s*&&\s*session\.playerReveal/);

  const distFiles = walkFiles(CLIENT_DIST);
  assert.equal(distFiles.filter((f) => f.endsWith('.map')).length, 0);

  const players = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'content/players/players.json'), 'utf8')
  );
  const puzzles = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'content/puzzles/puzzles.json'), 'utf8')
  );
  const forbiddenStrings = [
    ...players.map((p) => p.canonicalName.toLowerCase()),
    ...players.flatMap((p) => p.acceptedAliases.map((a) => a.toLowerCase())),
    ...puzzles.flatMap((z) => z.clues.map((c) => c.text.toLowerCase())),
  ];

  for (const file of distFiles) {
    if (!/\.(js|css|html|json)$/i.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8').toLowerCase();
    const rel = path.relative(ROOT_DIR, file);
    for (const s of forbiddenStrings) {
      assert.ok(!text.includes(s), `Curated answer/alias/clue leaked into ${rel}`);
    }
  }

  console.log(`Bundle & source security audit clean (${distFiles.length} dist files).`);
}

async function main() {
  verifyConfigAndManifest();
  await verifyApiClient();
  await verifyStorageService();
  verifySourceAndBuildSecurity();
  console.log('\n[verify:phase5] All Phase 5 automated checks passed.');
}

main().catch((error) => {
  console.error('\n[verify:phase5] FAILED:', error);
  process.exit(1);
});
