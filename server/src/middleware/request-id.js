import crypto from 'node:crypto';

const VALID_REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export function requestIdMiddleware(req, res, next) {
  const incoming = req.get('X-Request-Id');
  const requestId =
    typeof incoming === 'string' && VALID_REQUEST_ID_REGEX.test(incoming.trim())
      ? incoming.trim()
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
