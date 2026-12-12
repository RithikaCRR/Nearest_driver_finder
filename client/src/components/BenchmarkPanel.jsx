import React from 'react';
import { fmtNum } from '../utils.js';

function Kpi({ label, value, sub, tone }) {
  return (
    <div className={`kpi ${tone ?? ''}`}>
      <span>{label}</span>
      <b>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

export default function BenchmarkPanel({ benchmark }) {
  if (!benchmark) {
    return (
      <section className="card">
        <h2>Recorded benchmark results</h2>
        <p className="muted">
          Benchmark report not found. Run <code>npm run benchmark</code> in the project root to generate it.
        </p>
      </section>
    );
  }

  const { scaling, cellSizeTradeoff, distributions, config, generatedAt } = benchmark;
  const peak = scaling.reduce((a, b) => (b.speedup > a.speedup ? b : a), scaling[0]);
  const maxLinear = Math.max(...scaling.map((r) => r.linearAvgMs));
  const maxSpeedup = Math.max(...scaling.map((r) => r.speedup), 1);
  // Balanced pick: among cell sizes that keep at least half of the peak speedup,
  // choose the one that uses the fewest cells (smallest memory footprint).
  const peakCellSpeed = Math.max(...cellSizeTradeoff.map((r) => r.speedup));
  const bestCell = cellSizeTradeoff
    .filter((r) => r.speedup >= peakCellSpeed * 0.5)
    .reduce((a, b) => (b.nonEmptyCells < a.nonEmptyCells ? b : a));
  const maxCellSpeed = Math.max(...cellSizeTradeoff.map((r) => r.speedup), 1);
  const allExact = scaling.every((r) => r.exactMatch !== false);

  return (
    <div className="bench">
      <div className="kpis">
        <Kpi tone="accent" label="Peak speedup" value={`${peak.speedup}×`} sub={`at ${fmtNum(peak.driverCount)} drivers`} />
        <Kpi label="Latency reduction" value={`${peak.latencyReductionPct}%`} sub="at peak fleet size" />
        <Kpi label="Drivers examined" value={`${peak.gridAvgEvaluated}`} sub={`vs ${fmtNum(peak.linearAvgEvaluated)} for linear`} />
        <Kpi tone={allExact ? 'ok' : 'bad'} label="Result parity" value={allExact ? '100%' : 'Mismatch'} sub={`${config.queryCount} queries · k=${config.k}`} />
      </div>

      <section className="card">
        <div className="section-title">
          <span><span className="eyebrow">Benchmark 1</span><h2>Scaling with fleet size</h2></span>
          {generatedAt && <small className="muted">Recorded {new Date(generatedAt).toLocaleDateString()}</small>}
        </div>
        <div className="bench-bars">
          {scaling.map((r) => (
            <div className="bench-group" key={r.driverCount}>
              <div className="bench-label"><b>{fmtNum(r.driverCount)}</b> drivers <span className="chip-static">{r.speedup}× faster</span></div>
              <div className="race-row"><span>Linear</span><div className="bar"><i className="linear" style={{ width: `${(r.linearAvgMs / maxLinear) * 100}%` }} /></div><b>{r.linearAvgMs} ms</b></div>
              <div className="race-row"><span>Grid</span><div className="bar"><i className="grid" style={{ width: `${Math.max(1.5, (r.gridAvgMs / maxLinear) * 100)}%` }} /></div><b>{r.gridAvgMs} ms</b></div>
            </div>
          ))}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Drivers</th><th>Linear</th><th>Grid</th><th>Speedup</th><th>Reduction</th><th>Scanned (linear → grid)</th></tr>
            </thead>
            <tbody>
              {scaling.map((r) => (
                <tr key={r.driverCount}>
                  <td><b>{fmtNum(r.driverCount)}</b></td>
                  <td>{r.linearAvgMs} ms</td>
                  <td>{r.gridAvgMs} ms</td>
                  <td>
                    <div className="inline-bar"><i style={{ width: `${(r.speedup / maxSpeedup) * 100}%` }} /><b>{r.speedup}×</b></div>
                  </td>
                  <td>{r.latencyReductionPct}%</td>
                  <td>{fmtNum(r.linearAvgEvaluated)} → {r.gridAvgEvaluated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="bench-two">
        <section className="card">
          <div className="section-title"><span><span className="eyebrow">Benchmark 2</span><h2>Cell size trade-off</h2></span></div>
          <p className="muted">5,000 drivers. Small cells check more empty cells and use more memory; large cells pack more drivers into each bucket.</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Cell</th><th>Cells used</th><th>Grid</th><th>Speedup</th><th>Scanned</th><th>Cells checked</th></tr></thead>
              <tbody>
                {cellSizeTradeoff.map((r) => (
                  <tr key={r.cellSize} className={r === bestCell ? 'best' : ''}>
                    <td><b>{r.cellSize}</b> {r === bestCell && <span className="chip-static">best balance</span>}</td>
                    <td>{fmtNum(r.nonEmptyCells)}</td>
                    <td>{r.gridAvgMs} ms</td>
                    <td><div className="inline-bar"><i style={{ width: `${(r.speedup / maxCellSpeed) * 100}%` }} /><b>{r.speedup}×</b></div></td>
                    <td>{r.gridAvgEvaluated}</td>
                    <td>{r.gridAvgCellsChecked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">
            <b>Best balance: cell size {bestCell.cellSize}.</b> It stays fast ({bestCell.speedup}× speedup, {bestCell.gridAvgMs} ms)
            while using only {fmtNum(bestCell.nonEmptyCells)} cells. Smaller cells are marginally faster but use far more cells
            (memory); larger cells use fewer cells but scan many more drivers per query.
          </p>
        </section>

        <section className="card">
          <div className="section-title"><span><span className="eyebrow">Benchmark 3</span><h2>Uniform vs. clustered</h2></span></div>
          <p className="muted">5,000 drivers, cell size 5. Hotspots make queries outside them expand more rings.</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Distribution</th><th>Cells used</th><th>Linear</th><th>Grid</th><th>Speedup</th><th>Cells checked</th></tr></thead>
              <tbody>
                {distributions.map((r) => (
                  <tr key={r.distribution}>
                    <td><b className="cap">{r.distribution}</b></td>
                    <td>{fmtNum(r.nonEmptyCells)}</td>
                    <td>{r.linearAvgMs} ms</td>
                    <td>{r.gridAvgMs} ms</td>
                    <td><b>{r.speedup}×</b></td>
                    <td>{r.gridAvgCellsChecked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
