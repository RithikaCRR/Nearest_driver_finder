import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { createApiRouter } from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

export function createApp(store) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.use('/api', createApiRouter(store));

  if (fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    const statusCode = err.statusCode ?? 500;
    res.status(statusCode).json({ error: err.message || 'Internal server error' });
  });

  return app;
}
