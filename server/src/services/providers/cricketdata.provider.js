const CRICKETDATA_BASE_URL = 'https://api.cricapi.com/v1';
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_REQUESTS = 3;

function redactUrlSecrets(rawText) {
  return String(rawText || '').replace(/(apikey=)[^&\s]+/gi, '$1[REDACTED]');
}

function validatePlayerListItem(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  return {
    id: typeof item.id === 'string' ? item.id : null,
    name: typeof item.name === 'string' ? item.name : null,
    country: typeof item.country === 'string' ? item.country : null,
  };
}

function validatePlayerInfo(data) {
  if (!data || typeof data !== 'object') {
    return null;
  }
  return {
    id: typeof data.id === 'string' ? data.id : null,
    name: typeof data.name === 'string' ? data.name : null,
    country: typeof data.country === 'string' ? data.country : null,
    role: typeof data.role === 'string' ? data.role : null,
    battingStyle: typeof data.battingStyle === 'string' ? data.battingStyle : null,
    bowlingStyle: typeof data.bowlingStyle === 'string' ? data.bowlingStyle : null,
    observedKeys: Object.keys(data).sort(),
  };
}

/**
 * Isolated editorial/research adapter for CricketData.org.
 * Never import this module from the browser extension or public API routes.
 */
export function createCricketDataResearchClient({
  apiKey = process.env.CRICKETDATA_API_KEY?.trim() || '',
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxRequests = DEFAULT_MAX_REQUESTS,
} = {}) {
  let requestsMade = 0;

  async function requestEndpoint(endpointPath, params = {}) {
    if (!apiKey) {
      throw new Error('CRICKETDATA_API_KEY is not configured in server environment.');
    }

    if (requestsMade >= maxRequests) {
      throw new Error(
        `Bounded research request limit (${maxRequests}) reached for this session.`
      );
    }

    requestsMade += 1;

    const url = new URL(`${CRICKETDATA_BASE_URL}${endpointPath}`);
    url.searchParams.set('apikey', apiKey);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        url.searchParams.set(key, String(value).trim());
      }
    }

    let response;
    try {
      // No retries: preserve daily API quota cleanly
      response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new Error(
        `CricketData request failed for ${endpointPath}: ${redactUrlSecrets(error.message)}`
      );
    }

    if (!response.ok) {
      throw new Error(`CricketData ${endpointPath} returned HTTP ${response.status}.`);
    }

    const payload = await response.json();
    if (!payload || typeof payload !== 'object' || payload.status !== 'success') {
      const reason = redactUrlSecrets(payload?.reason || 'Unexpected provider payload');
      throw new Error(`CricketData ${endpointPath} non-success response: ${reason}`);
    }

    return {
      httpStatus: response.status,
      endpoint: endpointPath,
      info: payload.info
        ? {
            hitsToday: payload.info.hitsToday ?? null,
            hitsLimit: payload.info.hitsLimit ?? null,
          }
        : null,
      data: payload.data,
    };
  }

  return {
    getRequestsMade: () => requestsMade,

    async searchPlayers(search) {
      const res = await requestEndpoint('/players', { search, offset: 0 });
      if (!Array.isArray(res.data)) {
        throw new Error('CricketData /players expected an array in payload.data.');
      }
      return {
        endpoint: res.endpoint,
        httpStatus: res.httpStatus,
        quotaInfo: res.info,
        totalReturned: res.data.length,
        items: res.data.slice(0, 5).map(validatePlayerListItem).filter(Boolean),
      };
    },

    async getPlayerInfo(id) {
      const res = await requestEndpoint('/players_info', { id });
      const normalized = validatePlayerInfo(res.data);
      if (!normalized) {
        throw new Error('CricketData /players_info expected an object in payload.data.');
      }
      return {
        endpoint: res.endpoint,
        httpStatus: res.httpStatus,
        quotaInfo: res.info,
        player: normalized,
      };
    },
  };
}
