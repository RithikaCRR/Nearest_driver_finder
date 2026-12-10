import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DriverStore } from '../data/driverStore.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataFilePath = path.resolve(__dirname, '../../data/drivers.json');
const PORT = Number(process.env.PORT ?? 3001);

async function start() {
  const store = new DriverStore({
    dataFilePath,
    cellSize: 5,
    bounds: 100,
    distribution: 'uniform',
  });
  await store.init({ defaultCount: 5000 });

  const app = createApp(store);
  app.listen(PORT, () => {
    const status = store.getStatus();
    console.log(
      `NearestDriverFinder API running on http://localhost:${PORT} ` +
        `(${status.totalDrivers} drivers, cellSize=${status.cellSize}, cells=${status.nonEmptyCells})`
    );
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
