import dotenv from 'dotenv';
import { isValidHttpOrHttpsUrl, isValidTimeZone } from '../utils/validation.js';

dotenv.config();

const VALID_NODE_ENVS = new Set(['development', 'test', 'production']);
const VALID_ORIGIN_PROTOCOLS = new Set(['http:', 'https:', 'chrome-extension:']);

function parseNodeEnv(rawEnv) {
  const value = rawEnv === undefined || rawEnv === '' ? 'development' : String(rawEnv).trim();
  if (!VALID_NODE_ENVS.has(value)) {
    throw new Error(
      `Invalid NODE_ENV value: "${value}". Expected one of: development, test, production.`
    );
  }
  return value;
}

function parsePort(rawPort) {
  if (rawPort === undefined || rawPort === '') {
    return 5000;
  }

  const parsed = Number(rawPort);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PORT value: "${rawPort}". Expected an integer between 1 and 65535.`);
  }

  return parsed;
}

function parseChallengeTimeZone(rawTz) {
  const value = rawTz === undefined || rawTz === '' ? 'Asia/Kolkata' : String(rawTz).trim();
  if (!isValidTimeZone(value)) {
    throw new Error(`Invalid CHALLENGE_TIMEZONE value: "${value}". Expected a valid IANA timezone.`);
  }
  return value;
}

function parseApiBaseUrl(rawUrl, port) {
  const value =
    rawUrl === undefined || rawUrl === '' ? `http://localhost:${port}` : String(rawUrl).trim();
  if (!isValidHttpOrHttpsUrl(value)) {
    throw new Error(
      `Invalid API_BASE_URL value: "${value}". Expected a valid http:// or https:// URL.`
    );
  }
  return value.replace(/\/+$/, '');
}

function parseAllowedOrigins(rawOrigins) {
  if (!rawOrigins || String(rawOrigins).trim() === '') {
    return [];
  }

  const origins = String(rawOrigins)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const origin of origins) {
    if (origin === '*') {
      throw new Error('Wildcard "*" is not allowed in CLIENT_EXTENSION_ORIGIN.');
    }

    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid origin in CLIENT_EXTENSION_ORIGIN: "${origin}".`);
    }

    if (!VALID_ORIGIN_PROTOCOLS.has(parsed.protocol)) {
      throw new Error(
        `Unsupported protocol in CLIENT_EXTENSION_ORIGIN ("${origin}"). Expected http, https, or chrome-extension.`
      );
    }

    if ((parsed.pathname !== '' && parsed.pathname !== '/') || parsed.search || parsed.hash) {
      throw new Error(
        `Origin "${origin}" in CLIENT_EXTENSION_ORIGIN must not include a path, query, or hash.`
      );
    }
  }

  return [...new Set(origins)];
}

function parseMongoUri(rawUri) {
  const value = rawUri === undefined || rawUri === null ? '' : String(rawUri).trim();
  if (!value) {
    return '';
  }

  if (!value.startsWith('mongodb://') && !value.startsWith('mongodb+srv://')) {
    throw new Error(
      'Invalid MONGODB_URI scheme. Expected a mongodb:// or mongodb+srv:// connection string.'
    );
  }

  try {
    // Validate URI syntax without ever exposing the string in error messages
    new URL(value);
  } catch {
    throw new Error('Invalid MONGODB_URI format. Could not parse connection string.');
  }

  return value;
}

export function parseEnv(raw = process.env) {
  const nodeEnv = parseNodeEnv(raw.NODE_ENV);
  const port = parsePort(raw.PORT);

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port,
    apiBaseUrl: parseApiBaseUrl(raw.API_BASE_URL, port),
    mongodbUri: parseMongoUri(raw.MONGODB_URI),
    challengeTimezone: parseChallengeTimeZone(raw.CHALLENGE_TIMEZONE),
    allowedOrigins: parseAllowedOrigins(raw.CLIENT_EXTENSION_ORIGIN),
  };
}

export const env = parseEnv(process.env);
