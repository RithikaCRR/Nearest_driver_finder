import {
  compareCandidateEntries,
  matchesDriverFilters,
  squaredDistance,
} from './distance.js';

/**
 * Naive linear-scan baseline for k-nearest driver queries.
 * Time: O(1) insert/remove, O(n log n) or O(n*k) query (scans every driver).
 * Space: O(n).
 */
export class LinearScanIndex {
  constructor() {
    this.drivers = new Map();
  }

  get size() {
    return this.drivers.size;
  }

  insert(driver) {
    if (!driver || driver.id === undefined || driver.id === null) {
      throw new Error('Driver must have a valid id.');
    }
    if (!Number.isFinite(driver.x) || !Number.isFinite(driver.y)) {
      throw new Error('Driver coordinates x and y must be finite numbers.');
    }
    this.drivers.set(driver.id, { ...driver });
  }

  insertMany(drivers) {
    for (const driver of drivers) {
      this.insert(driver);
    }
  }

  remove(driverId) {
    return this.drivers.delete(driverId);
  }

  updateLocation(driverId, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error('Coordinates x and y must be finite numbers.');
    }
    const existing = this.drivers.get(driverId);
    if (!existing) {
      return false;
    }
    existing.x = x;
    existing.y = y;
    return true;
  }

  setAvailability(driverId, available) {
    const existing = this.drivers.get(driverId);
    if (!existing) {
      return false;
    }
    existing.available = Boolean(available);
    return true;
  }

  getDriver(driverId) {
    return this.drivers.get(driverId) ?? null;
  }

  getAllDrivers() {
    return Array.from(this.drivers.values());
  }

  clear() {
    this.drivers.clear();
  }

  /**
   * Finds the k nearest drivers by scanning every stored driver.
   */
  findKNearest(qx, qy, k, options = {}) {
    return this._query(qx, qy, k, options).results;
  }

  /**
   * Same query as findKNearest, plus execution stats for UI and benchmarking.
   */
  findKNearestWithStats(qx, qy, k, options = {}) {
    return this._query(qx, qy, k, options);
  }

  _query(qx, qy, k, options = {}) {
    if (!Number.isFinite(qx) || !Number.isFinite(qy)) {
      throw new Error('Query coordinates x and y must be finite numbers.');
    }
    if (!Number.isInteger(k) || k < 0) {
      throw new Error('k must be a non-negative integer.');
    }

    const startNs = process.hrtime.bigint();
    if (k === 0 || this.drivers.size === 0) {
      return {
        results: [],
        stats: {
          algorithm: 'linear-scan',
          totalDrivers: this.drivers.size,
          cellsChecked: 0,
          candidatesEvaluated: 0,
          ringsExpanded: 0,
          durationMs: Number(process.hrtime.bigint() - startNs) / 1e6,
        },
      };
    }

    const candidates = [];
    let evaluated = 0;

    for (const driver of this.drivers.values()) {
      evaluated += 1;
      if (!matchesDriverFilters(driver, options)) {
        continue;
      }
      candidates.push({
        driver,
        distSq: squaredDistance(qx, qy, driver.x, driver.y),
      });
    }

    candidates.sort(compareCandidateEntries);
    const results = candidates.slice(0, k).map(({ driver, distSq }) => ({
      driver,
      distance: Math.sqrt(distSq),
    }));

    return {
      results,
      stats: {
        algorithm: 'linear-scan',
        totalDrivers: this.drivers.size,
        cellsChecked: 0,
        candidatesEvaluated: evaluated,
        ringsExpanded: 0,
        durationMs: Number(process.hrtime.bigint() - startNs) / 1e6,
      },
    };
  }
}
