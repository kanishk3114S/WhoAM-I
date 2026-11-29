export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 60,
  maxEntries = 5_000,
} = {}) {
  const store = new Map();
  let requestsSincePrune = 0;

  function pruneExpired(now) {
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }

    // Enforce bounded memory if store still exceeds maxEntries
    while (store.size > maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
    }
  }

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    requestsSincePrune += 1;
    if (requestsSincePrune >= 100 || store.size >= maxEntries) {
      requestsSincePrune = 0;
      pruneExpired(now);
    }

    const clientKey = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = store.get(clientKey);

    if (!entry || entry.resetAt <= now) {
      entry = {
        count: 0,
        resetAt: now + windowMs,
      };
    }

    entry.count += 1;
    store.set(clientKey, entry);

    const remaining = Math.max(0, maxRequests - entry.count);
    const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(maxRequests));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (entry.count > maxRequests) {
      res.setHeader('Retry-After', String(resetSeconds));
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please try again later.',
          requestId: req.requestId || null,
        },
      });
      return;
    }

    next();
  };
}

export const apiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
  maxEntries: 5_000,
});
