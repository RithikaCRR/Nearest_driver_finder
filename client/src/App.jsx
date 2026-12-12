import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CityGridMap from './components/CityGridMap.jsx';
import ControlPanel from './components/ControlPanel.jsx';
import QueryTelemetryCard from './components/QueryTelemetryCard.jsx';
import MatchedDriversList from './components/MatchedDriversList.jsx';
import BenchmarkPanel from './components/BenchmarkPanel.jsx';
import { api } from './api.js';
import { clamp, downloadFile, matchesToCsv } from './utils.js';

const START_PICKUP = { x: 48, y: 52 };

function readTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export default function App() {
  const [theme, setTheme] = useState(readTheme);
  const [tab, setTab] = useState('dispatch');
  const [status, setStatus] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [benchmark, setBenchmark] = useState(null);

  // Query inputs. Any change re-runs the match automatically (debounced).
  const [pickup, setPickup] = useState(START_PICKUP);
  const [k, setK] = useState(5);
  const [vehicleType, setVehicleType] = useState('');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [refresh, setRefresh] = useState(0);

  const [matchResult, setMatchResult] = useState(null);
  const [matching, setMatching] = useState(false);
  const [ready, setReady] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);
  const [mapMode, setMapMode] = useState('pickup');
  const [toasts, setToasts] = useState([]);

  const [seed, setSeed] = useState({ count: 5000, cellSize: 5, distribution: 'uniform' });
  const [reseeding, setReseeding] = useState(false);
  const [newDriver, setNewDriver] = useState({ name: '', x: 50, y: 50, vehicleType: 'bike' });

  const bounds = status?.bounds ?? 100;

  // ---------- toasts ----------
  const toast = useCallback((message, type = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-3), { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 6000 : 3200);
  }, []);

  // ---------- theme ----------
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('sr-theme', next);
    } catch {
      /* storage may be unavailable */
    }
    setTheme(next);
  };

  // ---------- data loading ----------
  const loadFleet = useCallback(async ({ syncSeed = false } = {}) => {
    const data = await api.listDrivers();
    setDrivers(data.drivers);
    setStatus(data.status);
    if (syncSeed) {
      setSeed({
        count: data.status.totalDrivers,
        cellSize: data.status.cellSize,
        distribution: data.status.distribution,
      });
    }
    return data;
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await loadFleet({ syncSeed: true });
        setReady(true);
      } catch (err) {
        toast(err.message, 'error');
      }
      try {
        setBenchmark(await api.benchmark());
      } catch {
        /* benchmark report is optional */
      }
    })();
  }, [loadFleet, toast]);

  // ---------- matching (debounced, latest request wins) ----------
  const reqId = useRef(0);
  useEffect(() => {
    if (!ready) return undefined;
    reqId.current += 1;
    const id = reqId.current;
    const kk = Number(k);
    if (!Number.isInteger(kk) || kk < 1 || kk > 100 || !Number.isFinite(pickup.x) || !Number.isFinite(pickup.y)) {
      setMatching(false);
      return undefined;
    }
    setMatching(true);
    const timer = setTimeout(async () => {
      try {
        const data = await api.match({
          x: pickup.x,
          y: pickup.y,
          k: kk,
          availableOnly,
          vehicleType: vehicleType || null,
          compareWithLinear: true,
          includeVisitedCells: true,
        });
        if (id !== reqId.current) return;
        setMatchResult(data);
        setMatching(false);
      } catch (err) {
        if (id !== reqId.current) return;
        setMatching(false);
        toast(err.message, 'error');
      }
    }, 110);
    return () => clearTimeout(timer);
  }, [ready, pickup.x, pickup.y, k, vehicleType, availableOnly, refresh, toast]);

  // ---------- handlers ----------
  const setPickupClamped = useCallback((x, y) => setPickup({ x: clamp(x, 0, bounds), y: clamp(y, 0, bounds) }), [bounds]);

  const handleMapPick = async (x, y) => {
    if (mapMode === 'driver') {
      await addDriver({ ...newDriver, x, y });
      return;
    }
    setPickupClamped(x, y);
  };

  const handlePickupSubmit = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      toast('Enter valid pickup coordinates.', 'error');
      return;
    }
    const cx = clamp(x, 0, bounds);
    const cy = clamp(y, 0, bounds);
    setPickup({ x: cx, y: cy });
    setRefresh((n) => n + 1);
  };

  const handleRandom = () => {
    const x = Math.round(Math.random() * bounds * 100) / 100;
    const y = Math.round(Math.random() * bounds * 100) / 100;
    setPickup({ x, y });
  };

  const handleReseed = async (e) => {
    e.preventDefault();
    setReseeding(true);
    try {
      await api.seed({ count: Number(seed.count), cellSize: Number(seed.cellSize), distribution: seed.distribution });
      await loadFleet({ syncSeed: true });
      setRefresh((n) => n + 1);
      toast(`Rebuilt grid with ${Number(seed.count).toLocaleString()} drivers.`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setReseeding(false);
    }
  };

  const handleToggleAvailability = async (id, available) => {
    try {
      await api.setAvailability(id, available);
      // Update locally instead of re-downloading the whole fleet.
      setDrivers((ds) => ds.map((d) => (d.id === id ? { ...d, available } : d)));
      setStatus((s) => (s ? { ...s, availableDrivers: s.availableDrivers + (available ? 1 : -1) } : s));
      setRefresh((n) => n + 1);
      toast(available ? 'Driver set available.' : 'Driver set busy.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const handleResetBusy = async () => {
    try {
      const { resetCount } = await api.resetAvailability();
      await loadFleet();
      setRefresh((n) => n + 1);
      toast(resetCount ? `Reset ${resetCount.toLocaleString()} busy drivers to available.` : 'No busy drivers to reset.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const handleRemove = async (driver) => {
    try {
      await api.removeDriver(driver.id);
      await loadFleet();
      setRefresh((n) => n + 1);
      toast(`Removed ${driver.name}.`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  async function addDriver(d) {
    const x = Number(d.x);
    const y = Number(d.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      toast('Driver X and Y must be numbers.', 'error');
      return;
    }
    try {
      await api.addDriver({
        name: d.name || undefined,
        x: clamp(x, 0, bounds),
        y: clamp(y, 0, bounds),
        vehicleType: d.vehicleType,
        available: true,
      });
      setNewDriver((n) => ({ ...n, name: '' }));
      await loadFleet();
      setRefresh((n) => n + 1);
      toast(`Added ${d.name || 'driver'} at (${x.toFixed(1)}, ${y.toFixed(1)}).`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const handleAddDriver = (e) => {
    e.preventDefault();
    addDriver(newDriver);
  };

  const handleExportCsv = () => {
    if (!matchResult?.matches?.length) return;
    downloadFile(`nearest-drivers-${pickup.x}-${pickup.y}.csv`, matchesToCsv(matchResult.matches), 'text/csv');
  };

  const handleCopy = async () => {
    if (!matchResult?.matches?.length) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify({ query: matchResult.query, matches: matchResult.matches }, null, 2));
      toast('Results copied as JSON.', 'success');
    } catch {
      toast('Copy is blocked by the browser.', 'error');
    }
  };

  const stats = useMemo(() => {
    const total = status?.totalDrivers ?? 0;
    const available = status?.availableDrivers ?? 0;
    return { total, available, busy: Math.max(0, total - available) };
  }, [status]);

  return (
    <div className="app-shell">
      <a className="skip" href="#main">Skip to content</a>

      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">SR</div>
          <div>
            <h1>SmartRide <span>Dispatch Console</span></h1>
            <p>Nearest-driver matching on a spatial grid index</p>
          </div>
        </div>

        <nav className="topbar-right" aria-label="Views">
          {status && (
            <span className="pill" title="Grid configuration">
              <i className="live" aria-hidden="true" />
              {status.nonEmptyCells} cells · size {status.cellSize} · <span className="cap">{status.distribution}</span>
            </span>
          )}
          <div className="seg" role="tablist" aria-label="View">
            <button type="button" role="tab" aria-selected={tab === 'dispatch'} className={tab === 'dispatch' ? 'on' : ''} onClick={() => setTab('dispatch')}>
              Live dispatch
            </button>
            <button type="button" role="tab" aria-selected={tab === 'benchmarks'} className={tab === 'benchmarks' ? 'on' : ''} onClick={() => setTab('benchmarks')}>
              Benchmarks
            </button>
          </div>
          <button type="button" className="icon-btn theme-btn" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title="Toggle theme">
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
            )}
          </button>
        </nav>
      </header>

      <main id="main">
        {tab === 'benchmarks' ? (
          <BenchmarkPanel benchmark={benchmark} />
        ) : (
          <div className="layout">
            <ControlPanel
              bounds={bounds}
              pickup={pickup}
              onPickupSubmit={handlePickupSubmit}
              onRandom={handleRandom}
              k={k}
              setK={setK}
              vehicleType={vehicleType}
              setVehicleType={setVehicleType}
              availableOnly={availableOnly}
              setAvailableOnly={setAvailableOnly}
              matching={matching}
              seed={seed}
              setSeed={setSeed}
              onReseed={handleReseed}
              reseeding={reseeding}
              newDriver={newDriver}
              setNewDriver={setNewDriver}
              onAddDriver={handleAddDriver}
              onResetBusy={handleResetBusy}
              stats={stats}
            />

            <div className="map-col">
              <CityGridMap
                bounds={bounds}
                cellSize={status?.cellSize ?? 5}
                drivers={drivers}
                pickup={pickup}
                matchResult={matchResult}
                hoveredId={hoveredId}
                onHoverDriver={setHoveredId}
                mode={mapMode}
                onModeChange={setMapMode}
                onPick={handleMapPick}
                theme={theme}
                matching={matching}
              />
            </div>

            <div className="results-col">
              <QueryTelemetryCard matchResult={matchResult} loading={!ready || matching} />
              <MatchedDriversList
                matches={matchResult?.matches}
                loading={matching}
                hoveredId={hoveredId}
                onHover={setHoveredId}
                onToggleAvailability={handleToggleAvailability}
                onRemove={handleRemove}
                onExportCsv={handleExportCsv}
                onCopy={handleCopy}
              />
            </div>
          </div>
        )}
      </main>

      <div className="toasts" aria-live="polite" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>
        ))}
      </div>
    </div>
  );
}
