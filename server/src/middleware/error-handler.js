import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found.`,
    },
  });
}

export function errorHandler(err, req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON.',
      },
    });
    return;
  }

  if (err?.code === 'CORS_FORBIDDEN') {
    res.status(403).json({
      error: {
        code: 'CORS_FORBIDDEN',
        message: 'Origin is not allowed by CORS policy.',
      },
    });
    return;
  }

  const statusCode =
    Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;

  console.error(`[error] ${req.method} ${req.originalUrl}:`, err?.message || err);

  const message =
    env.isProduction && statusCode >= 500
      ? 'Something went wrong'
      : err?.publicMessage || 'Internal server error';

  res.status(statusCode).json({
    error: {
      code: err?.code || 'INTERNAL_ERROR',
      message,
    },
  });
}
