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

const { createCricketDataResearchClient } = await import(
  pathToFileURL(
    path.join(ROOT_DIR, 'server/src/services/providers/cricketdata.provider.js')
  ).href
);

async function main() {
  const apiKey = process.env.CRICKETDATA_API_KEY?.trim() || '';
  if (!apiKey) {
    console.log(
      '[research:cricketdata] BLOCKED: CRICKETDATA_API_KEY is not set in server/.env or the environment.'
    );
    console.log(
      '[research:cricketdata] Skipping live endpoint calls. Add a valid key to server/.env and rerun `npm run research:cricketdata` to execute the bounded PoC.'
    );
    process.exitCode = 0;
    return;
  }

  const client = createCricketDataResearchClient({ apiKey, maxRequests: 2 });

  const searchResult = await client.searchPlayers('Smriti Mandhana');
  console.log('[research:cricketdata] /players result:', {
    httpStatus: searchResult.httpStatus,
    totalReturned: searchResult.totalReturned,
    quotaInfo: searchResult.quotaInfo,
    sampleFields: searchResult.items[0] ? Object.keys(searchResult.items[0]) : [],
  });

  const firstId = searchResult.items[0]?.id;
  if (firstId) {
    const detailResult = await client.getPlayerInfo(firstId);
    console.log('[research:cricketdata] /players_info result:', {
      httpStatus: detailResult.httpStatus,
      quotaInfo: detailResult.quotaInfo,
      observedKeys: detailResult.player.observedKeys,
    });
  }
}

main().catch((error) => {
  console.error('[research:cricketdata] Error:', error.message);
  process.exit(1);
});
