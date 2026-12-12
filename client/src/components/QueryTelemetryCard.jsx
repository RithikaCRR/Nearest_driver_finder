import React from 'react';
import { fmtMs, fmtNum } from '../utils.js';

export default function QueryTelemetryCard({ matchResult, loading }) {
  if (!matchResult) {
    return (
      <section className="card telemetry">
        <div className="section-title"><span><span className="eyebrow">Performance</span><h2>Query telemetry</h2></span></div>
        {loading ? <div className="skeleton" style={{ height: 120 }} /> : <p className="muted">Run a query to compare the grid index with a linear scan.</p>}
      </section>
    );
  }

  const { gridStats, linearStats, comparison, cellCoords, cellSize } = matchResult;
  const pct = gridStats.totalDrivers ? (gridStats.candidatesEvaluated / gridStats.totalDrivers) * 100 : 0;
  const gridWidth = linearStats ? Math.max(2, Math.min(100, (gridStats.durationMs / linearStats.durationMs) * 100)) : 0;

  return (
    <section className="card telemetry" aria-label="Query telemetry">
      <div className="section-title">
        <span><span className="eyebrow">Performance</span><h2>Query telemetry</h2></span>
        {comparison && (
          <span className={`badge ${comparison.exactMatch ? 'ok' : 'bad'}`}>
            {comparison.exactMatch ? '✓ Exact parity' : '✗ Mismatch'}
          </span>
        )}
      </div>

      {comparison?.speedup && (
        <div className="speedup">
          <b>{comparison.speedup}×</b>
          <span>faster than scanning every driver</span>
        </div>
      )}

      <div className="race" aria-label="Latency comparison">
        <div className="race-row">
          <span>Grid index</span>
          <div className="bar"><i className="grid" style={{ width: `${linearStats ? gridWidth : 100}%` }} /></div>
          <b>{fmtMs(gridStats.durationMs)}</b>
        </div>
        {linearStats && (
          <div className="race-row">
            <span>Linear scan</span>
            <div className="bar"><i className="linear" style={{ width: '100%' }} /></div>
            <b>{fmtMs(linearStats.durationMs)}</b>
          </div>
        )}
      </div>

      <dl className="kv">
        <div><dt>Cells checked</dt><dd>{gridStats.cellsChecked} <small>({gridStats.ringsExpanded} rings)</small></dd></div>
        <div><dt>Drivers examined</dt><dd>{fmtNum(gridStats.candidatesEvaluated)} <small>of {fmtNum(gridStats.totalDrivers)}</small></dd></div>
        <div><dt>Fleet scanned</dt><dd>{pct.toFixed(2)}%</dd></div>
        <div><dt>Pickup cell</dt><dd>({cellCoords.cellX}, {cellCoords.cellY}) <small>size {cellSize}</small></dd></div>
      </dl>
    </section>
  );
}
