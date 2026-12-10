/**
 * Shared geometry, filtering, and deterministic sorting helpers
 * for nearest-driver spatial queries.
 */

export function squaredDistance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function euclideanDistance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Minimum squared Euclidean distance from point (qx, qy) to any point inside
 * grid cell (cellX, cellY) of side length cellSize. Returns 0 when inside.
 */
export function minSquaredDistanceToCell(qx, qy, cellX, cellY, cellSize) {
  const minX = cellX * cellSize;
  const maxX = minX + cellSize;
  const minY = cellY * cellSize;
  const maxY = minY + cellSize;

  const dx = qx < minX ? minX - qx : qx > maxX ? qx - maxX : 0;
  const dy = qy < minY ? minY - qy : qy > maxY ? qy - maxY : 0;
  return dx * dx + dy * dy;
}

/**
 * Checks optional ride-dispatch filters (availability and vehicleType).
 */
export function matchesDriverFilters(driver, options = {}) {
  if (options.availableOnly && !driver.available) {
    return false;
  }
  if (options.vehicleType && driver.vehicleType !== options.vehicleType) {
    return false;
  }
  return true;
}

/**
 * Deterministic comparator: shortest distance first, then lexicographical ID.
 */
export function compareCandidateEntries(a, b) {
  if (a.distSq !== b.distSq) {
    return a.distSq - b.distSq;
  }
  return String(a.driver.id).localeCompare(String(b.driver.id));
}
