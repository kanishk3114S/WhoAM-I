import dotenv from 'dotenv';

dotenv.config();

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

function parseAllowedOrigins(rawOrigins) {
  if (!rawOrigins) {
    return [];
  }

  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const nodeEnv = process.env.NODE_ENV?.trim() || 'development';
const port = parsePort(process.env.PORT);

export const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port,
  apiBaseUrl: process.env.API_BASE_URL?.trim() || `http://localhost:${port}`,
  mongodbUri: process.env.MONGODB_URI?.trim() || '',
  challengeTimezone: process.env.CHALLENGE_TIMEZONE?.trim() || 'Asia/Kolkata',
  allowedOrigins: parseAllowedOrigins(process.env.CLIENT_EXTENSION_ORIGIN),
};
