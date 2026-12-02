import { postJson } from './api-client.js';

export function createRequestId() {
  return crypto.randomUUID();
}

export async function startDailyGame({ installationId }, options = {}) {
  const sender = options.postJsonImpl || postJson;
  return sender('/games/daily/start', { installationId }, options);
}

export async function submitDailyGuess(
  { installationId, sessionId, guess, requestId },
  options = {}
) {
  const sender = options.postJsonImpl || postJson;
  return sender(
    '/games/daily/guess',
    {
      installationId,
      sessionId,
      guess,
      requestId,
    },
    options
  );
}
