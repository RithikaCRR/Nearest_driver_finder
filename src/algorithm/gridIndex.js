import {
  compareCandidateEntries,
  matchesDriverFilters,
  minSquaredDistanceToCell,
  squaredDistance,
} from './distance.js';

/**
 * Uniform Grid Spatial Index for fast k-nearest driver dispatch.
 *
 * Divides the 2D coordinate plane into fixed-size square cells (cellSize x cellSize).
 * Insert/update/remove are O(1) average. Queries start at the query cell and expand
 * outward in Chebyshev rings until the k-th best candidate is provably closer than
 * any point in unvisited outer cells.
 */
export class GridSpatialIndex {
  constructor(cellSize = 10) {
    if (!Number.isFinite(cellSize) || cellSize <= 0) {
      throw new Error('cellSize must be a positive finite number.');
    }
    this.cellSize = cellSize;
    this.grid = new Map(); // Map<cellX, Map<cellY, Driver[]>>
    this.driversById = new Map(); // Map<id, { driver, cellX, cellY }>
    this.nonEmptyCellCount = 0;
    this._boundsDirty = false;
    this._bounds = null;
  }

  get size() {
    return this.driversById.size;
  }

  getCellCoords(x, y) {
    return {
      cellX: Math.floor(x / this.cellSize),
      cellY: Math.floor(y / this.cellSize),
    };
  }

  _addToBucket(cellX, cellY, driver) {
    let col = this.grid.get(cellX);
    if (!col) {
      col = new Map();
      this.grid.set(cellX, col);
    }
    let bucket = col.get(cellY);
    if (!bucket) {
      bucket = [];
      col.set(cellY, bucket);
      this.nonEmptyCellCount += 1;
    }
    bucket.push(driver);
    this._includeCellInBounds(cellX, cellY);
  }

  _removeFromBucket(cellX, cellY, driverId) {
    const col = this.grid.get(cellX);
    if (!col) return;
    const bucket = col.get(cellY);
    if (!bucket) return;

    const idx = bucket.findIndex((d) => d.id === driverId);
    if (idx === -1) return;

    // Swap-pop removal keeps bucket deletion O(1)
    const last = bucket.pop();
    if (idx < bucket.length) {
      bucket[idx] = last;
    }

    if (bucket.length === 0) {
      col.delete(cellY);
      this.nonEmptyCellCount -= 1;
      if (col.size === 0) {
        this.grid.delete(cellX);
      }
      if (
        this._bounds &&
        (cellX === this._bounds.minX ||
          cellX === this._bounds.maxX ||
          cellY === this._bounds.minY ||
          cellY === this._bounds.maxY)
      ) {
        this._boundsDirty = true;
      }
    }
  }

  _includeCellInBounds(cellX, cellY) {
    if (this._boundsDirty) return;
    if (!this._bounds) {
      this._bounds = { minX: cellX, maxX: cellX, minY: cellY, maxY: cellY };
      return;
    }
    if (cellX < this._bounds.minX) this._bounds.minX = cellX;
    if (cellX > this._bounds.maxX) this._bounds.maxX = cellX;
    if (cellY < this._bounds.minY) this._bounds.minY = cellY;
    if (cellY > this._bounds.maxY) this._bounds.maxY = cellY;
  }

  _getBounds() {
    if (!this._boundsDirty) {
      return this._bounds;
    }
    if (this.nonEmptyCellCount === 0) {
      this._bounds = null;
      this._boundsDirty = false;
      return null;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [cx, col] of this.grid.entries()) {
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      for (const cy of col.keys()) {
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
      }
    }
    this._bounds = { minX, maxX, minY, maxY };
    this._boundsDirty = false;
    return this._bounds;
  }

  insert(driver) {
    if (!driver || driver.id === undefined || driver.id === null) {
      throw new Error('Driver must have a valid id.');
    }
    if (!Number.isFinite(driver.x) || !Number.isFinite(driver.y)) {
      throw new Error('Driver coordinates x and y must be finite numbers.');
    }

    const existing = this.driversById.get(driver.id);
    if (existing) {
      this._removeFromBucket(existing.cellX, existing.cellY, driver.id);
    }

    const stored = { ...driver };
    const { cellX, cellY } = this.getCellCoords(stored.x, stored.y);
    this.driversById.set(stored.id, { driver: stored, cellX, cellY });
    this._addToBucket(cellX, cellY, stored);
  }

  insertMany(drivers) {
    for (const driver of drivers) {
      this.insert(driver);
    }
  }

  remove(driverId) {
    const record = this.driversById.get(driverId);
    if (!record) return false;
    this._removeFromBucket(record.cellX, record.cellY, driverId);
    this.driversById.delete(driverId);
    return true;
  }

  updateLocation(driverId, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error('Coordinates x and y must be finite numbers.');
    }
    const record = this.driversById.get(driverId);
    if (!record) return false;

    const { cellX: newCellX, cellY: newCellY } = this.getCellCoords(x, y);
    record.driver.x = x;
    record.driver.y = y;

    if (newCellX !== record.cellX || newCellY !== record.cellY) {
      this._removeFromBucket(record.cellX, record.cellY, driverId);
      record.cellX = newCellX;
      record.cellY = newCellY;
      this._addToBucket(newCellX, newCellY, record.driver);
    }
    return true;
  }

  setAvailability(driverId, available) {
    const record = this.driversById.get(driverId);
    if (!record) return false;
    record.driver.available = Boolean(available);
    return true;
  }

  getDriver(driverId) {
    return this.driversById.get(driverId)?.driver ?? null;
  }

  getAllDrivers() {
    return Array.from(this.driversById.values(), (r) => r.driver);
  }

  clear() {
    this.grid.clear();
    this.driversById.clear();
    this.nonEmptyCellCount = 0;
    this._bounds = null;
    this._boundsDirty = false;
  }

  /**
   * Finds the exact k nearest drivers around (qx, qy) using outward ring expansion.
   */
  findKNearest(qx, qy, k, options = {}) {
    return this._query(qx, qy, k, options).results;
  }

  /**
   * Same query as findKNearest, plus cellsChecked/ringsExpanded telemetry.
   */
  findKNearestWithStats(qx, qy, k, options = {}) {
    return this._query(qx, qy, k, options);
  }

  _getKthDistSq(candidates, k) {
    if (candidates.length < k) return Infinity;
    // Fast partial selection only when needed; candidates is typically small.
    candidates.sort(compareCandidateEntries);
    return candidates[k - 1].distSq;
  }

  _minSquaredDistanceOutsideRing(qx, qy, qCellX, qCellY, ring) {
    const s = this.cellSize;
    const minMargin = Math.min(
      (qCellX + ring + 1) * s - qx,
      qx - (qCellX - ring) * s,
      (qCellY + ring + 1) * s - qy,
      qy - (qCellY - ring) * s
    );
    return minMargin <= 0 ? 0 : minMargin * minMargin;
  }

  _collectFromCell(qx, qy, cx, cy, kthDistSq, options, candidates, stats, visitedCells) {
    const col = this.grid.get(cx);
    if (!col) return;
    const bucket = col.get(cy);
    if (!bucket) return;

    if (
      Number.isFinite(kthDistSq) &&
      minSquaredDistanceToCell(qx, qy, cx, cy, this.cellSize) > kthDistSq
    ) {
      return;
    }

    stats.cellsChecked += 1;
    if (visitedCells) {
      visitedCells.push({ cellX: cx, cellY: cy });
    }
    for (let i = 0; i < bucket.length; i += 1) {
      const driver = bucket[i];
      stats.candidatesEvaluated += 1;
      if (!matchesDriverFilters(driver, options)) {
        continue;
      }
      candidates.push({
        driver,
        distSq: squaredDistance(qx, qy, driver.x, driver.y),
      });
    }
  }

  _query(qx, qy, k, options = {}) {
    if (!Number.isFinite(qx) || !Number.isFinite(qy)) {
      throw new Error('Query coordinates x and y must be finite numbers.');
    }
    if (!Number.isInteger(k) || k < 0) {
      throw new Error('k must be a non-negative integer.');
    }

    const startNs = process.hrtime.bigint();
    const visitedCells = options.includeVisitedCells ? [] : null;
    const stats = {
      algorithm: 'grid-index',
      totalDrivers: this.driversById.size,
      cellsChecked: 0,
      candidatesEvaluated: 0,
      ringsExpanded: 0,
      durationMs: 0,
    };

    if (k === 0 || this.driversById.size === 0) {
      stats.durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      return visitedCells ? { results: [], stats, visitedCells } : { results: [], stats };
    }

    const bounds = this._getBounds();
    const { cellX: qCellX, cellY: qCellY } = this.getCellCoords(qx, qy);

    const maxRing = Math.max(
      Math.abs(qCellX - bounds.minX),
      Math.abs(bounds.maxX - qCellX),
      Math.abs(qCellY - bounds.minY),
      Math.abs(bounds.maxY - qCellY)
    );

    const candidates = [];
    let kthDistSq = Infinity;

    for (let ring = 0; ring <= maxRing; ring += 1) {
      stats.ringsExpanded = ring;

      // Sparse-map safeguard: if probing empty ring cells exceeds scanning
      // all remaining non-empty cells directly, scan non-empty cells outside ring - 1.
      if (ring > 0 && 8 * ring > this.nonEmptyCellCount) {
        for (const [cx, col] of this.grid.entries()) {
          for (const cy of col.keys()) {
            const chebyshev = Math.max(Math.abs(cx - qCellX), Math.abs(cy - qCellY));
            if (chebyshev < ring) continue;
            this._collectFromCell(
              qx,
              qy,
              cx,
              cy,
              kthDistSq,
              options,
              candidates,
              stats,
              visitedCells
            );
          }
        }
        break;
      }

      if (ring === 0) {
        this._collectFromCell(
          qx,
          qy,
          qCellX,
          qCellY,
          kthDistSq,
          options,
          candidates,
          stats,
          visitedCells
        );
      } else {
        const minX = qCellX - ring;
        const maxX = qCellX + ring;
        const minY = qCellY - ring;
        const maxY = qCellY + ring;

        for (let cx = minX; cx <= maxX; cx += 1) {
          this._collectFromCell(qx, qy, cx, minY, kthDistSq, options, candidates, stats, visitedCells);
          this._collectFromCell(qx, qy, cx, maxY, kthDistSq, options, candidates, stats, visitedCells);
        }
        for (let cy = minY + 1; cy <= maxY - 1; cy += 1) {
          this._collectFromCell(qx, qy, minX, cy, kthDistSq, options, candidates, stats, visitedCells);
          this._collectFromCell(qx, qy, maxX, cy, kthDistSq, options, candidates, stats, visitedCells);
        }
      }

      if (candidates.length >= k) {
        kthDistSq = this._getKthDistSq(candidates, k);
        const minOutsideSq = this._minSquaredDistanceOutsideRing(
          qx,
          qy,
          qCellX,
          qCellY,
          ring
        );
        if (minOutsideSq > kthDistSq) {
          break;
        }
      }
    }

    candidates.sort(compareCandidateEntries);
    const results = candidates.slice(0, k).map(({ driver, distSq }) => ({
      driver,
      distance: Math.sqrt(distSq),
    }));

    stats.durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    return visitedCells ? { results, stats, visitedCells } : { results, stats };
  }
}
