import React from 'react';

export default function QueryTelemetryCard({ matchResult }) {
  if (!matchResult) {
    return (
      <div className="card">
        <h2>Query Telemetry</h2>
        <p className="driver-meta">Click on the city map or click Find Nearest Drivers to run a query.</p>
      </div>
    );
  }

  const { gridStats, linearStats, comparison, cellCoords, cellSize } = matchResult;
  const scannedPct = gridStats.totalDrivers
    ? ((gridStats.candidatesEvaluated / gridStats.totalDrivers) * 100).toFixed(2)
    : '0';

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Query Telemetry</h2>
        {comparison?.exactMatch && <span className="badge-ok">100% Exact Parity</span>}
      </div>

      <div className="stats-grid">
        <div className="stat-box highlight">
          <div className="stat-label">Grid Spatial Index</div>
          <div className="stat-value">{gridStats.durationMs.toFixed(4)} ms</div>
          <div className="stat-sub">
            Checked <strong>{gridStats.cellsChecked}</strong> cells ({gridStats.ringsExpanded} rings)
          </div>
          <div className="stat-sub">
            Evaluated <strong>{gridStats.candidatesEvaluated}</strong> / {gridStats.totalDrivers} ({scannedPct}%)
          </div>
        </div>

        {linearStats && (
          <div className="stat-box">
            <div className="stat-label">Linear Scan (Naive)</div>
            <div className="stat-value">{linearStats.durationMs.toFixed(4)} ms</div>
            <div className="stat-sub">
              Scanned all <strong>{linearStats.candidatesEvaluated}</strong> drivers
            </div>
            <div className="stat-sub">
              Speedup: <strong>{comparison?.speedup ? `${comparison.speedup}x` : 'N/A'}</strong>
            </div>
          </div>
        )}
      </div>

      <div className="driver-meta">
        Pickup Cell: <strong>({cellCoords.cellX}, {cellCoords.cellY})</strong> at cellSize = {cellSize}
      </div>
    </div>
  );
}
