import { normalizeGuess } from '../utils/normalize-guess.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BOUNDED_REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
const MAX_RAW_GUESS_LENGTH = 120;

export function createAppError(statusCode, code, publicMessage) {
  const err = new Error(publicMessage);
  err.statusCode = statusCode;
  err.code = code;
  err.publicMessage = publicMessage;
  return err;
}

function assertPlainObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createAppError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object.');
  }
}

function assertValidUuid(value, fieldName) {
  if (typeof value !== 'string' || !UUID_REGEX.test(value.trim())) {
    throw createAppError(400, 'VALIDATION_ERROR', `${fieldName} must be a valid UUID.`);
  }
  return value.trim().toLowerCase();
}

function assertValidRequestId(value) {
  if (typeof value !== 'string') {
    throw createAppError(400, 'VALIDATION_ERROR', 'requestId is required.');
  }
  const trimmed = value.trim();
  if (!UUID_REGEX.test(trimmed) && !BOUNDED_REQUEST_ID_REGEX.test(trimmed)) {
    throw createAppError(
      400,
      'VALIDATION_ERROR',
      'requestId must be a valid UUID or bounded alphanumeric identifier (8–64 chars).'
    );
  }
  return trimmed;
}

export function validateStartDailyBody(body) {
  assertPlainObject(body);
  const installationId = assertValidUuid(body.installationId, 'installationId');
  return { installationId };
}

export function validateGuessDailyBody(body) {
  assertPlainObject(body);

  const installationId = assertValidUuid(body.installationId, 'installationId');
  const sessionId = assertValidUuid(body.sessionId, 'sessionId');
  const requestId = assertValidRequestId(body.requestId);

  if (typeof body.guess !== 'string') {
    throw createAppError(400, 'VALIDATION_ERROR', 'guess must be a string.');
  }

  if (body.guess.length > MAX_RAW_GUESS_LENGTH) {
    throw createAppError(
      400,
      'VALIDATION_ERROR',
      `guess must not exceed ${MAX_RAW_GUESS_LENGTH} characters.`
    );
  }

  const normalizedGuess = normalizeGuess(body.guess);
  if (!normalizedGuess) {
    throw createAppError(400, 'EMPTY_GUESS', 'Please enter a cricketer name before submitting.');
  }

  return {
    installationId,
    sessionId,
    requestId,
    normalizedGuess,
  };
}
