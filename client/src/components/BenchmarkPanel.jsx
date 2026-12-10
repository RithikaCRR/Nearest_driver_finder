import React from 'react';

export default function BenchmarkPanel({ benchmark }) {
  if (!benchmark) {
    return (
      <div className="card">
        <h2>Recorded Benchmark Results</h2>
        <p className="driver-meta">
          Benchmark report not found. Run <code>npm run benchmark</code> in the project root to generate it.
        </p>
      </div>
    );
  }

  const maxSpeedup = Math.max(...benchmark.scaling.map((r) => r.speedup), 1);

  return (
    <div>
      <div className="card">
        <h2>1. Scaling Benchmark (1,000 vs. 5,000 vs. 20,000 Drivers)</h2>
        <p className="driver-meta" style={{ marginTop: 0 }}>
          Averaged over {benchmark.config.queryCount} queries, k = {benchmark.config.k}, cellSize = 5, 100% exact parity.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Drivers</th>
                <th>Linear (ms)</th>
                <th>Grid (ms)</th>
                <th>Speedup</th>
                <th>Reduction</th>
                <th>Scanned (Linear vs. Grid)</th>
                <th>Relative Speedup Bar</th>
              </tr>
            </thead>
            <tbody>
              {benchmark.scaling.map((row) => (
                <tr key={row.driverCount}>
                  <td><strong>{row.driverCount.toLocaleString()}</strong></td>
                  <td>{row.linearAvgMs} ms</td>
                  <td>{row.gridAvgMs} ms</td>
                  <td><strong>{row.speedup}x</strong></td>
                  <td>{row.latencyReductionPct}%</td>
                  <td>{row.linearAvgEvaluated} vs. {row.gridAvgEvaluated}</td>
                  <td style={{ minWidth: 140 }}>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${Math.round((row.speedup / maxSpeedup) * 100)}%` }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>2. Cell Size Trade-Off (5,000 Drivers)</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cell Size</th>
                <th>Non-Empty Cells</th>
                <th>Grid (ms)</th>
                <th>Speedup</th>
                <th>Drivers Scanned</th>
                <th>Cells Checked</th>
                <th>Avg Rings</th>
              </tr>
            </thead>
            <tbody>
              {benchmark.cellSizeTradeoff.map((row) => (
                <tr key={row.cellSize}>
                  <td><strong>{row.cellSize}</strong></td>
                  <td>{row.nonEmptyCells}</td>
                  <td>{row.gridAvgMs} ms</td>
                  <td>{row.speedup}x</td>
                  <td>{row.gridAvgEvaluated}</td>
                  <td>{row.gridAvgCellsChecked}</td>
                  <td>{row.gridAvgRingsExpanded}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>3. Uniform vs. Clustered Distribution (5,000 Drivers, cellSize = 5)</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Distribution</th>
                <th>Non-Empty Cells</th>
                <th>Linear (ms)</th>
                <th>Grid (ms)</th>
                <th>Speedup</th>
                <th>Drivers Scanned</th>
                <th>Cells Checked</th>
              </tr>
            </thead>
            <tbody>
              {benchmark.distributions.map((row) => (
                <tr key={row.distribution}>
                  <td><strong>{row.distribution}</strong></td>
                  <td>{row.nonEmptyCells}</td>
                  <td>{row.linearAvgMs} ms</td>
                  <td>{row.gridAvgMs} ms</td>
                  <td>{row.speedup}x</td>
                  <td>{row.gridAvgEvaluated}</td>
                  <td>{row.gridAvgCellsChecked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
