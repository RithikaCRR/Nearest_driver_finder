export const VEHICLES = {
  bike: { label: 'Bike', color: '#8b5cf6' },
  auto: { label: 'Auto', color: '#f59e0b' },
  cab: { label: 'Cab', color: '#0ea5e9' },
};

export const AVG_SPEED_KMH = 24;

export const etaMinutes = (distanceKm) => Math.max(1, Math.round((distanceKm / AVG_SPEED_KMH) * 60));

export function fmtMs(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (v < 0.01) return `${(v * 1000).toFixed(1)} µs`;
  if (v < 10) return `${v.toFixed(3)} ms`;
  return `${v.toFixed(1)} ms`;
}

export const fmtNum = (v) => Number(v).toLocaleString();

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function downloadFile(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function matchesToCsv(matches) {
  const header = ['rank', 'id', 'name', 'vehicle', 'rating', 'x', 'y', 'distance_km', 'eta_min', 'available'];
  const rows = matches.map(({ driver, distance }, i) => [
    i + 1,
    driver.id,
    `"${String(driver.name).replace(/"/g, '""')}"`,
    driver.vehicleType,
    driver.rating,
    driver.x.toFixed(2),
    driver.y.toFixed(2),
    distance.toFixed(3),
    etaMinutes(distance),
    driver.available,
  ]);
  return [header, ...rows].map((r) => r.join(',')).join('\n');
}
