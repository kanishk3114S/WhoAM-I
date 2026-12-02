import {
  STORAGE_SCHEMA_VERSION,
  getStorageAdapter,
  readAppStorage,
} from './storage.service.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getOrCreateInstallationId(adapterOverride) {
  const adapter = getStorageAdapter(adapterOverride);
  const readResult = await readAppStorage(adapter);
  const existing = readResult.state.installationId;

  if (typeof existing === 'string' && UUID_REGEX.test(existing)) {
    return {
      installationId: existing,
      state: readResult.state,
      warning: readResult.warning,
    };
  }

  const generated = crypto.randomUUID();
  try {
    await adapter.set({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      installationId: generated,
    });
    return {
      installationId: generated,
      state: { ...readResult.state, installationId: generated },
      warning: readResult.warning,
    };
  } catch {
    return {
      installationId: generated,
      state: { ...readResult.state, installationId: generated },
      warning:
        'Local storage is unavailable. Your installation ID will reset if you close the panel.',
    };
  }
}
