import test from 'node:test';
import assert from 'node:assert/strict';
import { runComparisonCase, runFullBenchmarkSuite } from '../src/benchmark/runBenchmark.js';

test('Benchmark comparison case reports exact parity and valid timing metrics', () => {
  const result = runComparisonCase({
    driverCount: 500,
    cellSize: 10,
    distribution: 'uniform',
    queryCount: 25,
    k: 5,
  });

  assert.equal(result.driverCount, 500);
  assert.equal(result.exactMatch, true);
  assert.ok(result.linearAvgMs > 0);
  assert.ok(result.gridAvgMs > 0);
  assert.ok(result.gridAvgEvaluated < result.linearAvgEvaluated);
});

test('Full benchmark suite produces scaling, cellSizeTradeoff, and distributions', () => {
  const suite = runFullBenchmarkSuite({
    scalingCounts: [200, 400],
    cellSizes: [5, 10],
    queryCount: 15,
    k: 3,
  });

  assert.equal(suite.scaling.length, 2);
  assert.equal(suite.cellSizeTradeoff.length, 2);
  assert.equal(suite.distributions.length, 2);
  assert.ok(suite.scaling.every((row) => row.exactMatch));
});
