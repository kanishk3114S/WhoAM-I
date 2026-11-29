import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';

async function startServer() {
  await connectDB();

  const server = app.listen(env.port, () => {
    console.info(
      `[server] Daily Cricket API listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = async (signal) => {
    console.info(`[server] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('[server] Fatal startup error:', error);
  process.exit(1);
});
