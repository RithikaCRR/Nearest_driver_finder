import React, { useEffect, useState } from 'react';
import { VEHICLES, fmtNum } from '../utils.js';

function Icon({ d, children }) {
  return (
    <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
      {d ? <path d={d} /> : children}
    </svg>
  );
}

function Section({ id, eyebrow, title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`card section ${open ? 'open' : ''}`}>
      <button
        type="button"
        className="section-head"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => setOpen((o) => !o)}
      >
        <span>
          <span className="eyebrow">{eyebrow}</span>
          <h2>{title}</h2>
        </span>
        <svg viewBox="0 0 24 24" className="chev" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && <div id={`${id}-body`} className="section-body">{children}</div>}
    </section>
  );
}

export default function ControlPanel({
  bounds,
  pickup,
  onPickupSubmit,
  onRandom,
  k,
  setK,
  vehicleType,
  setVehicleType,
  availableOnly,
  setAvailableOnly,
  matching,
  seed,
  setSeed,
  onReseed,
  reseeding,
  newDriver,
  setNewDriver,
  onAddDriver,
  onResetBusy,
  stats,
}) {
  // Draft strings so typing "4." or an empty field doesn't fight the controlled number.
  const [draft, setDraft] = useState({ x: String(pickup.x), y: String(pickup.y) });
  useEffect(() => {
    setDraft({ x: String(Math.round(pickup.x * 100) / 100), y: String(Math.round(pickup.y * 100) / 100) });
  }, [pickup.x, pickup.y]);

  const submit = (e) => {
    e.preventDefault();
    onPickupSubmit(Number(draft.x), Number(draft.y));
  };

  return (
    <aside className="controls">
      <section className="card fleet-summary" aria-label="Fleet summary">
        <div><b>{fmtNum(stats.total)}</b><span>Drivers</span></div>
        <div><b className="g">{fmtNum(stats.available)}</b><span>Available</span></div>
        <div><b className="m">{fmtNum(stats.busy)}</b><span>Busy</span></div>
        <button
          type="button"
          className="btn btn-soft block"
          style={{ gridColumn: '1 / -1' }}
          disabled={stats.busy === 0}
          onClick={onResetBusy}
          title="Set every busy driver back to available"
        >
          Reset all busy → available
        </button>
      </section>

      <form className="card request" onSubmit={submit}>
        <div className="section-title">
          <span>
            <span className="eyebrow">Dispatch</span>
            <h2>Ride request</h2>
          </span>
          <Icon><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="10" r="2.5" /></Icon>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="px">Pickup X</label>
            <input id="px" type="number" step="0.1" min="0" max={bounds} inputMode="decimal" value={draft.x} onChange={(e) => setDraft({ ...draft, x: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="py">Pickup Y</label>
            <input id="py" type="number" step="0.1" min="0" max={bounds} inputMode="decimal" value={draft.y} onChange={(e) => setDraft({ ...draft, y: e.target.value })} />
          </div>
        </div>

        <div className="field">
          <label htmlFor="k">
            Drivers to find <output className="k-out">{k}</output>
          </label>
          <input
            id="k"
            className="range"
            type="range"
            min="1"
            max="100"
            value={Math.min(Math.max(Number(k) || 1, 1), 100)}
            onChange={(e) => setK(Number(e.target.value))}
          />
        </div>

        <div className="field">
          <span className="label">Vehicle type</span>
          <div className="seg full" role="radiogroup" aria-label="Vehicle type">
            {[['', 'All'], ...Object.entries(VEHICLES).map(([key, v]) => [key, v.label])].map(([key, label]) => (
              <button
                key={key || 'all'}
                type="button"
                role="radio"
                aria-checked={vehicleType === key}
                className={vehicleType === key ? 'on' : ''}
                onClick={() => setVehicleType(key)}
              >
                {key && <i className="dot" style={{ background: VEHICLES[key].color }} />}
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="switch">
          <input type="checkbox" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} />
          <span className="track" aria-hidden="true"><span /></span>
          Available drivers only
        </label>

        <div className="btn-row">
          <button type="submit" className="btn btn-primary">
            {matching ? 'Searching…' : 'Find drivers'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onRandom} title="Random pickup location">
            <Icon><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" /></Icon>
            Random
          </button>
        </div>
        <p className="hint">Results update automatically as you change filters.</p>
      </form>

      <Section id="fleet" eyebrow="Configuration" title="Fleet & grid" defaultOpen={false}>
        <form onSubmit={onReseed}>
          <div className="field">
            <label htmlFor="fs">Fleet size</label>
            <select id="fs" value={seed.count} onChange={(e) => setSeed({ ...seed, count: Number(e.target.value) })}>
              <option value={1000}>1,000 drivers</option>
              <option value={5000}>5,000 drivers</option>
              <option value={20000}>20,000 drivers</option>
            </select>
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="cs">Cell size</label>
              <select id="cs" value={seed.cellSize} onChange={(e) => setSeed({ ...seed, cellSize: Number(e.target.value) })}>
                {[2, 5, 10, 25].map((n) => <option key={n} value={n}>{n} units</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ds">Distribution</label>
              <select id="ds" value={seed.distribution} onChange={(e) => setSeed({ ...seed, distribution: e.target.value })}>
                <option value="uniform">Uniform</option>
                <option value="clustered">Clustered</option>
              </select>
            </div>
          </div>
          <button type="submit" className="btn btn-soft block" disabled={reseeding}>
            {reseeding ? 'Rebuilding…' : 'Rebuild grid index'}
          </button>
        </form>
      </Section>

      <Section id="add" eyebrow="Fleet management" title="Add a driver" defaultOpen={false}>
        <form onSubmit={onAddDriver}>
          <div className="field">
            <label htmlFor="dn">Name (optional)</label>
            <input id="dn" type="text" placeholder="e.g. Ravi K." value={newDriver.name} onChange={(e) => setNewDriver({ ...newDriver, name: e.target.value })} />
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="dx">X</label>
              <input id="dx" type="number" step="0.1" min="0" max={bounds} value={newDriver.x} onChange={(e) => setNewDriver({ ...newDriver, x: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="dy">Y</label>
              <input id="dy" type="number" step="0.1" min="0" max={bounds} value={newDriver.y} onChange={(e) => setNewDriver({ ...newDriver, y: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="dv">Vehicle</label>
            <select id="dv" value={newDriver.vehicleType} onChange={(e) => setNewDriver({ ...newDriver, vehicleType: e.target.value })}>
              {Object.entries(VEHICLES).map(([key, v]) => <option key={key} value={key}>{v.label}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn-soft block">+ Add driver to grid</button>
          <p className="hint">Tip: switch the map to “Add driver” and click anywhere to drop one.</p>
        </form>
      </Section>
    </aside>
  );
}
