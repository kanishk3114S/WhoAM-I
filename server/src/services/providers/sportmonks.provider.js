const SPORTMONKS_BASE_URL = 'https://cricket.sportmonks.com/api/v2.0';
const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_REQUESTS = 3;

function redactToken(rawText, token) {
  let out = String(rawText || '').replace(/(api_token=)[^&\s]+/gi, '$1[REDACTED]');
  if (token) {
    out = out.split(token).join('[REDACTED]');
  }
  return out;
}

function summarizePlayer(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  return {
    id: item.id ?? null,
    fullname: typeof item.fullname === 'string' ? item.fullname : null,
    country_id: item.country_id ?? null,
    position: item.position?.name ?? null,
    observedKeys: Object.keys(item).sort(),
  };
}

/**
 * Isolated editorial/research adapter for Sportmonks Cricket API v2.0.
 * Never import this module from the browser extension or public API routes.
 */
export function createSportmonksResearchClient({
  apiToken = process.env.SPORTMONKS_API_TOKEN?.trim() || '',
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxRequests = DEFAULT_MAX_REQUESTS,
} = {}) {
  let requestsMade = 0;

  async function requestEndpoint(endpointPath, params = {}) {
    if (!apiToken) {
      throw new Error('SPORTMONKS_API_TOKEN is not configured in server environment.');
    }

    if (requestsMade >= maxRequests) {
      throw new Error(
        `Bounded research request limit (${maxRequests}) reached for this session.`
      );
    }

    requestsMade += 1;

    const url = new URL(`${SPORTMONKS_BASE_URL}${endpointPath}`);
    url.searchParams.set('api_token', apiToken);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        url.searchParams.set(key, String(value).trim());
      }
    }

    let response;
    try {
      response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new Error(
        `Sportmonks request failed for ${endpointPath}: ${redactToken(error.message, apiToken)}`
      );
    }

    if (!response.ok) {
      let detail = '';
      try {
        const errBody = await response.json();
        detail = errBody?.message?.message || errBody?.message || '';
      } catch {
        // ignore non-JSON error body
      }
      const safeDetail = detail ? ` (${redactToken(detail, apiToken)})` : '';
      throw new Error(`Sportmonks ${endpointPath} returned HTTP ${response.status}${safeDetail}.`);
    }

    const payload = await response.json();
    if (!payload || typeof payload !== 'object' || payload.data === undefined) {
      throw new Error(`Sportmonks ${endpointPath} returned unexpected payload shape.`);
    }

    return {
      httpStatus: response.status,
      endpoint: endpointPath,
      data: payload.data,
    };
  }

  return {
    getRequestsMade: () => requestsMade,

    async listPlayers({ lastName = '' } = {}) {
      const params = lastName ? { 'filter[lastname]': lastName } : {};
      const res = await requestEndpoint('/players', params);
      if (!Array.isArray(res.data)) {
        throw new Error('Sportmonks /players expected an array in payload.data.');
      }
      return {
        endpoint: res.endpoint,
        httpStatus: res.httpStatus,
        totalReturned: res.data.length,
        items: res.data.slice(0, 5).map(summarizePlayer).filter(Boolean),
      };
    },

    async getPlayerById(id) {
      const res = await requestEndpoint(`/players/${encodeURIComponent(String(id))}`, {
        include: 'country,career',
      });
      const player = summarizePlayer(res.data);
      if (!player) {
        throw new Error('Sportmonks /players/{id} expected an object in payload.data.');
      }
      return {
        endpoint: res.endpoint,
        httpStatus: res.httpStatus,
        player,
      };
    },
  };
}
