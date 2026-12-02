const DEFAULT_LOCAL_API_URL = 'http://localhost:5000/api/v1';
const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function parseClientApiBaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('API base URL is not configured.');
  }

  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Configured API base URL is invalid.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Configured API base URL must not contain credentials.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Configured API base URL must use http: or https:.');
  }

  if (parsed.protocol === 'http:' && !LOOPBACK_HOSTNAMES.has(parsed.hostname.toLowerCase())) {
    throw new Error('Non-local API base URLs must use https:.');
  }

  return {
    apiBaseUrl: trimmed.replace(/\/+$/, ''),
    apiOrigin: parsed.origin,
  };
}

export function getClientConfig(rawOverride) {
  const rawUrl =
    rawOverride !== undefined
      ? rawOverride
      : import.meta.env?.VITE_API_BASE_URL || DEFAULT_LOCAL_API_URL;

  try {
    const { apiBaseUrl, apiOrigin } = parseClientApiBaseUrl(rawUrl);
    return {
      ok: true,
      apiBaseUrl,
      apiOrigin,
      configError: null,
    };
  } catch (error) {
    return {
      ok: false,
      apiBaseUrl: null,
      apiOrigin: null,
      configError: error.message || 'Invalid client API configuration.',
    };
  }
}
