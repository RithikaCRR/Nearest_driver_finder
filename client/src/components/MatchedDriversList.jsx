import React from 'react';
import { VEHICLES, etaMinutes } from '../utils.js';

export default function MatchedDriversList({
  matches,
  loading,
  hoveredId,
  onHover,
  onToggleAvailability,
  onRemove,
  onExportCsv,
  onCopy,
}) {
  return (
    <section className="card matches" aria-label="Matched drivers">
      <div className="section-title">
        <span>
          <span className="eyebrow">Results</span>
          <h2>Nearest drivers {matches?.length ? <small className="count">{matches.length}</small> : null}</h2>
        </span>
        {matches?.length > 0 && (
          <span className="tools">
            <button type="button" className="icon-btn" onClick={onCopy} title="Copy results as JSON" aria-label="Copy results as JSON">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
            </button>
            <button type="button" className="icon-btn" onClick={onExportCsv} title="Download as CSV" aria-label="Download results as CSV">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 21h16" /></svg>
            </button>
          </span>
        )}
      </div>

      {!matches ? (
        <div className="skeleton-list" aria-busy={loading}>
          {[0, 1, 2].map((i) => <div key={i} className="skeleton" />)}
        </div>
      ) : matches.length === 0 ? (
        <div className="empty">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M8 11h6" /></svg>
          <b>No drivers found</b>
          <span>Try another vehicle type, or include busy drivers.</span>
        </div>
      ) : (
        <ol className="driver-list">
          {matches.map(({ driver, distance }, idx) => {
            const v = VEHICLES[driver.vehicleType];
            return (
              <li
                key={driver.id}
                className={`driver ${hoveredId === driver.id ? 'hot' : ''} ${driver.available ? '' : 'busy'}`}
                onMouseEnter={() => onHover(driver.id)}
                onMouseLeave={() => onHover(null)}
                onFocus={() => onHover(driver.id)}
                onBlur={() => onHover(null)}
              >
                <span className="rank" style={{ background: v?.color }}>{idx + 1}</span>
                <div className="who">
                  <b>{driver.name}</b>
                  <span>
                    {v?.label ?? driver.vehicleType} · ★{driver.rating} · <code>{driver.id}</code>
                  </span>
                  <span className={`state ${driver.available ? 'on' : 'off'}`}>
                    <i />{driver.available ? 'Available' : 'Busy'} · ({driver.x.toFixed(1)}, {driver.y.toFixed(1)})
                  </span>
                </div>
                <div className="dist">
                  <b>{distance.toFixed(2)}<small> km</small></b>
                  <span>~{etaMinutes(distance)} min</span>
                </div>
                <div className="row-actions">
                  <button type="button" className="mini-btn" onClick={() => onToggleAvailability(driver.id, !driver.available)}>
                    {driver.available ? 'Set busy' : 'Set available'}
                  </button>
                  <button type="button" className="mini-btn danger" onClick={() => onRemove(driver)} aria-label={`Remove ${driver.name}`} title="Remove driver">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14" /></svg>
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
