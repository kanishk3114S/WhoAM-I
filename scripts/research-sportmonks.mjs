import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const requireFromServer = createRequire(
  pathToFileURL(path.join(ROOT_DIR, 'server', 'package.json'))
);
const dotenv = requireFromServer('dotenv');

const serverEnvPath = path.join(ROOT_DIR, 'server', '.env');
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
}

const { createSportmonksResearchClient } = await import(
  pathToFileURL(
    path.join(ROOT_DIR, 'server/src/services/providers/sportmonks.provider.js')
  ).href
);

async function main() {
  const apiToken = process.env.SPORTMONKS_API_TOKEN?.trim() || '';
  if (!apiToken) {
    console.log(
      '[research:sportmonks] BLOCKED: SPORTMONKS_API_TOKEN is not set in server/.env or the environment.'
    );
    console.log(
      '[research:sportmonks] Skipping live endpoint calls. Save your token in server/.env and rerun `npm run research:sportmonks`.'
    );
    return;
  }

  const client = createSportmonksResearchClient({ apiToken, maxRequests: 2 });

  const listResult = await client.listPlayers({ lastName: 'Bumrah' });
  console.log('[research:sportmonks] /players result:', {
    httpStatus: listResult.httpStatus,
    totalReturned: listResult.totalReturned,
    sampleObservedKeys: listResult.items[0]?.observedKeys || [],
  });

  const firstId = listResult.items[0]?.id;
  if (firstId) {
    const detailResult = await client.getPlayerById(firstId);
    console.log('[research:sportmonks] /players/{id} result:', {
      httpStatus: detailResult.httpStatus,
      observedKeys: detailResult.player.observedKeys,
    });
  }
}

main().catch((error) => {
  console.error('[research:sportmonks] Error:', error.message);
  process.exit(1);
});
