import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DriverStore } from '../src/data/driverStore.js';
import { createApp } from '../src/server/app.js';

async function startTestServer() {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ndf-api-test-'));
  const dataFilePath = path.join(tempDir, 'drivers.json');
  const store = new DriverStore({
    dataFilePath,
    cellSize: 5,
    bounds: 100,
    distribution: 'uniform',
  });
  await store.init({ defaultCount: 500 });

  const app = createApp(store);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  return {
    baseUrl,
    store,
    cleanup: async () => {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(tempDir, { recursive: true, force: true });
    },
  };
}

test('API end-to-end flow: health, match, add, move, availability, delete, reseed', async (t) => {
  const ctx = await startTestServer();
  t.after(ctx.cleanup);

  // 1. Health check
  const healthRes = await fetch(`${ctx.baseUrl}/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.totalDrivers, 500);
  assert.equal(health.cellSize, 5);

  // 2. Match nearest 5 available drivers with linear comparison
  const matchRes = await fetch(`${ctx.baseUrl}/match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ x: 42.5, y: 61.2, k: 5, availableOnly: true, compareWithLinear: true }),
  });
  assert.equal(matchRes.status, 200);
  const matchData = await matchRes.json();
  assert.equal(matchData.matches.length, 5);
  assert.equal(matchData.comparison.exactMatch, true);
  assert.ok(matchData.gridStats.cellsChecked > 0);
  assert.ok(matchData.matches.every((m) => m.driver.available === true));

  // 3. Filter by vehicleType
  const bikeRes = await fetch(`${ctx.baseUrl}/match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ x: 20, y: 20, k: 3, vehicleType: 'bike' }),
  });
  assert.equal(bikeRes.status, 200);
  const bikeData = await bikeRes.json();
  assert.equal(bikeData.comparison.exactMatch, true);
  assert.ok(bikeData.matches.every((m) => m.driver.vehicleType === 'bike'));

  // 4. Add custom driver right at pickup (10, 10)
  const addRes = await fetch(`${ctx.baseUrl}/drivers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'DRV-VIP-1',
      name: 'Vipul R.',
      x: 10.01,
      y: 10.01,
      vehicleType: 'cab',
      available: true,
    }),
  });
  assert.equal(addRes.status, 201);

  const vipMatchRes = await fetch(`${ctx.baseUrl}/match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ x: 10, y: 10, k: 1, vehicleType: 'cab' }),
  });
  const vipMatch = await vipMatchRes.json();
  assert.equal(vipMatch.matches[0].driver.id, 'DRV-VIP-1');

  // 5. Mark unavailable -> excluded when availableOnly=true
  const availRes = await fetch(`${ctx.baseUrl}/drivers/DRV-VIP-1/availability`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ available: false }),
  });
  assert.equal(availRes.status, 200);

  const afterAvailRes = await fetch(`${ctx.baseUrl}/match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ x: 10, y: 10, k: 1, availableOnly: true }),
  });
  const afterAvail = await afterAvailRes.json();
  assert.notEqual(afterAvail.matches[0].driver.id, 'DRV-VIP-1');

  // 6. Move location & re-enable
  await fetch(`${ctx.baseUrl}/drivers/DRV-VIP-1/availability`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ available: true }),
  });
  const moveRes = await fetch(`${ctx.baseUrl}/drivers/DRV-VIP-1/location`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ x: 88.01, y: 88.01 }),
  });
  assert.equal(moveRes.status, 200);

  const movedMatchRes = await fetch(`${ctx.baseUrl}/match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ x: 88, y: 88, k: 1 }),
  });
  const movedMatch = await movedMatchRes.json();
  assert.equal(movedMatch.matches[0].driver.id, 'DRV-VIP-1');

  // 7. Delete driver & 404 check
  const delRes = await fetch(`${ctx.baseUrl}/drivers/DRV-VIP-1`, { method: 'DELETE' });
  assert.equal(delRes.status, 200);

  const notFoundRes = await fetch(`${ctx.baseUrl}/drivers/DRV-VIP-1`, { method: 'DELETE' });
  assert.equal(notFoundRes.status, 404);

  // 8. Reseed dataset with clustered distribution
  const seedRes = await fetch(`${ctx.baseUrl}/drivers/seed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count: 250, cellSize: 10, distribution: 'clustered' }),
  });
  assert.equal(seedRes.status, 200);
  const seeded = await seedRes.json();
  assert.equal(seeded.status.totalDrivers, 250);
  assert.equal(seeded.status.cellSize, 10);
  assert.equal(seeded.status.distribution, 'clustered');

  // 9. Validation check
  const badRes = await fetch(`${ctx.baseUrl}/match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ x: 'bad', y: 10, k: 5 }),
  });
  assert.equal(badRes.status, 400);
});

test('POST /drivers/reset-availability sets all busy drivers to available', async (t) => {
  const ctx = await startTestServer();
  t.after(ctx.cleanup);

  const { drivers } = ctx.store.listDrivers({ limit: 100 });
  for (const d of drivers.slice(0, 40)) await ctx.store.updateDriverAvailability(d.id, false);
  const before = ctx.store.getStatus();
  const busyBefore = before.totalDrivers - before.availableDrivers;
  assert.ok(busyBefore >= 40);

  const res = await fetch(`${ctx.baseUrl}/drivers/reset-availability`, { method: 'POST' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.resetCount, busyBefore);
  assert.equal(body.status.availableDrivers, before.totalDrivers);

  const again = await (await fetch(`${ctx.baseUrl}/drivers/reset-availability`, { method: 'POST' })).json();
  assert.equal(again.resetCount, 0);
});
