import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found.`,
      requestId: req.requestId || null,
    },
  });
}

export function errorHandler(err, req, res, _next) {
  const requestId = req.requestId || null;

  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON.',
        requestId,
      },
    });
    return;
  }

  if (err?.code === 'CORS_FORBIDDEN') {
    res.status(403).json({
      error: {
        code: 'CORS_FORBIDDEN',
        message: 'Origin is not allowed by CORS policy.',
        requestId,
      },
    });
    return;
  }

  const statusCode =
    Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;
  const errorCode = err?.code || 'INTERNAL_ERROR';

  console.error(
    `[error] [${requestId || 'no-request-id'}] ${req.method} ${req.originalUrl} (${errorCode}): ${
      err?.message || 'Unexpected error'
    }`
  );

  const safeMessage =
    statusCode >= 500
      ? env.isProduction
        ? 'Something went wrong'
        : err?.publicMessage || 'Internal server error'
      : err?.publicMessage || 'Request could not be processed';

  res.status(statusCode).json({
    error: {
      code: errorCode,
      message: safeMessage,
      requestId,
    },
  });
}
