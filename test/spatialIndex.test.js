import test from 'node:test';
import assert from 'node:assert/strict';
import { GridSpatialIndex, LinearScanIndex } from '../src/index.js';

function assertSameDriverIds(gridResults, linearResults, message) {
  assert.equal(gridResults.length, linearResults.length, message);
  for (let i = 0; i < gridResults.length; i += 1) {
    assert.equal(gridResults[i].driver.id, linearResults[i].driver.id, message);
    assert.ok(
      Math.abs(gridResults[i].distance - linearResults[i].distance) < 1e-9,
      `${message}: distance mismatch at index ${i}`
    );
  }
}

test('PDF Sample Example 1: query cell has enough drivers without expansion', () => {
  const drivers = [
    { id: 'A', x: 2, y: 2, available: true, vehicleType: 'bike' },
    { id: 'B', x: 5, y: 8, available: true, vehicleType: 'auto' },
    { id: 'C', x: 15, y: 3, available: true, vehicleType: 'cab' },
    { id: 'D', x: 22, y: 22, available: true, vehicleType: 'bike' },
    { id: 'E', x: 3, y: 15, available: true, vehicleType: 'auto' },
  ];

  const grid = new GridSpatialIndex(10);
  const linear = new LinearScanIndex();
  grid.insertMany(drivers);
  linear.insertMany(drivers);

  const { results, stats } = grid.findKNearestWithStats(4, 4, 2);
  const expected = linear.findKNearest(4, 4, 2);

  assert.deepEqual(
    results.map((r) => r.driver.id),
    ['A', 'B']
  );
  // Only 1 non-empty cell is inspected (ring 1 verifies no point lies within 4.12 > 4.0 border)
  assert.equal(stats.cellsChecked, 1);
  assertSameDriverIds(results, expected, 'Sample Example 1');
});

test('Zero ring expansion when k-th candidate is closer than cell boundary', () => {
  const drivers = [
    { id: 'A', x: 4, y: 5, available: true },
    { id: 'B', x: 5, y: 8, available: true },
    { id: 'C', x: 15, y: 3, available: true },
  ];

  const grid = new GridSpatialIndex(10);
  grid.insertMany(drivers);

  // From (5,5), distance to cell border is 5.0; A is 1.0 and B is 3.0 (< 5.0).
  const { results, stats } = grid.findKNearestWithStats(5, 5, 2);
  assert.deepEqual(
    results.map((r) => r.driver.id),
    ['A', 'B']
  );
  assert.equal(stats.ringsExpanded, 0);
  assert.equal(stats.cellsChecked, 1);
});

test('PDF Sample Example 2: expands to neighbor ring and sorts by actual distance', () => {
  const drivers = [
    { id: 'A', x: 2, y: 2, available: true, vehicleType: 'bike' },
    { id: 'B', x: 5, y: 8, available: true, vehicleType: 'auto' },
    { id: 'C', x: 15, y: 3, available: true, vehicleType: 'cab' },
    { id: 'D', x: 22, y: 22, available: true, vehicleType: 'bike' },
    { id: 'E', x: 3, y: 15, available: true, vehicleType: 'auto' },
  ];

  const grid = new GridSpatialIndex(10);
  const linear = new LinearScanIndex();
  grid.insertMany(drivers);
  linear.insertMany(drivers);

  const { results, stats } = grid.findKNearestWithStats(18, 2, 2);
  const expected = linear.findKNearest(18, 2, 2);

  assert.deepEqual(
    results.map((r) => r.driver.id),
    ['C', 'B']
  );
  assert.ok(stats.ringsExpanded >= 1);
  assertSameDriverIds(results, expected, 'Sample Example 2');
});

test('PDF Pre-Work Exercise: expands past query cell when boundary point is closer', () => {
  const drivers = [
    { id: 'W', x: 1, y: 1, available: true },
    { id: 'X', x: 3, y: 4, available: true },
    { id: 'Y', x: 7, y: 2, available: true },
    { id: 'Z', x: 9, y: 9, available: true },
    { id: 'Q', x: 12, y: 1, available: true },
  ];

  const grid = new GridSpatialIndex(5);
  const linear = new LinearScanIndex();
  grid.insertMany(drivers);
  linear.insertMany(drivers);

  // Even though cell (0,0) has W and X, Y(7,2) in cell (1,0) is closer to (4,4) than W(1,1).
  const { results, stats } = grid.findKNearestWithStats(4, 4, 2);
  const expected = linear.findKNearest(4, 4, 2);

  assert.deepEqual(
    results.map((r) => r.driver.id),
    ['X', 'Y']
  );
  assert.ok(stats.ringsExpanded >= 1);
  assertSameDriverIds(results, expected, 'Pre-work Exercise');
});

test('Exact cell-boundary correctness when query is near a cell edge', () => {
  const drivers = [
    { id: 'far-inside', x: 0.1, y: 5, available: true },
    { id: 'near-across-border', x: 10.1, y: 5, available: true },
  ];

  const grid = new GridSpatialIndex(10);
  grid.insertMany(drivers);

  const results = grid.findKNearest(9.9, 5, 1);
  assert.equal(results[0].driver.id, 'near-across-border');
});

test('Dynamic driver updates: move across cells, availability toggle, and removal', () => {
  const grid = new GridSpatialIndex(10);
  const linear = new LinearScanIndex();

  const initial = [
    { id: 'd1', x: 2, y: 2, available: true, vehicleType: 'bike' },
    { id: 'd2', x: 25, y: 25, available: true, vehicleType: 'cab' },
    { id: 'd3', x: 6, y: 6, available: false, vehicleType: 'bike' },
  ];
  grid.insertMany(initial);
  linear.insertMany(initial);

  // Filter by availableOnly and vehicleType
  assert.deepEqual(
    grid.findKNearest(5, 5, 2, { availableOnly: true, vehicleType: 'bike' }).map((r) => r.driver.id),
    ['d1']
  );

  // Move d2 right next to (5,5) and enable d3
  grid.updateLocation('d2', 5.2, 5.2);
  linear.updateLocation('d2', 5.2, 5.2);
  grid.setAvailability('d3', true);
  linear.setAvailability('d3', true);

  assertSameDriverIds(
    grid.findKNearest(5, 5, 3, { availableOnly: true }),
    linear.findKNearest(5, 5, 3, { availableOnly: true }),
    'After updateLocation and setAvailability'
  );

  // Remove d2 and verify grid bounds/buckets stay consistent
  assert.equal(grid.remove('d2'), true);
  assert.equal(linear.remove('d2'), true);
  assert.equal(grid.size, 2);

  assertSameDriverIds(
    grid.findKNearest(5, 5, 5),
    linear.findKNearest(5, 5, 5),
    'After remove'
  );
});

test('Edge cases: empty grid, k=0, k > n, negative coordinates, sparse far drivers', () => {
  const grid = new GridSpatialIndex(5);
  assert.deepEqual(grid.findKNearest(0, 0, 3), []);

  grid.insert({ id: 'neg1', x: -12, y: -7, available: true });
  grid.insert({ id: 'far1', x: 100000, y: 100000, available: true });

  assert.deepEqual(grid.findKNearest(0, 0, 0), []);

  const linear = new LinearScanIndex();
  linear.insertMany(grid.getAllDrivers());

  assertSameDriverIds(
    grid.findKNearest(-10, -8, 10),
    linear.findKNearest(-10, -8, 10),
    'Sparse & negative coordinates with k > n'
  );
});

test('100% equivalence with LinearScanIndex across 1,000 uniform and clustered drivers', () => {
  // Deterministic LCG PRNG for reproducible tests
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const types = ['bike', 'auto', 'cab'];
  const drivers = [];
  for (let i = 0; i < 800; i += 1) {
    drivers.push({
      id: `u-${i}`,
      x: rand() * 100,
      y: rand() * 100,
      available: rand() > 0.2,
      vehicleType: types[i % types.length],
    });
  }
  // Add a tight cluster around (50, 50)
  for (let i = 0; i < 200; i += 1) {
    drivers.push({
      id: `c-${i}`,
      x: 48 + rand() * 4,
      y: 48 + rand() * 4,
      available: rand() > 0.2,
      vehicleType: types[i % types.length],
    });
  }

  const grid = new GridSpatialIndex(5);
  const linear = new LinearScanIndex();
  grid.insertMany(drivers);
  linear.insertMany(drivers);

  for (let q = 0; q < 50; q += 1) {
    const qx = rand() * 110 - 5;
    const qy = rand() * 110 - 5;
    const k = [1, 3, 10][q % 3];
    const options =
      q % 4 === 0
        ? { availableOnly: true, vehicleType: 'bike' }
        : { availableOnly: q % 2 === 0 };

    const gridRes = grid.findKNearest(qx, qy, k, options);
    const linearRes = linear.findKNearest(qx, qy, k, options);
    assertSameDriverIds(gridRes, linearRes, `Query #${q} at (${qx.toFixed(2)}, ${qy.toFixed(2)})`);
  }
});

test('Input validation throws descriptive errors', () => {
  assert.throws(() => new GridSpatialIndex(0), /positive finite/);
  assert.throws(() => new GridSpatialIndex(-5), /positive finite/);

  const grid = new GridSpatialIndex(10);
  assert.throws(() => grid.insert({ x: 1, y: 2 }), /valid id/);
  assert.throws(() => grid.insert({ id: 'd1', x: NaN, y: 2 }), /finite numbers/);
  assert.throws(() => grid.findKNearest(0, 0, -1), /non-negative integer/);
});
