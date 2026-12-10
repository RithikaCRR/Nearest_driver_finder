import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

function measureQueries(index, queries, k, options) {
  // Warmup pass for V8 JIT
  const warmupLimit = Math.min(20, queries.length);
  for (let i = 0; i < warmupLimit; i += 1) {
    index.findKNearest(queries[i].x, queries[i].y, k, options);
  }

  let totalCellsChecked = 0;
  let totalCandidates = 0;
  let totalRings = 0;

  // Measure query latency using stats-free hot loop first, then collect telemetry
  const startNs = process.hrtime.bigint();
  for (let i = 0; i < queries.length; i += 1) {
    index.findKNearest(queries[i].x, queries[i].y, k, options);
  }
  const elapsedNs = process.hrtime.bigint() - startNs;

  for (let i = 0; i < queries.length; i += 1) {
    const { stats } = index.findKNearestWithStats(queries[i].x, queries[i].y, k, options);
    totalCellsChecked += stats.cellsChecked;
    totalCandidates += stats.candidatesEvaluated;
    totalRings += stats.ringsExpanded;
  }

  const totalMs = Number(elapsedNs) / 1e6;
  return {
    totalMs,
    avgMs: totalMs / queries.length,
    avgCellsChecked: totalCellsChecked / queries.length,
    avgCandidatesEvaluated: totalCandidates / queries.length,
    avgRingsExpanded: totalRings / queries.length,
  };
}

function verifyParity(gridIndex, linearIndex, queries, k, options) {
  for (let i = 0; i < queries.length; i += 1) {
    const q = queries[i];
    const g = gridIndex.findKNearest(q.x, q.y, k, options);
    const l = linearIndex.findKNearest(q.x, q.y, k, options);
    if (g.length !== l.length) return false;
    for (let j = 0; j < g.length; j += 1) {
      if (g[j].driver.id !== l[j].driver.id) return false;
    }
  }
  return true;
}

export function runComparisonCase({
  driverCount,
  cellSize = 5,
  bounds = 100,
  distribution = 'uniform',
  queryCount = 150,
  k = 5,
  availableOnly = true,
}) {
  const drivers = generateSimulatedDrivers({
    count: driverCount,
    bounds,
    distribution,
    seed: 2026 + driverCount,
  });
  const queries = createQueryPoints(queryCount, bounds, 9001 + driverCount);
  const options = { availableOnly };

  const grid = new GridSpatialIndex(cellSize);
  const linear = new LinearScanIndex();
  grid.insertMany(drivers);
  linear.insertMany(drivers);

  const exactMatch = verifyParity(grid, linear, queries, k, options);
  if (!exactMatch) {
    throw new Error(
      `Parity check failed for driverCount=${driverCount}, cellSize=${cellSize}, distribution=${distribution}`
    );
  }

  const linearMetrics = measureQueries(linear, queries, k, options);
  const gridMetrics = measureQueries(grid, queries, k, options);

  const speedup = linearMetrics.avgMs / gridMetrics.avgMs;
  const latencyReductionPct =
    ((linearMetrics.avgMs - gridMetrics.avgMs) / linearMetrics.avgMs) * 100;

  return {
    driverCount,
    cellSize,
    distribution,
    queryCount,
    k,
    nonEmptyCells: grid.nonEmptyCellCount,
    linearAvgMs: Number(linearMetrics.avgMs.toFixed(4)),
    gridAvgMs: Number(gridMetrics.avgMs.toFixed(4)),
    speedup: Number(speedup.toFixed(2)),
    latencyReductionPct: Number(latencyReductionPct.toFixed(2)),
    linearAvgEvaluated: Number(linearMetrics.avgCandidatesEvaluated.toFixed(1)),
    gridAvgEvaluated: Number(gridMetrics.avgCandidatesEvaluated.toFixed(1)),
    gridAvgCellsChecked: Number(gridMetrics.avgCellsChecked.toFixed(2)),
    gridAvgRingsExpanded: Number(gridMetrics.avgRingsExpanded.toFixed(2)),
    exactMatch,
  };
}

export function runFullBenchmarkSuite({
  scalingCounts = [1000, 5000, 20000],
  cellSizes = [1, 2, 5, 10, 25, 50],
  queryCount = 150,
  k = 5,
} = {}) {
  const scaling = scalingCounts.map((driverCount) =>
    runComparisonCase({
      driverCount,
      cellSize: 5,
      distribution: 'uniform',
      queryCount,
      k,
    })
  );

  const cellSizeTradeoff = cellSizes.map((cellSize) =>
    runComparisonCase({
      driverCount: 5000,
      cellSize,
      distribution: 'uniform',
      queryCount,
      k,
    })
  );

  const distributions = ['uniform', 'clustered'].map((distribution) =>
    runComparisonCase({
      driverCount: 5000,
      cellSize: 5,
      distribution,
      queryCount,
      k,
    })
  );

  return {
    generatedAt: new Date().toISOString(),
    config: { bounds: 100, k, queryCount, availableOnly: true },
    scaling,
    cellSizeTradeoff,
    distributions,
  };
}

async function main() {
  const results = runFullBenchmarkSuite();

  console.log('\n=== 1. Scaling Benchmark (cellSize=5, uniform [0,100]^2, k=5, 150 queries) ===');
  console.table(
    results.scaling.map((r) => ({
      Drivers: r.driverCount,
      'Linear (ms)': r.linearAvgMs,
      'Grid (ms)': r.gridAvgMs,
      Speedup: `${r.speedup}x`,
      'Reduction (%)': `${r.latencyReductionPct}%`,
      'Linear Scanned': r.linearAvgEvaluated,
      'Grid Scanned': r.gridAvgEvaluated,
      'Cells Checked': r.gridAvgCellsChecked,
      Parity: r.exactMatch ? '100%' : 'MISMATCH',
    }))
  );

  console.log('\n=== 2. Cell Size Trade-Off (5,000 drivers, uniform, k=5) ===');
  console.table(
    results.cellSizeTradeoff.map((r) => ({
      'Cell Size': r.cellSize,
      'Non-Empty Cells': r.nonEmptyCells,
      'Grid (ms)': r.gridAvgMs,
      Speedup: `${r.speedup}x`,
      'Grid Scanned': r.gridAvgEvaluated,
      'Cells Checked': r.gridAvgCellsChecked,
      'Avg Rings': r.gridAvgRingsExpanded,
    }))
  );

  console.log('\n=== 3. Distribution Comparison (5,000 drivers, cellSize=5, k=5) ===');
  console.table(
    results.distributions.map((r) => ({
      Distribution: r.distribution,
      'Non-Empty Cells': r.nonEmptyCells,
      'Linear (ms)': r.linearAvgMs,
      'Grid (ms)': r.gridAvgMs,
      Speedup: `${r.speedup}x`,
      'Grid Scanned': r.gridAvgEvaluated,
      'Cells Checked': r.gridAvgCellsChecked,
    }))
  );

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const outPath = path.resolve(__dirname, 'benchmark-results.json');
  await fs.writeFile(outPath, JSON.stringify(results, null, 2), 'utf8');
  console.log(`\nSaved benchmark results to ${outPath}`);
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((err) => {
    console.error('Benchmark failed:', err);
    process.exit(1);
  });
}
