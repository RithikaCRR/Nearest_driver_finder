import React, { useCallback, useEffect, useState } from 'react';
import CityGridMap from './components/CityGridMap.jsx';
import QueryTelemetryCard from './components/QueryTelemetryCard.jsx';
import MatchedDriversList from './components/MatchedDriversList.jsx';
import BenchmarkPanel from './components/BenchmarkPanel.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('dispatch');
  const [status, setStatus] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [pickup, setPickup] = useState({ x: 48, y: 52 });
  const [k, setK] = useState(5);
  const [vehicleType, setVehicleType] = useState('');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [matchResult, setMatchResult] = useState(null);
  const [benchmark, setBenchmark] = useState(null);

  const [seedCount, setSeedCount] = useState(5000);
  const [seedCellSize, setSeedCellSize] = useState(5);
  const [seedDist, setSeedDist] = useState('uniform');

  const [newDriver, setNewDriver] = useState({ name: '', x: 50, y: 50, vehicleType: 'bike' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadFleet = useCallback(async () => {
    const res = await fetch('/api/drivers?limit=5000');
    if (!res.ok) throw new Error('Failed to load drivers');
    const data = await res.json();
    setDrivers(data.drivers);
    setStatus(data.status);
    setSeedCount(data.status.totalDrivers);
    setSeedCellSize(data.status.cellSize);
    setSeedDist(data.status.distribution);
  }, []);

  const runMatch = useCallback(
    async (targetX = pickup.x, targetY = pickup.y) => {
      setError('');
      const res = await fetch('/api/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          x: Number(targetX),
          y: Number(targetY),
          k: Number(k),
          availableOnly,
          vehicleType: vehicleType || null,
          compareWithLinear: true,
          includeVisitedCells: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Match query failed');
      setMatchResult(data);
    },
    [pickup.x, pickup.y, k, availableOnly, vehicleType]
  );

  useEffect(() => {
    (async () => {
      try {
        await loadFleet();
        await runMatch(48, 52);
        const bRes = await fetch('/api/benchmark');
        if (bRes.ok) setBenchmark(await bRes.json());
      } catch (err) {
        setError(err.message);
      }
    })();
  }, []);

  const handlePickLocation = async (x, y) => {
    setPickup({ x, y });
    try {
      await runMatch(x, y);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleMatchSubmit = async (e) => {
    e.preventDefault();
    try {
      await runMatch(pickup.x, pickup.y);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRandomPickup = async () => {
    const bounds = status?.bounds ?? 100;
    const rx = Math.round(Math.random() * bounds * 100) / 100;
    const ry = Math.round(Math.random() * bounds * 100) / 100;
    await handlePickLocation(rx, ry);
  };

  const handleReseed = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/drivers/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          count: Number(seedCount),
          cellSize: Number(seedCellSize),
          distribution: seedDist,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reseed');
      await loadFleet();
      await runMatch(pickup.x, pickup.y);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAvailability = async (driverId, available) => {
    try {
      const res = await fetch(`/api/drivers/${encodeURIComponent(driverId)}/availability`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ available }),
      });
      if (!res.ok) throw new Error('Failed to update availability');
      await loadFleet();
      await runMatch(pickup.x, pickup.y);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddDriver = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/drivers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newDriver.name || undefined,
          x: Number(newDriver.x),
          y: Number(newDriver.y),
          vehicleType: newDriver.vehicleType,
          available: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add driver');
      setNewDriver({ ...newDriver, name: '' });
      await loadFleet();
      await runMatch(pickup.x, pickup.y);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>NearestPlaceFinder — Rapido/Uber Ride Dispatch</h1>
          <p>Grid-based spatial index vs. naive linear scan across simulated city drivers</p>
        </div>

        <div className="topbar-right">
          {status && (
            <span className="pill">
              {status.totalDrivers.toLocaleString()} drivers • cellSize={status.cellSize} •{' '}
              {status.nonEmptyCells} cells • {status.distribution}
            </span>
          )}
          <div className="tab-group">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'dispatch' ? 'active' : ''}`}
              onClick={() => setActiveTab('dispatch')}
            >
              Live Dispatch
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'benchmarks' ? 'active' : ''}`}
              onClick={() => setActiveTab('benchmarks')}
            >
              Benchmarks
            </button>
          </div>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      {activeTab === 'benchmarks' ? (
        <BenchmarkPanel benchmark={benchmark} />
      ) : (
        <div className="layout-grid">
          <aside>
            <form className="card" onSubmit={handleMatchSubmit}>
              <h2>Ride Request</h2>
              <div className="form-row">
                <div className="field">
                  <label>Pickup X</label>
                  <input
                    type="number"
                    step="0.1"
                    value={pickup.x}
                    onChange={(e) => setPickup({ ...pickup, x: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Pickup Y</label>
                  <input
                    type="number"
                    step="0.1"
                    value={pickup.y}
                    onChange={(e) => setPickup({ ...pickup, y: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="field">
                  <label>Nearest k</label>
                  <input
                    type="number"
                    min="1"
                    max="25"
                    value={k}
                    onChange={(e) => setK(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Vehicle Type</label>
                  <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
                    <option value="">All Vehicles</option>
                    <option value="bike">Bike</option>
                    <option value="auto">Auto</option>
                    <option value="cab">Cab</option>
                  </select>
                </div>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                />
                Available drivers only
              </label>

              <div className="btn-row">
                <button type="submit" className="btn btn-primary">
                  Find Drivers
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleRandomPickup}>
                  Random
                </button>
              </div>
            </form>

            <form className="card" onSubmit={handleReseed}>
              <h2>Grid &amp; Fleet Simulator</h2>
              <div className="field">
                <label>Fleet Size</label>
                <select value={seedCount} onChange={(e) => setSeedCount(Number(e.target.value))}>
                  <option value={1000}>1,000 drivers</option>
                  <option value={5000}>5,000 drivers</option>
                  <option value={20000}>20,000 drivers</option>
                </select>
              </div>

              <div className="form-row">
                <div className="field">
                  <label>Cell Size</label>
                  <select
                    value={seedCellSize}
                    onChange={(e) => setSeedCellSize(Number(e.target.value))}
                  >
                    <option value={2}>2 units</option>
                    <option value={5}>5 units</option>
                    <option value={10}>10 units</option>
                    <option value={25}>25 units</option>
                  </select>
                </div>
                <div className="field">
                  <label>Distribution</label>
                  <select value={seedDist} onChange={(e) => setSeedDist(e.target.value)}>
                    <option value="uniform">Uniform</option>
                    <option value="clustered">Clustered</option>
                  </select>
                </div>
              </div>

              <button type="submit" className="btn btn-secondary" style={{ width: '100%' }} disabled={loading}>
                {loading ? 'Updating Fleet...' : 'Rebuild Grid Index'}
              </button>
            </form>

            <form className="card" onSubmit={handleAddDriver}>
              <h2>Add Live Driver</h2>
              <div className="field">
                <label>Driver Name (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Ravi K."
                  value={newDriver.name}
                  onChange={(e) => setNewDriver({ ...newDriver, name: e.target.value })}
                />
              </div>
              <div className="form-row">
                <div className="field">
                  <label>X</label>
                  <input
                    type="number"
                    step="0.1"
                    value={newDriver.x}
                    onChange={(e) => setNewDriver({ ...newDriver, x: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Y</label>
                  <input
                    type="number"
                    step="0.1"
                    value={newDriver.y}
                    onChange={(e) => setNewDriver({ ...newDriver, y: e.target.value })}
                  />
                </div>
              </div>
              <div className="field">
                <label>Vehicle</label>
                <select
                  value={newDriver.vehicleType}
                  onChange={(e) => setNewDriver({ ...newDriver, vehicleType: e.target.value })}
                >
                  <option value="bike">Bike</option>
                  <option value="auto">Auto</option>
                  <option value="cab">Cab</option>
                </select>
              </div>
              <button type="submit" className="btn btn-secondary" style={{ width: '100%' }}>
                Insert into Grid (O(1))
              </button>
            </form>
          </aside>

          <main className="main-col">
            <CityGridMap
              bounds={status?.bounds ?? 100}
              cellSize={status?.cellSize ?? 5}
              drivers={drivers}
              pickup={{ x: Number(pickup.x), y: Number(pickup.y) }}
              matchResult={matchResult}
              onPickLocation={handlePickLocation}
            />
            <div>
              <QueryTelemetryCard matchResult={matchResult} />
              <MatchedDriversList
                matches={matchResult?.matches}
                onToggleAvailability={handleToggleAvailability}
              />
            </div>
          </main>
        </div>
      )}
    </div>
  );
}
