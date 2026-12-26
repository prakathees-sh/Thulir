import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import apiRoutes from './routes/index.js';
import { initializeApplicationDatabase } from './db/index.js';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Vercel invokes the exported Express app without running src/server.js.
// Initialize the schema once per warm function instance before serving routes.
let databaseReady;
app.use(async (_req, _res, next) => {
  try {
    databaseReady ||= initializeApplicationDatabase();
    await databaseReady;
    next();
  } catch (error) {
    databaseReady = undefined;
    next(error);
  }
});

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin/non-browser tools (curl, server health checks) and configured origins
      if (!origin || env.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError(`CORS origin not allowed: ${origin}`, 403, 'CORS_FORBIDDEN'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);

app.use(express.json({ limit: '1mb' }));

if (!env.isProduction) {
  app.use(requestLogger);
}

// Function filesystems are ephemeral on Vercel. Production images are served
// from object storage and must never rely on express.static here.
if (!env.isProduction) app.use('/uploads', express.static(env.uploadsDir));
app.use('/api', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
