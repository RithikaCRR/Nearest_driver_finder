import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clamp, etaMinutes, VEHICLES } from '../utils.js';

const LAYERS = [
  { key: 'grid', label: 'Grid' },
  { key: 'cells', label: 'Searched cells' },
  { key: 'fleet', label: 'Fleet' },
  { key: 'busy', label: 'Busy' },
];

function readColors() {
  const s = getComputedStyle(document.documentElement);
  const v = (n) => s.getPropertyValue(n).trim();
  return {
    bg: v('--map-bg'),
    grid: v('--map-grid'),
    axis: v('--map-axis'),
    fleet: v('--map-fleet'),
    busy: v('--map-busy'),
    cell: v('--map-cell'),
    query: v('--map-query'),
    queryStroke: v('--map-query-stroke'),
    match: v('--green'),
    pin: v('--red'),
    ring: v('--map-ring'),
  };
}

export default function CityGridMap({
  bounds,
  cellSize,
  drivers,
  pickup,
  matchResult,
  hoveredId,
  onHoverDriver,
  mode,
  onModeChange,
  onPick,
  theme,
  matching,
}) {
  const wrapRef = useRef(null);
  const baseRef = useRef(null);
  const overlayRef = useRef(null);
  const dragging = useRef(false);
  const [size, setSize] = useState(560);
  const [cursor, setCursor] = useState(null);
  const [zoom, setZoom] = useState(false);
  const frozenView = useRef(null);
  const [layers, setLayers] = useState({ grid: true, cells: true, fleet: true, busy: true });

  const colors = useMemo(() => readColors(), [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const matches = matchResult?.matches ?? [];

  // Viewport: whole city, or a window centred on the pickup that fits every match.
  const liveView = (() => {
    if (!zoom) return { vx: 0, vy: 0, span: bounds };
    const far = matches.length ? matches[matches.length - 1].distance : 8;
    const span = clamp(far * 2.8 + 4, 10, bounds);
    return {
      vx: clamp(pickup.x - span / 2, 0, bounds - span),
      vy: clamp(pickup.y - span / 2, 0, bounds - span),
      span,
    };
  })();
  // While dragging, keep the window still so the map doesn't slide under the cursor.
  const { vx, vy, span } = dragging.current && frozenView.current ? frozenView.current : liveView;
  const scale = size / span;
  const toX = (x) => (x - vx) * scale;
  const toY = (y) => size - (y - vy) * scale;

  // Keep the canvas square and as wide as its container.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width);
      if (w > 120) setSize(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---- Static layer: grid, searched cells, fleet. Redrawn only when data changes. ----
  useEffect(() => {
    const canvas = baseRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, size, size);

    const cellPx = cellSize * scale;

    if (layers.cells && matchResult?.visitedCells?.length) {
      ctx.fillStyle = colors.cell;
      for (const c of matchResult.visitedCells) {
        ctx.fillRect(toX(c.cellX * cellSize), toY((c.cellY + 1) * cellSize), cellPx, cellPx);
      }
    }

    if (matchResult?.cellCoords) {
      const { cellX, cellY } = matchResult.cellCoords;
      const px = toX(cellX * cellSize);
      const py = toY((cellY + 1) * cellSize);
      ctx.fillStyle = colors.query;
      ctx.fillRect(px, py, cellPx, cellPx);
      ctx.strokeStyle = colors.queryStroke;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 0.75, py + 0.75, cellPx - 1.5, cellPx - 1.5);
    }

    if (layers.grid && cellPx >= 6) {
      ctx.strokeStyle = colors.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let v = Math.floor(vx / cellSize) * cellSize; v <= vx + span + 1e-6; v += cellSize) {
        const p = Math.round(toX(v)) + 0.5;
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
      }
      for (let v = Math.floor(vy / cellSize) * cellSize; v <= vy + span + 1e-6; v += cellSize) {
        const p = Math.round(toY(v)) + 0.5;
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
      }
      ctx.stroke();
    }

    // Fleet: one path per colour is much faster than one fill per driver.
    const r = clamp((size / 260) * Math.sqrt(bounds / span), 1.4, 6);
    const drawGroup = (color, pick) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < drivers.length; i += 1) {
        const d = drivers[i];
        if (!pick(d)) continue;
        if (d.x < vx - 2 || d.x > vx + span + 2 || d.y < vy - 2 || d.y > vy + span + 2) continue;
        const x = toX(d.x);
        const y = toY(d.y);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    };
    if (layers.fleet && layers.busy) drawGroup(colors.busy, (d) => !d.available);
    if (layers.fleet) drawGroup(colors.fleet, (d) => d.available);

    // Axis ticks
    ctx.fillStyle = colors.axis;
    ctx.font = '600 10px "DM Sans", system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    const tickStep = span > 40 ? span / 5 : span / 4;
    for (let i = 0; i <= 5; i += 1) {
      const vxT = vx + i * tickStep;
      const vyT = vy + i * tickStep;
      if (vxT <= vx + span + 1e-6) {
        ctx.textAlign = i === 0 ? 'left' : 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(String(Math.round(vxT * 10) / 10), clamp(toX(vxT), 4, size - 12), size - 4);
      }
      if (i > 0 && vyT <= vy + span + 1e-6) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.round(vyT * 10) / 10), 4, clamp(toY(vyT), 22, size - 16));
      }
    }
  }, [size, dpr, scale, vx, vy, span, bounds, cellSize, drivers, matchResult, layers, colors]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Dynamic layer: pickup, matches, hover. Cheap to redraw on every pointer move. ----
  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const qx = toX(pickup.x);
    const qy = toY(pickup.y);

    // Lines
    matches.forEach((m) => {
      const hot = m.driver.id === hoveredId;
      ctx.strokeStyle = colors.match;
      ctx.globalAlpha = hot ? 1 : 0.6;
      ctx.lineWidth = hot ? 2.4 : 1.4;
      ctx.setLineDash(hot ? [] : [5, 4]);
      ctx.beginPath();
      ctx.moveTo(qx, qy);
      ctx.lineTo(toX(m.driver.x), toY(m.driver.y));
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Matched markers
    matches.forEach((m, i) => {
      const hot = m.driver.id === hoveredId;
      const x = toX(m.driver.x);
      const y = toY(m.driver.y);
      const rad = hot ? 12 : 9.5;
      ctx.fillStyle = colors.ring;
      ctx.beginPath();
      ctx.arc(x, y, rad + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = VEHICLES[m.driver.vehicleType]?.color ?? colors.match;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${hot ? 11 : 10}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), x, y + 0.5);
    });

    // Hover crosshair
    if (cursor && !dragging.current) {
      ctx.strokeStyle = colors.axis;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(cursor.x) + 0.5, 0);
      ctx.lineTo(toX(cursor.x) + 0.5, size);
      ctx.moveTo(0, toY(cursor.y) + 0.5);
      ctx.lineTo(size, toY(cursor.y) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Pickup pin
    ctx.fillStyle = colors.ring;
    ctx.beginPath();
    ctx.arc(qx, qy, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.pin;
    ctx.beginPath();
    ctx.arc(qx, qy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(qx, qy, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }, [size, dpr, scale, vx, vy, pickup, matches, hoveredId, cursor, layers, colors]); // eslint-disable-line react-hooks/exhaustive-deps

  const toWorld = (e) => {
    const rect = overlayRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = 1 - (e.clientY - rect.top) / rect.height;
    return {
      x: clamp(Math.round((vx + nx * span) * 100) / 100, 0, bounds),
      y: clamp(Math.round((vy + ny * span) * 100) / 100, 0, bounds),
    };
  };

  const findMatchAt = (e) => {
    const rect = overlayRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    let best = null;
    let bestD = 14;
    for (const m of matches) {
      const d = Math.hypot(toX(m.driver.x) - px, toY(m.driver.y) - py);
      if (d < bestD) {
        bestD = d;
        best = m.driver.id;
      }
    }
    return best;
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (mode !== 'pickup') return;
    frozenView.current = { vx, vy, span };
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = toWorld(e);
    setCursor(p);
    onPick(p.x, p.y);
  };

  const onPointerMove = (e) => {
    const p = toWorld(e);
    setCursor(p);
    if (dragging.current) {
      onPick(p.x, p.y);
      return;
    }
    const id = findMatchAt(e);
    if (id !== hoveredId) onHoverDriver(id);
  };

  const onPointerUp = (e) => {
    if (!dragging.current) return;
    dragging.current = false;
    frozenView.current = null;
  };

  const onClick = (e) => {
    if (mode === 'driver') {
      const p = toWorld(e);
      onPick(p.x, p.y);
    }
  };

  const onKeyDown = (e) => {
    const step = e.shiftKey ? 5 : 1;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[e.key];
    if (!m || mode !== 'pickup') return;
    e.preventDefault();
    const x = clamp(pickup.x + m[0], 0, bounds);
    const y = clamp(pickup.y + m[1], 0, bounds);
    onPick(x, y);
  };

  const hovered = hoveredId ? matches.find((m) => m.driver.id === hoveredId) : null;
  const tip = hovered && {
    left: clamp(toX(hovered.driver.x), 80, size - 80),
    top: toY(hovered.driver.y),
    flip: toY(hovered.driver.y) < 70,
  };

  return (
    <section className="card map-card" aria-label="City map">
      <div className="map-head">
        <div>
          <span className="eyebrow">Live city grid</span>
          <h2>{mode === 'driver' ? 'Click the map to place a driver' : 'Click or drag to move the pickup'}</h2>
        </div>
        <div className="seg" role="group" aria-label="Map click action">
          <button
            type="button"
            className={mode === 'pickup' ? 'on' : ''}
            aria-pressed={mode === 'pickup'}
            onClick={() => onModeChange('pickup')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/></svg>
            Set pickup
          </button>
          <button
            type="button"
            className={mode === 'driver' ? 'on' : ''}
            aria-pressed={mode === 'driver'}
            onClick={() => onModeChange('driver')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            Add driver
          </button>
        </div>
      </div>

      <div className="map-stage" ref={wrapRef} style={{ height: size }}>
        <canvas ref={baseRef} width={size * dpr} height={size * dpr} style={{ width: size, height: size }} className="map-layer" />
        <span
          className="pin-pulse"
          style={{ left: toX(pickup.x), top: toY(pickup.y) }}
          aria-hidden="true"
        />
        <canvas
          ref={overlayRef}
          width={size * dpr}
          height={size * dpr}
          style={{ width: size, height: size }}
          className={`map-layer map-overlay ${mode === 'driver' ? 'is-add' : ''}`}
          tabIndex={0}
          role="application"
          aria-label={`Dispatch map. Pickup at ${pickup.x.toFixed(1)}, ${pickup.y.toFixed(1)}. Use arrow keys to move the pickup.`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => {
            setCursor(null);
            if (hoveredId && !dragging.current) onHoverDriver(null);
          }}
          onClick={onClick}
          onKeyDown={onKeyDown}
        />

        {tip && (
          <div className={`map-tip ${tip.flip ? 'below' : ''}`} style={{ left: tip.left, top: tip.top }} role="status">
            <strong>{hovered.driver.name}</strong>
            <span>
              {VEHICLES[hovered.driver.vehicleType]?.label} · ★{hovered.driver.rating} · {hovered.distance.toFixed(2)} km ·
              ~{etaMinutes(hovered.distance)} min
            </span>
          </div>
        )}

        <div className="map-readout" aria-hidden="true">
          {cursor ? `x ${cursor.x.toFixed(1)} · y ${cursor.y.toFixed(1)}` : `Pickup ${pickup.x.toFixed(1)}, ${pickup.y.toFixed(1)}`}
        </div>
        {matching && <div className="map-busy" aria-hidden="true"><i /></div>}
      </div>

      <div className="map-foot">
        <div className="layer-toggles" role="group" aria-label="Map layers">
          <button type="button" className={`chip zoom ${zoom ? 'on' : ''}`} aria-pressed={zoom} onClick={() => setZoom((z) => !z)}>
            {zoom ? 'Show full city' : 'Zoom to matches'}
          </button>
          {LAYERS.map((l) => (
            <button
              key={l.key}
              type="button"
              className={`chip ${layers[l.key] ? 'on' : ''}`}
              aria-pressed={layers[l.key]}
              onClick={() => setLayers((p) => ({ ...p, [l.key]: !p[l.key] }))}
            >
              {l.label}
            </button>
          ))}
        </div>
        <div className="legend">
          <span><i className="dot" style={{ background: 'var(--red)' }} />Pickup</span>
          {Object.entries(VEHICLES).map(([k, v]) => (
            <span key={k}><i className="dot" style={{ background: v.color }} />{v.label} match</span>
          ))}
          <span><i className="dot" style={{ background: 'var(--map-fleet)' }} />Available</span>
          <span><i className="dot" style={{ background: 'var(--map-busy)' }} />Busy</span>
        </div>
      </div>
    </section>
  );
}
