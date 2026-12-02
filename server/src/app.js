import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import healthRoutes from './routes/health.routes.js';
import { createGameRouter } from './routes/game.routes.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { apiRateLimiter } from './middleware/rate-limit.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';

export function createApp({
  nowProvider = () => new Date(),
  rateLimiter = apiRateLimiter,
} = {}) {
  const app = express();

  app.disable('x-powered-by');
  // Do not trust X-Forwarded-For unless an explicit trusted reverse proxy is configured
  app.set('trust proxy', false);

  app.use(requestIdMiddleware);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  const corsOptions = {
    origin(origin, callback) {
      // Allow non-browser / direct curl / local tool requests without an Origin header
      if (!origin) {
        callback(null, true);
        return;
      }

      if (env.allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      const corsError = new Error('Origin not allowed by CORS');
      corsError.code = 'CORS_FORBIDDEN';
      corsError.statusCode = 403;
      callback(corsError);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Request-Id'],
  };

  app.use(cors(corsOptions));
  app.use(express.json({ limit: '16kb' }));

  // Health endpoints stay unthrottled for operational probes
  app.use('/health', healthRoutes);

  // Protect /api routes with bounded in-memory rate limiting
  app.use('/api', rateLimiter);
  app.use('/api/v1/games', createGameRouter({ nowProvider }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
