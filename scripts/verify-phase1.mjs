import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');
const CLIENT_SRC = path.join(CLIENT_DIR, 'src');
const CLIENT_DIST = path.join(CLIENT_DIR, 'dist');
const NPM_CMD = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function logStep(label) {
  console.log(`\n[verify:phase1] ${label}`);
}

function walkFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

function runCommand(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    shell: process.platform === 'win32' && command.endsWith('.cmd'),
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `Command exited with ${result.status}`);
}

function checkJsSyntax() {
  logStep('1. Checking JS syntax on client config, service worker, utils, and services...');
  const jsFiles = [
    'client/vite.config.js',
    'client/public/service-worker.js',
    'client/src/config/env.js',
    'client/src/utils/format-date.js',
    'client/src/services/api-error.js',
    'client/src/services/api-client.js',
    'client/src/services/daily-game.api.js',
    'client/src/services/storage.service.js',
    'client/src/services/installation.service.js',
    'scripts/verify-phase1.mjs',
  ];
  for (const rel of jsFiles) {
    runCommand(process.execPath, ['--check', path.join(ROOT_DIR, rel)], ROOT_DIR);
  }
  console.log(`Syntax OK (${jsFiles.length} files).`);
}

function checkSourceConstraints() {
  logStep('2. Scanning client source for prohibited network/storage/secret patterns...');
  const alwaysProhibited = [
    { name: 'XMLHttpRequest', regex: /\bXMLHttpRequest\b/ },
    { name: 'axios import/call', regex: /\baxios\b/ },
    { name: 'dangerouslySetInnerHTML', regex: /\bdangerouslySetInnerHTML\b/ },
    { name: 'innerHTML', regex: /\.innerHTML\b/ },
    { name: 'eval()', regex: /\beval\s*\(/ },
    { name: 'localStorage', regex: /\blocalStorage\b/ },
    { name: 'MONGODB_URI', regex: /\bMONGODB_URI\b/ },
    { name: 'CRICKETDATA_API_KEY', regex: /\bCRICKETDATA_API_KEY\b/ },
    { name: 'SPORTMONKS_API_TOKEN', regex: /\bSPORTMONKS_API_TOKEN\b/ },
    { name: 'cricket provider domain', regex: /cricapi\.com|cricketdata\.org|sportmonks\.com|cricsheet\.org/i },
  ];

  const sourceFiles = [
    path.join(CLIENT_DIR, 'index.html'),
    ...walkFiles(CLIENT_SRC),
  ];

  for (const file of sourceFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT_DIR, file).replace(/\\/g, '/');

    for (const rule of alwaysProhibited) {
      assert.ok(!rule.regex.test(content), `Prohibited pattern (${rule.name}) found in ${rel}`);
    }

    if (rel !== 'client/src/services/api-client.js') {
      assert.ok(!/\bfetch\s*\(/.test(content), `Direct fetch() is forbidden outside api-client.js (${rel})`);
    }

    if (rel !== 'client/src/services/storage.service.js') {
      assert.ok(!/\bchrome\.storage\b/.test(content), `chrome.storage is forbidden outside storage.service.js (${rel})`);
    }

    const viteMatches = content.match(/\bVITE_[A-Z0-9_]+\b/g) || [];
    for (const v of viteMatches) {
      assert.equal(v, 'VITE_API_BASE_URL', `Unexpected VITE_ variable "${v}" in ${rel}`);
    }

    const httpMatches = content.match(/https?:\/\/[^\s'"`)]+/gi) || [];
    for (const url of httpMatches) {
      assert.ok(
        rel === 'client/src/config/env.js' && url === 'http://localhost:5000/api/v1',
        `Unexpected remote/HTTP URL "${url}" in ${rel}`
      );
    }
  }

  console.log(`Source scan clean (${sourceFiles.length} files).`);
}

function checkBuildAndDist() {
  logStep('3. Building client production bundle and verifying dist security constraints...');
  runCommand(NPM_CMD, ['run', 'build'], CLIENT_DIR);

  const distFiles = walkFiles(CLIENT_DIST);
  const mapFiles = distFiles.filter((f) => f.endsWith('.map'));
  assert.equal(mapFiles.length, 0, 'No source maps allowed in client/dist');

  const indexHtml = fs.readFileSync(path.join(CLIENT_DIST, 'index.html'), 'utf8');
  assert.match(indexHtml, /rel="icon"/, 'Favicon link missing from dist/index.html');
  assert.ok(!/https?:\/\//i.test(indexHtml), 'Remote URL found in dist/index.html');

  const refs = [...indexHtml.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  for (const ref of refs) {
    assert.ok(ref.startsWith('./'), `Expected relative "./" path in dist/index.html, got "${ref}"`);
  }

  const manifest = JSON.parse(
    fs.readFileSync(path.join(CLIENT_DIST, 'manifest.json'), 'utf8')
  );
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual([...(manifest.permissions || [])].sort(), ['sidePanel', 'storage']);
  assert.deepEqual(manifest.host_permissions, ['http://localhost:5000/*']);
  assert.match(
    manifest.content_security_policy?.extension_pages || '',
    /connect-src 'self' http:\/\/localhost:5000\b/
  );
  assert.ok(!manifest.content_scripts || manifest.content_scripts.length === 0);

  for (const file of distFiles) {
    if (file.endsWith('.js') || file.endsWith('.css')) {
      const content = fs.readFileSync(file, 'utf8');
      assert.ok(
        !/\bMONGODB_URI\b|\bCRICKETDATA_API_KEY\b|\bSPORTMONKS_API_TOKEN\b|sportmonks\.com|cricapi\.com/i.test(
          content
        )
      );
    }
  }

  console.log('Client dist checks passed.');
}

function main() {
  checkJsSyntax();
  checkSourceConstraints();
  checkBuildAndDist();
  console.log('\n[verify:phase1] All automated client shell & security checks passed.');
}

main();
