import app from './app.js';
import { env } from './config/env.js';
import { closeDatabase, initializeApplicationDatabase } from './db/index.js';

let server;

const startServer = async () => {
  await initializeApplicationDatabase();
  server = app.listen(env.port, () => {
    console.log(`${env.appName} API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });
};

const shutdown = (signal) => {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);

  if (server) {
    server.close(() => {
      void closeDatabase().finally(() => process.exit(0));
    });
  } else {
    void closeDatabase().finally(() => process.exit(0));
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer().catch((error) => {
  console.error(`${env.appName} API startup failed: ${error.message}`);
  process.exitCode = 1;
});
