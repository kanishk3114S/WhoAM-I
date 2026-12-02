import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');
const CLIENT_DIST = path.join(CLIENT_DIR, 'dist');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const NPM_CMD = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function logStep(label) {
  console.log(`\n[verify:phase0] ${label}`);
}

function runCommand(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    shell: process.platform === 'win32' && command.endsWith('.cmd'),
  });

  if (result.stdout) {
    process.stdout.write(result.stdout);
  }
  if (result.stderr) {
    process.stderr.write(result.stderr);
  }

  if (result.error) {
    throw result.error;
  }
  assert.equal(
    result.status,
    0,
    `Command "${command} ${args.join(' ')}" exited with status ${result.status}`
  );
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

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : null;
      server.close((closeError) => {
        if (closeError) {
          reject(closeError);
          return;
        }
        resolve(port);
      });
    });
  });
}

async function stopProcessTree(proc) {
  if (!proc || proc.exitCode !== null || proc.killed) {
    return;
  }

  if (process.platform === 'win32' && proc.pid) {
    spawnSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], {
      stdio: 'ignore',
    });
    return;
  }

  proc.kill('SIGTERM');
  await new Promise((resolve) => setTimeout(resolve, 500));
  if (proc.exitCode === null) {
    proc.kill('SIGKILL');
  }
}

function verifySyntax() {
  logStep('1. Checking JavaScript syntax for service worker and server modules...');
  const filesToCheck = [
    'client/public/service-worker.js',
    'server/src/server.js',
    'server/src/app.js',
    'server/src/config/env.js',
    'server/src/config/db.js',
    'server/src/middleware/error-handler.js',
    'server/src/routes/health.routes.js',
    'server/src/controllers/health.controller.js',
  ];

  for (const relPath of filesToCheck) {
    const absPath = path.join(ROOT_DIR, relPath);
    assert.ok(fs.existsSync(absPath), `Missing JS file: ${relPath}`);
    runCommand(process.execPath, ['--check', absPath], ROOT_DIR);
  }
  console.log(`Syntax OK (${filesToCheck.length} files).`);
}

function verifyPackageHygiene() {
  logStep('2. Checking package manifests for unnecessary self/root dependency...');
  for (const relPkg of ['client/package.json', 'server/package.json']) {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, relPkg), 'utf8'));
    assert.equal(
      pkg.dependencies?.['daily-cricket'],
      undefined,
      `${relPkg} must not depend on "daily-cricket"`
    );
  }
  console.log('Package manifests clean.');
}

function verifyClientBuildAndDist() {
  logStep('3. Building client extension bundle...');
  runCommand(NPM_CMD, ['run', 'build'], CLIENT_DIR);

  logStep('4. Verifying client/dist files, icons, manifest, sourcemaps, and index.html...');
  const requiredFiles = [
    'index.html',
    'manifest.json',
    'service-worker.js',
    'icons/icon16.png',
    'icons/icon32.png',
    'icons/icon48.png',
    'icons/icon128.png',
  ];

  for (const relFile of requiredFiles) {
    const target = path.join(CLIENT_DIST, relFile);
    assert.ok(fs.existsSync(target), `Missing dist artifact: client/dist/${relFile}`);
    assert.ok(fs.statSync(target).size > 0, `Empty dist artifact: client/dist/${relFile}`);
  }

  for (const size of [16, 32, 48, 128]) {
    const iconBytes = fs.readFileSync(path.join(CLIENT_DIST, `icons/icon${size}.png`));
    assert.ok(
      iconBytes.subarray(0, 8).equals(PNG_SIGNATURE),
      `icons/icon${size}.png is not a valid PNG file`
    );
  }

  const manifest = JSON.parse(
    fs.readFileSync(path.join(CLIENT_DIST, 'manifest.json'), 'utf8')
  );
  assert.equal(manifest.manifest_version, 3, 'manifest_version must be 3');
  assert.equal(manifest.name, 'Daily Cricket', 'manifest name mismatch');
  assert.deepEqual(
    [...(manifest.permissions || [])].sort(),
    ['sidePanel', 'storage'],
    'Manifest permissions must be strictly ["sidePanel", "storage"] in Phase 0'
  );
  assert.deepEqual(
    manifest.host_permissions,
    ['http://localhost:5000/*'],
    'Manifest host_permissions must contain only the exact local API origin'
  );
  assert.match(
    manifest.content_security_policy?.extension_pages || '',
    /connect-src 'self' http:\/\/localhost:5000\b/,
    'Manifest CSP must restrict connect-src strictly to self and the configured API origin'
  );
  assert.ok(
    !manifest.content_scripts || manifest.content_scripts.length === 0,
    'Phase 0 manifest must not declare content_scripts'
  );
  assert.equal(
    manifest.side_panel?.default_path,
    'index.html',
    'side_panel.default_path must be index.html'
  );
  assert.equal(
    manifest.background?.service_worker,
    'service-worker.js',
    'background.service_worker must be service-worker.js'
  );
  assert.equal(
    manifest.background?.type,
    'module',
    'background.type must be module'
  );

  const distFiles = walkFiles(CLIENT_DIST);
  const mapFiles = distFiles.filter((file) => file.endsWith('.map'));
  assert.equal(
    mapFiles.length,
    0,
    `Source maps must not exist in client/dist: ${mapFiles.join(', ')}`
  );

  const indexHtml = fs.readFileSync(path.join(CLIENT_DIST, 'index.html'), 'utf8');
  const assetRefs = [...indexHtml.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(assetRefs.length >= 2, 'Expected bundled JS and CSS asset references in index.html');
  for (const ref of assetRefs) {
    assert.ok(
      ref.startsWith('./'),
      `Asset reference "${ref}" in dist/index.html must be relative ("./...")`
    );
  }

  const inlineScripts = [...indexHtml.matchAll(/<script\b([^>]*)>/gi)].filter(
    (m) => !/\bsrc=/i.test(m[1])
  );
  assert.equal(
    inlineScripts.length,
    0,
    'dist/index.html must not contain inline <script> tags (MV3 CSP)'
  );

  console.log('client/dist structure, Manifest V3, relative assets, and zero-sourcemap checks passed.');
}

async function verifyServerHealth() {
  logStep('5. Starting server without MONGODB_URI and verifying GET /health...');
  const port = await getFreePort();
  assert.ok(port, 'Could not acquire ephemeral port');

  const serverLogs = [];
  const serverProc = spawn(process.execPath, ['src/server.js'], {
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

  serverProc.stdout.on('data', (chunk) => serverLogs.push(chunk.toString()));
  serverProc.stderr.on('data', (chunk) => serverLogs.push(chunk.toString()));

  try {
    let response = null;
    const deadline = Date.now() + 10000;
    const url = `http://127.0.0.1:${port}/health`;

    while (Date.now() < deadline) {
      if (serverProc.exitCode !== null) {
        throw new Error(
          `Server exited prematurely (${serverProc.exitCode}):\n${serverLogs.join('')}`
        );
      }
      try {
        response = await fetch(url);
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }

    assert.ok(response, `Timed out waiting for ${url}\nLogs:\n${serverLogs.join('')}`);
    assert.equal(response.status, 200, 'GET /health must return HTTP 200');
    assert.match(
      response.headers.get('content-type') || '',
      /application\/json/i,
      'GET /health must return application/json'
    );
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(
      response.headers.get('content-security-policy') || '',
      /default-src 'self'/
    );

    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'daily-cricket-api');
    assert.equal(body.database, 'not_configured');
    assert.equal(body.timezone, 'Asia/Kolkata');

    // Verify 404 JSON format and CORS rejection without relaxing controls
    const notFoundRes = await fetch(`http://127.0.0.1:${port}/nonexistent`);
    assert.equal(notFoundRes.status, 404);
    const notFoundJson = await notFoundRes.json();
    assert.equal(notFoundJson.error?.code, 'NOT_FOUND');

    const corsRes = await fetch(url, {
      headers: { Origin: 'https://untrusted.example' },
    });
    assert.equal(corsRes.status, 403);
    const corsJson = await corsRes.json();
    assert.equal(corsJson.error?.code, 'CORS_FORBIDDEN');

    const combinedLogs = serverLogs.join('');
    assert.match(
      combinedLogs,
      /not configured/i,
      'Server logs must clearly report missing MongoDB configuration'
    );

    console.log(`Server /health verified on ephemeral port ${port} (database: "not_configured").`);
  } finally {
    await stopProcessTree(serverProc);
  }
}

async function main() {
  verifySyntax();
  verifyPackageHygiene();
  verifyClientBuildAndDist();
  await verifyServerHealth();
  console.log('\n[verify:phase0] All automated Phase 0 checks passed.');
}

main().catch((error) => {
  console.error('\n[verify:phase0] FAILED:', error);
  process.exit(1);
});
