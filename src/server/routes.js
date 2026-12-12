import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BENCHMARK_PATH = path.resolve(__dirname, '../benchmark/benchmark-results.json');
const VALID_VEHICLES = new Set(['bike', 'auto', 'cab']);

function parseVehicleType(value) {
  if (value === undefined || value === null || value === '') return null;
  if (!VALID_VEHICLES.has(value)) {
    throw new Error("vehicleType must be 'bike', 'auto', or 'cab'.");
  }
  return value;
}

export function createApiRouter(store) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true, ...store.getStatus() });
  });

  router.get('/benchmark', async (_req, res, next) => {
    try {
      const raw = await fs.readFile(BENCHMARK_PATH, 'utf8');
      return res.json(JSON.parse(raw));
    } catch (err) {
      if (err.code === 'ENOENT') {
        return res.status(404).json({ error: 'Benchmark results not generated yet.' });
      }
      return next(err);
    }
  });

  router.get('/drivers', (req, res, next) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit ?? 200), 1), 20000);
      const offset = Math.max(Number(req.query.offset ?? 0), 0);
      const availableOnly = req.query.availableOnly === 'true';
      const vehicleType = parseVehicleType(req.query.vehicleType);

      const result = store.listDrivers({ limit, offset, availableOnly, vehicleType });
      res.json({ ...result, status: store.getStatus() });
    } catch (err) {
      err.statusCode = 400;
      next(err);
    }
  });

  router.post('/drivers', async (req, res, next) => {
    try {
      const { id, name, x, y, vehicleType, rating, available } = req.body ?? {};
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return res.status(400).json({ error: 'x and y must be finite numbers.' });
      }
      const parsedType = parseVehicleType(vehicleType ?? 'bike');
      const driver = await store.addDriver({
        id,
        name,
        x,
        y,
        vehicleType: parsedType,
        rating: Number.isFinite(rating) ? rating : 4.8,
        available: available !== undefined ? Boolean(available) : true,
      });
      return res.status(201).json({ driver, status: store.getStatus() });
    } catch (err) {
      err.statusCode = 400;
      return next(err);
    }
  });

  router.patch('/drivers/:id/location', async (req, res, next) => {
    try {
      const { x, y } = req.body ?? {};
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return res.status(400).json({ error: 'x and y must be finite numbers.' });
      }
      const driver = await store.updateDriverLocation(req.params.id, x, y);
      if (!driver) {
        return res.status(404).json({ error: `Driver '${req.params.id}' not found.` });
      }
      return res.json({ driver });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/drivers/:id/availability', async (req, res, next) => {
    try {
      const { available } = req.body ?? {};
      if (typeof available !== 'boolean') {
        return res.status(400).json({ error: 'available must be a boolean.' });
      }
      const driver = await store.updateDriverAvailability(req.params.id, available);
      if (!driver) {
        return res.status(404).json({ error: `Driver '${req.params.id}' not found.` });
      }
      return res.json({ driver });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/drivers/:id', async (req, res, next) => {
    try {
      const removed = await store.removeDriver(req.params.id);
      if (!removed) {
        return res.status(404).json({ error: `Driver '${req.params.id}' not found.` });
      }
      return res.json({ removed: true, status: store.getStatus() });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/drivers/reset-availability', async (_req, res, next) => {
    try {
      return res.json(await store.resetAllAvailable());
    } catch (err) {
      return next(err);
    }
  });

  router.post('/drivers/seed', async (req, res, next) => {
    try {
      const {
        count = 5000,
        cellSize = store.gridIndex.cellSize,
        bounds = store.bounds,
        distribution = store.distribution,
        seed = 2026,
      } = req.body ?? {};

      if (!Number.isInteger(count) || count < 1 || count > 50000) {
        return res.status(400).json({ error: 'count must be an integer between 1 and 50000.' });
      }
      if (!Number.isFinite(cellSize) || cellSize <= 0) {
        return res.status(400).json({ error: 'cellSize must be a positive finite number.' });
      }

      const status = await store.reseed({ count, cellSize, bounds, distribution, seed });
      return res.json({ status });
    } catch (err) {
      err.statusCode = 400;
      return next(err);
    }
  });

  router.post('/match', (req, res, next) => {
    try {
      const {
        x,
        y,
        k = 5,
        availableOnly = true,
        vehicleType = null,
        compareWithLinear = true,
        includeVisitedCells = false,
      } = req.body ?? {};

      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return res.status(400).json({ error: 'Pickup coordinates x and y must be finite numbers.' });
      }
      if (!Number.isInteger(k) || k < 1 || k > 100) {
        return res.status(400).json({ error: 'k must be an integer between 1 and 100.' });
      }

      const parsedType = parseVehicleType(vehicleType);
      const matchResult = store.matchNearest({
        x,
        y,
        k,
        availableOnly,
        vehicleType: parsedType,
        compareWithLinear: Boolean(compareWithLinear),
        includeVisitedCells: Boolean(includeVisitedCells),
      });

      return res.json(matchResult);
    } catch (err) {
      err.statusCode = 400;
      return next(err);
    }
  });

  return router;
}
