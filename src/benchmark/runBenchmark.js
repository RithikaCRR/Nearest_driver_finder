import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import { GridSpatialIndex } from '../algorithm/gridIndex.js';
import { LinearScanIndex } from '../algorithm/linearScan.js';
import { generateSimulatedDrivers } from '../data/driverGenerator.js';

function createQueryPoints(count, bounds, seed = 9001) {
  let state = seed >>> 0;

  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const queries = new Array(count);

  for (let i = 0; i < count; i += 1) {
    queries[i] = {
      x: Math.round(rand() * bounds * 1000) / 1000,
      y: Math.round(rand() * bounds * 1000) / 1000,
    };
  }

  return queries;
}

function percentile(values, p) {
  if (values.length === 0) return 0;

  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * p;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);

  if (lower === upper) return sorted[lower];

  return (
    sorted[lower] +
    (sorted[upper] - sorted[lower]) * (position - lower)
  );
}

function median(values) {
  return percentile(values, 0.5);
}

function round(value, digits = 4) {
  return Number(value.toFixed(digits));
}

function warmup(index, queries, k, options) {
  const limit = Math.min(30, queries.length);

  for (let i = 0; i < limit; i += 1) {
    index.findKNearest(
      queries[i].x,
      queries[i].y,
      k,
      options
    );
  }
}

function measureQueries(index, queries, k, options) {
  const latencies = [];

  let totalMs = 0;

  // Measure individual query latency.
  for (let i = 0; i < queries.length; i += 1) {
    const q = queries[i];

    const start = performance.now();

    index.findKNearest(q.x, q.y, k, options);

    const elapsed = performance.now() - start;

    latencies.push(elapsed);
    totalMs += elapsed;
  }

  // Collect algorithm statistics separately.
  let totalCellsChecked = 0;
  let totalCandidates = 0;
  let totalRings = 0;

  for (let i = 0; i < queries.length; i += 1) {
    const q = queries[i];

    const { stats } = index.findKNearestWithStats(
      q.x,
      q.y,
      k,
      options
    );

    totalCellsChecked += stats.cellsChecked;
    totalCandidates += stats.candidatesEvaluated;
    totalRings += stats.ringsExpanded;
  }

  return {
    totalMs,
    avgMs: totalMs / queries.length,
    medianMs: median(latencies),
    p95Ms: percentile(latencies, 0.95),

    latencies,

    avgCellsChecked: totalCellsChecked / queries.length,
    avgCandidatesEvaluated: totalCandidates / queries.length,
    avgRingsExpanded: totalRings / queries.length,
  };
}

function verifyParity(gridIndex, linearIndex, queries, k, options) {
  for (let i = 0; i < queries.length; i += 1) {
    const q = queries[i];

    const gridResults = gridIndex.findKNearest(
      q.x,
      q.y,
      k,
      options
    );

    const linearResults = linearIndex.findKNearest(
      q.x,
      q.y,
      k,
      options
    );

    if (gridResults.length !== linearResults.length) {
      return false;
    }

    for (let j = 0; j < gridResults.length; j += 1) {
      if (
        gridResults[j].driver.id !==
        linearResults[j].driver.id
      ) {
        return false;
      }
    }
  }

  return true;
}

function buildIndex(IndexClass, drivers, cellSize) {
  const index = IndexClass === GridSpatialIndex
    ? new IndexClass(cellSize)
    : new IndexClass();

  const start = performance.now();

  index.insertMany(drivers);

  const buildTimeMs = performance.now() - start;

  return {
    index,
    buildTimeMs,
  };
}

export function runComparisonCase({
  driverCount,
  cellSize = 5,
  bounds = 100,
  distribution = 'uniform',
  queryCount = 150,
  k = 5,
  availableOnly = true,
  trials = 5,
}) {
  if (!Number.isInteger(driverCount) || driverCount <= 0) {
    throw new Error('driverCount must be a positive integer');
  }

  if (!Number.isInteger(queryCount) || queryCount <= 0) {
    throw new Error('queryCount must be a positive integer');
  }

  if (!Number.isInteger(trials) || trials <= 0) {
    throw new Error('trials must be a positive integer');
  }

  if (!Number.isInteger(k) || k <= 0) {
    throw new Error('k must be a positive integer');
  }

  const drivers = generateSimulatedDrivers({
    count: driverCount,
    bounds,
    distribution,
    seed: 2026 + driverCount,
  });

  const queries = createQueryPoints(
    queryCount,
    bounds,
    9001 + driverCount
  );

  const options = { availableOnly };

  const gridBuild = buildIndex(
    GridSpatialIndex,
    drivers,
    cellSize
  );

  const linearBuild = buildIndex(
    LinearScanIndex,
    drivers,
    cellSize
  );

  const grid = gridBuild.index;
  const linear = linearBuild.index;

  const exactMatch = verifyParity(
    grid,
    linear,
    queries,
    k,
    options
  );

  if (!exactMatch) {
    throw new Error(
      `Parity check failed for driverCount=${driverCount}, ` +
      `cellSize=${cellSize}, distribution=${distribution}`
    );
  }

  warmup(grid, queries, k, options);
  warmup(linear, queries, k, options);

  const gridTrials = [];
  const linearTrials = [];

  const allGridLatencies = [];
  const allLinearLatencies = [];

  // Alternate execution order to reduce order-related bias.
  for (let trial = 0; trial < trials; trial += 1) {
    let gridMetrics;
    let linearMetrics;

    if (trial % 2 === 0) {
      linearMetrics = measureQueries(
        linear,
        queries,
        k,
        options
      );

      gridMetrics = measureQueries(
        grid,
        queries,
        k,
        options
      );
    } else {
      gridMetrics = measureQueries(
        grid,
        queries,
        k,
        options
      );

      linearMetrics = measureQueries(
        linear,
        queries,
        k,
        options
      );
    }

    gridTrials.push(gridMetrics);
    linearTrials.push(linearMetrics);

    allGridLatencies.push(...gridMetrics.latencies);
    allLinearLatencies.push(...linearMetrics.latencies);
  }

  const linearAvgMs = median(
    linearTrials.map((trial) => trial.avgMs)
  );

  const gridAvgMs = median(
    gridTrials.map((trial) => trial.avgMs)
  );

  const speedup = gridAvgMs > 0
    ? linearAvgMs / gridAvgMs
    : 0;

  const latencyReductionPct = linearAvgMs > 0
    ? ((linearAvgMs - gridAvgMs) / linearAvgMs) * 100
    : 0;

  const linearMedianMs = median(allLinearLatencies);
  const gridMedianMs = median(allGridLatencies);

  const linearP95Ms = percentile(allLinearLatencies, 0.95);
  const gridP95Ms = percentile(allGridLatencies, 0.95);

  const average = (items, key) =>
    items.reduce((sum, item) => sum + item[key], 0) /
    items.length;

  return {
    driverCount,
    cellSize,
    distribution,
    queryCount,
    k,
    trials,

    nonEmptyCells: grid.nonEmptyCellCount,

    // Existing fields retained for frontend compatibility.
    linearAvgMs: round(linearAvgMs),
    gridAvgMs: round(gridAvgMs),

    speedup: round(speedup, 2),
    latencyReductionPct: round(latencyReductionPct, 2),

    linearAvgEvaluated: round(
      average(linearTrials, 'avgCandidatesEvaluated'),
      1
    ),

    gridAvgEvaluated: round(
      average(gridTrials, 'avgCandidatesEvaluated'),
      1
    ),

    gridAvgCellsChecked: round(
      average(gridTrials, 'avgCellsChecked'),
      2
    ),

    gridAvgRingsExpanded: round(
      average(gridTrials, 'avgRingsExpanded'),
      2
    ),

    // New latency measurements.
    linearMedianMs: round(linearMedianMs, 6),
    gridMedianMs: round(gridMedianMs, 6),

    linearP95Ms: round(linearP95Ms, 6),
    gridP95Ms: round(gridP95Ms, 6),

    // Index construction measurements.
    linearBuildMs: round(linearBuild.buildTimeMs, 4),
    gridBuildMs: round(gridBuild.buildTimeMs, 4),

    exactMatch,
  };
}

export function runFullBenchmarkSuite({
  scalingCounts = [1000, 5000, 10000, 20000, 50000],
  cellSizes = [1, 2, 5, 10, 25, 50],
  queryCount = 150,
  k = 5,
  trials = 5,
} = {}) {
  const scaling = scalingCounts.map((driverCount) =>
    runComparisonCase({
      driverCount,
      cellSize: 5,
      distribution: 'uniform',
      queryCount,
      k,
      trials,
    })
  );

  const cellSizeTradeoff = cellSizes.map((cellSize) =>
    runComparisonCase({
      driverCount: 5000,
      cellSize,
      distribution: 'uniform',
      queryCount,
      k,
      trials,
    })
  );

  const distributions = ['uniform', 'clustered'].map(
    (distribution) =>
      runComparisonCase({
        driverCount: 5000,
        cellSize: 5,
        distribution,
        queryCount,
        k,
        trials,
      })
  );

  return {
    generatedAt: new Date().toISOString(),

    config: {
      bounds: 100,
      k,
      queryCount,
      trials,
      availableOnly: true,
    },

    scaling,
    cellSizeTradeoff,
    distributions,
  };
}

async function main() {
  console.log('\nRunning benchmark suite...');
  console.log('Trials: 5 | Queries per trial: 150');

  const results = runFullBenchmarkSuite();

  console.log('\n=== 1. Scaling Benchmark ===');

  console.table(
    results.scaling.map((r) => ({
      Drivers: r.driverCount,
      'Linear Avg (ms)': r.linearAvgMs,
      'Grid Avg (ms)': r.gridAvgMs,
      Speedup: `${r.speedup}x`,
      'Grid P95 (ms)': r.gridP95Ms,
      'Linear P95 (ms)': r.linearP95Ms,
      'Grid Build (ms)': r.gridBuildMs,
      'Linear Build (ms)': r.linearBuildMs,
      Parity: r.exactMatch ? 'PASS' : 'FAIL',
    }))
  );

  console.log('\n=== 2. Cell Size Trade-Off ===');

  console.table(
    results.cellSizeTradeoff.map((r) => ({
      'Cell Size': r.cellSize,
      'Non-Empty Cells': r.nonEmptyCells,
      'Grid Avg (ms)': r.gridAvgMs,
      'Speedup': `${r.speedup}x`,
      'Grid Scanned': r.gridAvgEvaluated,
      'Cells Checked': r.gridAvgCellsChecked,
      'Avg Rings': r.gridAvgRingsExpanded,
    }))
  );

  console.log('\n=== 3. Distribution Comparison ===');

  console.table(
    results.distributions.map((r) => ({
      Distribution: r.distribution,
      'Linear Avg (ms)': r.linearAvgMs,
      'Grid Avg (ms)': r.gridAvgMs,
      Speedup: `${r.speedup}x`,
      'Grid P95 (ms)': r.gridP95Ms,
      'Grid Scanned': r.gridAvgEvaluated,
      'Cells Checked': r.gridAvgCellsChecked,
    }))
  );

  const __dirname = path.dirname(
    fileURLToPath(import.meta.url)
  );

  const outPath = path.resolve(
    __dirname,
    'benchmark-results.json'
  );

  await fs.writeFile(
    outPath,
    JSON.stringify(results, null, 2),
    'utf8'
  );

  console.log(`\nSaved benchmark results to ${outPath}`);
  console.log('\nBenchmark completed successfully.');
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((err) => {
    console.error('Benchmark failed:', err);
    process.exit(1);
  });
}