import React, { useEffect, useRef } from 'react';

const CANVAS_SIZE = 560;

export default function CityGridMap({
  bounds,
  cellSize,
  drivers,
  pickup,
  matchResult,
  onPickLocation,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const scale = CANVAS_SIZE / bounds;

    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    const toPxX = (x) => x * scale;
    const toPxY = (y) => CANVAS_SIZE - y * scale;

    // 1. Highlight visited cells from ring expansion
    if (matchResult?.visitedCells?.length) {
      ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
      for (const cell of matchResult.visitedCells) {
        const px = cell.cellX * cellSize * scale;
        const py = CANVAS_SIZE - (cell.cellY + 1) * cellSize * scale;
        const sizePx = cellSize * scale;
        ctx.fillRect(px, py, sizePx, sizePx);
      }
    }

    // 2. Highlight query cell
    if (matchResult?.cellCoords) {
      const { cellX, cellY } = matchResult.cellCoords;
      const px = cellX * cellSize * scale;
      const py = CANVAS_SIZE - (cellY + 1) * cellSize * scale;
      const sizePx = cellSize * scale;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.20)';
      ctx.fillRect(px, py, sizePx, sizePx);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py, sizePx, sizePx);
    }

    // 3. Draw grid lines
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    const stepPx = cellSize * scale;
    if (stepPx >= 6) {
      ctx.beginPath();
      for (let v = 0; v <= bounds; v += cellSize) {
        const p = v * scale;
        ctx.moveTo(p, 0);
        ctx.lineTo(p, CANVAS_SIZE);
        const py = CANVAS_SIZE - p;
        ctx.moveTo(0, py);
        ctx.lineTo(CANVAS_SIZE, py);
      }
      ctx.stroke();
    }

    // 4. Draw fleet drivers
    const matchedIds = new Set((matchResult?.matches ?? []).map((m) => m.driver.id));
    for (let i = 0; i < drivers.length; i += 1) {
      const d = drivers[i];
      if (matchedIds.has(d.id)) continue;
      ctx.fillStyle = d.available ? 'rgba(37, 99, 235, 0.45)' : 'rgba(148, 163, 184, 0.45)';
      ctx.beginPath();
      ctx.arc(toPxX(d.x), toPxY(d.y), 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Draw lines & numbered markers for k nearest matched drivers
    if (matchResult?.matches?.length) {
      const qx = toPxX(pickup.x);
      const qy = toPxY(pickup.y);

      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      for (const m of matchResult.matches) {
        ctx.beginPath();
        ctx.moveTo(qx, qy);
        ctx.lineTo(toPxX(m.driver.x), toPxY(m.driver.y));
        ctx.stroke();
      }
      ctx.setLineDash([]);

      matchResult.matches.forEach((m, idx) => {
        const dx = toPxX(m.driver.x);
        const dy = toPxY(m.driver.y);
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.arc(dx, dy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), dx, dy + 0.5);
      });
    }

    // 6. Draw rider pickup pin
    const pinX = toPxX(pickup.x);
    const pinY = toPxY(pickup.y);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(pinX, pinY, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [bounds, cellSize, drivers, pickup, matchResult]);

  const handleClick = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const normX = (event.clientX - rect.left) / rect.width;
    const normY = 1 - (event.clientY - rect.top) / rect.height;
    const worldX = Math.max(0, Math.min(bounds, Math.round(normX * bounds * 100) / 100));
    const worldY = Math.max(0, Math.min(bounds, Math.round(normY * bounds * 100) / 100));
    onPickLocation(worldX, worldY);
  };

  return (
    <div className="card map-wrap">
      <h2>Live City Spatial Grid (Click map to request ride)</h2>
      <canvas
        ref={canvasRef}
        width={CANVAS_SIZE}
        height={CANVAS_SIZE}
        className="map-canvas"
        onClick={handleClick}
      />
      <div className="legend">
        <span className="legend-item">
          <span className="dot" style={{ background: '#dc2626' }} /> Rider Pickup
        </span>
        <span className="legend-item">
          <span className="dot" style={{ background: '#16a34a' }} /> Matched Nearest Drivers
        </span>
        <span className="legend-item">
          <span className="dot" style={{ background: '#2563eb' }} /> Available Fleet
        </span>
        <span className="legend-item">
          <span className="swatch" style={{ background: 'rgba(245, 158, 11, 0.3)' }} /> Query Cell
        </span>
        <span className="legend-item">
          <span className="swatch" style={{ background: 'rgba(59, 130, 246, 0.22)' }} /> Cells Checked
        </span>
      </div>
    </div>
  );
}
