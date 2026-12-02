export const STORAGE_SCHEMA_VERSION = 1;
export const MAX_CACHED_SESSIONS = 7;
export const MAX_PENDING_GUESS_LENGTH = 120;

const STORAGE_KEYS = ['schemaVersion', 'installationId', 'dailySessions', 'pendingGuess'];

export function createInMemoryStorageAdapter() {
  const store = new Map();
  return {
    isPersistent: false,
    async get(keys) {
      const result = {};
      const keyList = Array.isArray(keys) ? keys : [keys];
      for (const key of keyList) {
        if (store.has(key)) {
          result[key] = structuredClone(store.get(key));
        }
      }
      return result;
    },
    async set(items) {
      for (const [key, val] of Object.entries(items)) {
        store.set(key, structuredClone(val));
      }
    },
    async remove(keys) {
      const keyList = Array.isArray(keys) ? keys : [keys];
      for (const key of keyList) {
        store.delete(key);
      }
    },
  };
}

const fallbackMemoryAdapter = createInMemoryStorageAdapter();

export function getStorageAdapter(override) {
  if (override) {
    return override;
  }

  const chromeLocal = globalThis.chrome?.storage?.local;
  if (chromeLocal && typeof chromeLocal.get === 'function' && typeof chromeLocal.set === 'function') {
    return {
      isPersistent: true,
      get: (keys) => chromeLocal.get(keys),
      set: (items) => chromeLocal.set(items),
      remove: (keys) => chromeLocal.remove(keys),
    };
  }

  return fallbackMemoryAdapter;
}

function sanitizePublicClue(clue) {
  if (!clue || typeof clue !== 'object') return null;
  if (!Number.isInteger(clue.order) || typeof clue.text !== 'string') return null;
  return {
    order: clue.order,
    text: clue.text,
    difficulty: typeof clue.difficulty === 'string' ? clue.difficulty : '',
  };
}

function sanitizeSafeReveal(reveal, status) {
  if ((status !== 'won' && status !== 'lost') || !reveal || typeof reveal !== 'object') {
    return null;
  }
  if (typeof reveal.canonicalName !== 'string') {
    return null;
  }
  return {
    canonicalName: reveal.canonicalName,
    country: typeof reveal.country === 'string' ? reveal.country : '',
    role: typeof reveal.role === 'string' ? reveal.role : '',
    profileSummary: typeof reveal.profileSummary === 'string' ? reveal.profileSummary : '',
  };
}

export function sanitizeSessionSnapshot(dto) {
  if (!dto || typeof dto !== 'object' || typeof dto.challengeDate !== 'string') {
    return null;
  }

  const status = ['playing', 'won', 'lost', 'expired'].includes(dto.status)
    ? dto.status
    : 'playing';
  const attemptsUsed = Number.isInteger(dto.attemptsUsed)
    ? Math.max(0, Math.min(3, dto.attemptsUsed))
    : 0;
  const attemptsRemaining = Number.isInteger(dto.attemptsRemaining)
    ? Math.max(0, Math.min(3, dto.attemptsRemaining))
    : Math.max(0, 3 - attemptsUsed);
  const unlockedClues = Number.isInteger(dto.unlockedClues)
    ? Math.max(1, Math.min(3, dto.unlockedClues))
    : 1;

  const clues = Array.isArray(dto.clues)
    ? dto.clues.map(sanitizePublicClue).filter(Boolean).slice(0, 3)
    : [];

  return {
    challengeDate: dto.challengeDate,
    timezone: typeof dto.timezone === 'string' ? dto.timezone : 'Asia/Kolkata',
    sessionId: typeof dto.sessionId === 'string' ? dto.sessionId : '',
    status,
    result: status === 'won' || status === 'lost' ? status : null,
    attemptsUsed,
    attemptsRemaining,
    unlockedClues,
    clues,
    playerReveal: sanitizeSafeReveal(dto.playerReveal, status),
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizePendingGuess(pending) {
  if (!pending || typeof pending !== 'object') return null;
  if (
    typeof pending.challengeDate !== 'string' ||
    typeof pending.sessionId !== 'string' ||
    typeof pending.requestId !== 'string' ||
    typeof pending.guess !== 'string'
  ) {
    return null;
  }

  const trimmedGuess = pending.guess.slice(0, MAX_PENDING_GUESS_LENGTH);
  if (!trimmedGuess.trim()) return null;

  return {
    challengeDate: pending.challengeDate,
    sessionId: pending.sessionId,
    requestId: pending.requestId,
    guess: trimmedGuess,
    createdAt:
      typeof pending.createdAt === 'string' ? pending.createdAt : new Date().toISOString(),
  };
}

export function migrateStorageState(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const installationId =
    typeof source.installationId === 'string' ? source.installationId : null;

  const rawSessions =
    source.dailySessions && typeof source.dailySessions === 'object'
      ? source.dailySessions
      : {};

  const sanitizedSessions = {};
  const sortedDates = Object.keys(rawSessions)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort()
    .slice(-MAX_CACHED_SESSIONS);

  for (const dateKey of sortedDates) {
    const clean = sanitizeSessionSnapshot(rawSessions[dateKey]);
    if (clean) {
      sanitizedSessions[dateKey] = clean;
    }
  }

  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    installationId,
    dailySessions: sanitizedSessions,
    pendingGuess: sanitizePendingGuess(source.pendingGuess),
  };
}

export async function readAppStorage(adapterOverride) {
  const adapter = getStorageAdapter(adapterOverride);
  try {
    const raw = await adapter.get(STORAGE_KEYS);
    const state = migrateStorageState(raw);
    return { ok: true, state, isPersistent: adapter.isPersistent, warning: null };
  } catch {
    return {
      ok: false,
      state: migrateStorageState({}),
      isPersistent: adapter.isPersistent,
      warning: 'Local extension storage could not be read. Active online play still works.',
    };
  }
}

export async function writeCachedSession(dto, adapterOverride) {
  const clean = sanitizeSessionSnapshot(dto);
  if (!clean) return { ok: false, warning: null };

  const adapter = getStorageAdapter(adapterOverride);
  try {
    const current = await readAppStorage(adapter);
    const nextSessions = {
      ...current.state.dailySessions,
      [clean.challengeDate]: clean,
    };

    const prunedKeys = Object.keys(nextSessions).sort().slice(-MAX_CACHED_SESSIONS);
    const boundedSessions = {};
    for (const k of prunedKeys) {
      boundedSessions[k] = nextSessions[k];
    }

    await adapter.set({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      dailySessions: boundedSessions,
    });
    return { ok: true, warning: null };
  } catch {
    return {
      ok: false,
      warning: 'Could not cache session locally. Your progress remains saved on the server.',
    };
  }
}

export async function writePendingGuess(pending, adapterOverride) {
  const clean = sanitizePendingGuess(pending);
  if (!clean) return { ok: false, warning: null };

  const adapter = getStorageAdapter(adapterOverride);
  try {
    await adapter.set({
      schemaVersion: STORAGE_SCHEMA_VERSION,
      pendingGuess: clean,
    });
    return { ok: true, warning: null };
  } catch {
    return {
      ok: false,
      warning: 'Could not save pending retry locally.',
    };
  }
}

export async function clearPendingGuess(adapterOverride) {
  const adapter = getStorageAdapter(adapterOverride);
  try {
    await adapter.remove(['pendingGuess']);
    return { ok: true, warning: null };
  } catch {
    return { ok: false, warning: null };
  }
}
