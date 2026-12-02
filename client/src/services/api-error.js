export class ApiError extends Error {
  constructor({
    kind,
    code,
    message,
    status = null,
    requestId = null,
    retryAfterSeconds = null,
    retryable = false,
  }) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.code = code;
    this.status = status;
    this.requestId = requestId;
    this.retryAfterSeconds = retryAfterSeconds;
    this.retryable = retryable;
  }
}

export function parseRetryAfterSeconds(headers) {
  const raw = headers?.get?.('retry-after');
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.min(3600, Math.ceil(parsed));
}

const KNOWN_SAFE_MESSAGES = {
  PUZZLE_UNAVAILABLE: "Today's challenge is being prepared. Please check again soon.",
  DATABASE_NOT_READY: 'The Daily Cricket service is temporarily unavailable. Please try again.',
  SESSION_EXPIRED: "Today's challenge date has changed. Refreshing to the latest challenge.",
  SESSION_COMPLETED: 'This daily challenge is already completed.',
  DUPLICATE_GUESS: 'You have already tried that name. No attempt was used.',
  IDEMPOTENCY_CONFLICT: 'That request conflicted with a previous submission. Refreshing session.',
  EMPTY_GUESS: 'Please enter a cricketer name before submitting.',
  VALIDATION_ERROR: 'Please check your entry and try again.',
  SESSION_NOT_FOUND: 'Your session expired or could not be found. Refreshing.',
  RATE_LIMITED: 'Too many requests right now. Please wait a moment before retrying.',
  CORS_FORBIDDEN: 'Extension origin is not authorized by the API server.',
};

function sanitizeServerMessage(code, rawMessage) {
  if (code && KNOWN_SAFE_MESSAGES[code]) {
    return KNOWN_SAFE_MESSAGES[code];
  }
  if (typeof rawMessage === 'string') {
    const trimmed = rawMessage.trim();
    if (trimmed.length > 0 && trimmed.length <= 180) {
      return trimmed;
    }
  }
  return 'Something went wrong while contacting Daily Cricket.';
}

export function classifyHttpError({ status, headers, body }) {
  const errObj = body && typeof body === 'object' ? body.error : null;
  const code =
    typeof errObj?.code === 'string' && errObj.code.trim()
      ? errObj.code.trim()
      : status === 429
        ? 'RATE_LIMITED'
        : status >= 500
          ? 'INTERNAL_ERROR'
          : 'API_ERROR';

  const requestId = typeof errObj?.requestId === 'string' ? errObj.requestId : null;
  const retryAfterSeconds = status === 429 ? parseRetryAfterSeconds(headers) : null;

  if (status === 429 || code === 'RATE_LIMITED') {
    const waitHint = retryAfterSeconds
      ? ` Please wait ${retryAfterSeconds}s and try again.`
      : ' Please wait a moment before retrying.';
    return new ApiError({
      kind: 'rate_limited',
      code: 'RATE_LIMITED',
      message: `Too many requests right now.${waitHint}`,
      status,
      requestId,
      retryAfterSeconds,
      retryable: true,
    });
  }

  if (status === 403 && code === 'CORS_FORBIDDEN') {
    return new ApiError({
      kind: 'cors_or_config',
      code,
      message: KNOWN_SAFE_MESSAGES.CORS_FORBIDDEN,
      status,
      requestId,
      retryable: false,
    });
  }

  if (code === 'PUZZLE_UNAVAILABLE') {
    return new ApiError({
      kind: 'api',
      code,
      message: KNOWN_SAFE_MESSAGES.PUZZLE_UNAVAILABLE,
      status,
      requestId,
      retryable: true,
    });
  }

  if (status >= 500) {
    return new ApiError({
      kind: 'server',
      code,
      message:
        code === 'DATABASE_NOT_READY'
          ? KNOWN_SAFE_MESSAGES.DATABASE_NOT_READY
          : 'The Daily Cricket API encountered a temporary error. Please retry.',
      status,
      requestId,
      retryable: true,
    });
  }

  return new ApiError({
    kind: 'api',
    code,
    message: sanitizeServerMessage(code, errObj?.message),
    status,
    requestId,
    retryable: false,
  });
}

export function classifyFetchError(error, { timedOut = false, isOffline = false } = {}) {
  if (error instanceof ApiError) {
    return error;
  }

  if (timedOut || error?.name === 'AbortError') {
    return new ApiError({
      kind: 'timeout',
      code: 'REQUEST_TIMEOUT',
      message: 'Request timed out while waiting for Daily Cricket. You can retry safely.',
      retryable: true,
    });
  }

  if (isOffline) {
    return new ApiError({
      kind: 'network',
      code: 'OFFLINE',
      message: 'You appear to be offline. Reconnect and retry without losing an attempt.',
      retryable: true,
    });
  }

  return new ApiError({
    kind: 'network',
    code: 'NETWORK_ERROR',
    message: 'Could not reach the Daily Cricket API. Check that the server is running and retry.',
    retryable: true,
  });
}
