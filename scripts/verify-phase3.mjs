import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');
const requireFromServer = createRequire(pathToFileURL(path.join(SERVER_DIR, 'package.json')));

const dotenv = requireFromServer('dotenv');
const mongoose = (await import(pathToFileURL(requireFromServer.resolve('mongoose')).href)).default;

const serverEnvPath = path.join(SERVER_DIR, '.env');
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
}

const { validateContent } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'scripts/validate-content.mjs')).href
);
const { validateSchedule } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'scripts/validate-schedule.mjs')).href
);
const { importReviewedContent, REQUIRED_IMPORT_CONFIRM } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'scripts/import-content.mjs')).href
);
const { Player } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/Player.js')).href
);
const { DailyPuzzle } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'server/src/models/DailyPuzzle.js')).href
);

function logStep(label) {
  console.log(`\n[verify:phase3] ${label}`);
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

function verifySyntax() {
  logStep('1. Checking syntax of Phase 3 provider and scripts...');
  const files = [
    'server/src/services/providers/cricketdata.provider.js',
    'server/src/services/providers/sportmonks.provider.js',
    'scripts/validate-content.mjs',
    'scripts/validate-schedule.mjs',
    'scripts/import-content.mjs',
    'scripts/research-cricketdata.mjs',
    'scripts/research-sportmonks.mjs',
    'scripts/verify-phase3.mjs',
  ];
  for (const rel of files) {
    const res = spawnSync(process.execPath, ['--check', path.join(ROOT_DIR, rel)], {
      encoding: 'utf8',
    });
    assert.equal(res.status, 0, `Syntax error in ${rel}:\n${res.stderr}`);
  }
  console.log(`Syntax OK (${files.length} files).`);
}

function verifyCuratedContentAndSchedule() {
  logStep('2. Running deterministic content and schedule validation...');
  const { players, sources, puzzles, summary } = validateContent({ silent: true });
  const scheduleSummary = validateSchedule({ silent: true });

  assert.equal(summary.players, 30, 'Expected exactly 30 approved players');
  assert.equal(summary.puzzles, 30, 'Expected exactly 30 published puzzles');
  assert.equal(summary.clues, 90, 'Expected exactly 90 clues (3 per puzzle)');
  assert.ok(sources.length >= 30, 'Expected at least 30 verified sources');
  assert.equal(scheduleSummary.range, '2026-12-01..2026-12-30');
  assert.equal(scheduleSummary.uniquePlayers, 30);

  console.log('Content & schedule verified:', {
    players: players.length,
    sources: sources.length,
    puzzles: puzzles.length,
    range: scheduleSummary.range,
  });

  return { players, sources, puzzles };
}

async function verifyImporterSafeguards() {
  logStep('3. Verifying importer safety guards (no production, explicit confirmation, MONGODB_URI)...');
  await assert.rejects(
    () =>
      importReviewedContent({
        uri: 'mongodb://127.0.0.1:27017/ignored',
        confirm: REQUIRED_IMPORT_CONFIRM,
        nodeEnv: 'production',
        silent: true,
      }),
    /NODE_ENV=production/
  );

  await assert.rejects(
    () =>
      importReviewedContent({
        uri: 'mongodb://127.0.0.1:27017/ignored',
        confirm: '',
        nodeEnv: 'development',
        silent: true,
      }),
    /Explicit confirmation required/
  );

  await assert.rejects(
    () =>
      importReviewedContent({
        uri: '',
        confirm: REQUIRED_IMPORT_CONFIRM,
        nodeEnv: 'development',
        silent: true,
      }),
    /MONGODB_URI is required/
  );

  console.log('Importer safeguards verified.');
}

function verifyClientIsolation({ players }) {
  logStep('4. Verifying zero curated content or provider secrets leak into client/ or client/dist/...');
  const clientFiles = [
    path.join(CLIENT_DIR, 'index.html'),
    ...walkFiles(path.join(CLIENT_DIR, 'src')),
    ...walkFiles(path.join(CLIENT_DIR, 'public')),
    ...walkFiles(path.join(CLIENT_DIR, 'dist')),
  ].filter((f) => /\.(js|jsx|html|css|json)$/i.test(f));

  const forbiddenNames = players.map((p) => p.canonicalName.toLowerCase());

  for (const file of clientFiles) {
    const text = fs.readFileSync(file, 'utf8').toLowerCase();
    const rel = path.relative(ROOT_DIR, file);
    assert.ok(
      !text.includes('cricketdata.provider') &&
        !text.includes('sportmonks.provider') &&
        !text.includes('cricketdata_api_key') &&
        !text.includes('sportmonks_api_token') &&
        !text.includes('api.cricapi.com') &&
        !text.includes('sportmonks.com'),
      `Provider reference leaked into ${rel}`
    );

    for (const name of forbiddenNames) {
      assert.ok(!text.includes(name), `Scheduled player name "${name}" found in ${rel}`);
    }
  }

  console.log(`Client isolation clean across ${clientFiles.length} client/dist files.`);
}

async function verifyTempMongoImport() {
  const baseUri = process.env.MONGODB_URI?.trim() || '';
  if (!baseUri) {
    logStep('5. Isolated temporary MongoDB import test...');
    console.log('[verify:phase3] SKIPPED: MONGODB_URI is not configured.');
    return;
  }

  logStep('5. Testing idempotent import against isolated temporary verification database...');
  const tempDbName = `daily_cricket_phase3_verify_${crypto.randomBytes(4).toString('hex')}`;
  const parsed = new URL(baseUri);
  parsed.pathname = `/${tempDbName}`;
  const tempUri = parsed.toString();

  await mongoose.connect(tempUri, { serverSelectionTimeoutMS: 5000 });
  try {
    await importReviewedContent({
      uri: tempUri,
      confirm: REQUIRED_IMPORT_CONFIRM,
      nodeEnv: 'development',
      silent: true,
    });
    // Run a second time to verify idempotency
    await importReviewedContent({
      uri: tempUri,
      confirm: REQUIRED_IMPORT_CONFIRM,
      nodeEnv: 'development',
      silent: true,
    });

    const playerCount = await Player.countDocuments({ contentStatus: 'approved' });
    const puzzleCount = await DailyPuzzle.countDocuments({ status: 'published' });
    assert.equal(playerCount, 30, 'Expected 30 approved players in temp DB');
    assert.equal(puzzleCount, 30, 'Expected 30 published puzzles in temp DB');

    const dates = await DailyPuzzle.distinct('challengeDate');
    assert.equal(dates.length, 30, 'Expected 30 unique challenge dates in temp DB');

    console.log(`Temp DB "${tempDbName}" idempotent import verified (30 players, 30 puzzles).`);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

function reportProviderStatus() {
  logStep('6. Checking CricketData.org PoC credential status...');
  const hasKey = Boolean(process.env.CRICKETDATA_API_KEY?.trim());
  if (!hasKey) {
    console.log(
      '[verify:phase3] Provider PoC PENDING/BLOCKED: CRICKETDATA_API_KEY is unset. Documentation review completed in docs/provider-research.md; live endpoint calls skipped.'
    );
  } else {
    console.log(
      '[verify:phase3] CRICKETDATA_API_KEY is set. Run `npm run research:cricketdata` to inspect live PoC output.'
    );
  }
}

async function main() {
  verifySyntax();
  const data = verifyCuratedContentAndSchedule();
  await verifyImporterSafeguards();
  verifyClientIsolation(data);
  await verifyTempMongoImport();
  reportProviderStatus();
  console.log('\n[verify:phase3] Phase 3 verification checks completed.');
}

main().catch((error) => {
  console.error('\n[verify:phase3] FAILED:', error);
  process.exit(1);
});
