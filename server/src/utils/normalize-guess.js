import crypto from 'node:crypto';

export function normalizeGuess(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’‘`´]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hashInstallationId(installationId) {
  return crypto.createHash('sha256').update(String(installationId)).digest('hex');
}

export function computeRequestFingerprint(installationIdHash, sessionId, normalizedGuess) {
  return crypto
    .createHash('sha256')
    .update(`${installationIdHash}:${sessionId}:${normalizedGuess}`)
    .digest('hex');
}
