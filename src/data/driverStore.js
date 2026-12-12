import fs from 'node:fs/promises';
import path from 'node:path';
import { GridSpatialIndex } from '../algorithm/gridIndex.js';
import { LinearScanIndex } from '../algorithm/linearScan.js';
import { generateSimulatedDrivers } from './driverGenerator.js';

/**
 * Coordinates the local JSON dataset with synchronized GridSpatialIndex
 * and LinearScanIndex instances for live dispatch and comparison.
 */
export class DriverStore {
  constructor({
    dataFilePath = null,
    cellSize = 5,
    bounds = 100,
    distribution = 'uniform',
  } = {}) {
    this.dataFilePath = dataFilePath;
    this.bounds = bounds;
    this.distribution = distribution;
    this.gridIndex = new GridSpatialIndex(cellSize);
    this.linearIndex = new LinearScanIndex();
    this._nextCustomSeq = 1;
  }

  async init({ defaultCount = 5000 } = {}) {
    if (this.dataFilePath) {
      try {
        const raw = await fs.readFile(this.dataFilePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.drivers)) {
          this.bounds = parsed.bounds ?? this.bounds;
          this.distribution = parsed.distribution ?? this.distribution;
          const cellSize = parsed.cellSize ?? this.gridIndex.cellSize;
          this._loadDrivers(parsed.drivers, cellSize);
          return;
        }
      } catch (err) {
        if (err.code !== 'ENOENT') {
          throw err;
        }
      }
    }

    await this.reseed({
      count: defaultCount,
      cellSize: this.gridIndex.cellSize,
      bounds: this.bounds,
      distribution: this.distribution,
      persist: Boolean(this.dataFilePath),
    });
  }

  _loadDrivers(drivers, cellSize) {
    this.gridIndex = new GridSpatialIndex(cellSize);
    this.linearIndex = new LinearScanIndex();
    this.gridIndex.insertMany(drivers);
    this.linearIndex.insertMany(drivers);
    this._nextCustomSeq = drivers.length + 1;
  }

  async persist() {
    if (!this.dataFilePath) return;
    try {
      await fs.mkdir(path.dirname(this.dataFilePath), { recursive: true });
      const payload = {
        bounds: this.bounds,
        distribution: this.distribution,
        cellSize: this.gridIndex.cellSize,
        drivers: this.linearIndex.getAllDrivers(),
      };
      await fs.writeFile(this.dataFilePath, JSON.stringify(payload), 'utf8');
    } catch (err) {
      if (err.code === 'EROFS' || err.code === 'EACCES') {
        console.warn(`Skipping disk persistence (${err.code}); running in-memory.`);
        return;
      }
      throw err;
    }
  }

  async reseed({
    count = 5000,
    cellSize = this.gridIndex.cellSize,
    bounds = this.bounds,
    distribution = this.distribution,
    seed = 2026,
    persist = Boolean(this.dataFilePath),
  } = {}) {
    const drivers = generateSimulatedDrivers({ count, bounds, distribution, seed });
    this.bounds = bounds;
    this.distribution = distribution;
    this._loadDrivers(drivers, cellSize);
    if (persist) {
      await this.persist();
    }
    return this.getStatus();
  }

  getStatus() {
    const drivers = this.linearIndex.getAllDrivers();
    let availableCount = 0;
    for (let i = 0; i < drivers.length; i += 1) {
      if (drivers[i].available) availableCount += 1;
    }
    return {
      totalDrivers: this.gridIndex.size,
      availableDrivers: availableCount,
      cellSize: this.gridIndex.cellSize,
      nonEmptyCells: this.gridIndex.nonEmptyCellCount,
      bounds: this.bounds,
      distribution: this.distribution,
    };
  }

  listDrivers({ limit = 200, offset = 0, availableOnly = false, vehicleType = null } = {}) {
    const all = this.linearIndex.getAllDrivers();
    const filtered = all.filter((driver) => {
      if (availableOnly && !driver.available) return false;
      if (vehicleType && driver.vehicleType !== vehicleType) return false;
      return true;
    });
    return {
      totalMatched: filtered.length,
      drivers: filtered.slice(offset, offset + limit),
    };
  }

  async addDriver({ id, name, x, y, vehicleType = 'bike', rating = 4.8, available = true }) {
    const driverId = id ?? `DRV-CUSTOM-${String(this._nextCustomSeq++).padStart(4, '0')}`;
    const driver = {
      id: driverId,
      name: name ?? `Driver ${driverId}`,
      x,
      y,
      vehicleType,
      rating,
      available: Boolean(available),
    };
    this.gridIndex.insert(driver);
    this.linearIndex.insert(driver);
    await this.persist();
    return this.gridIndex.getDriver(driverId);
  }

  async updateDriverLocation(id, x, y) {
    const updatedGrid = this.gridIndex.updateLocation(id, x, y);
    const updatedLinear = this.linearIndex.updateLocation(id, x, y);
    if (!updatedGrid || !updatedLinear) {
      return null;
    }
    await this.persist();
    return this.gridIndex.getDriver(id);
  }

  async updateDriverAvailability(id, available) {
    const updatedGrid = this.gridIndex.setAvailability(id, available);
    const updatedLinear = this.linearIndex.setAvailability(id, available);
    if (!updatedGrid || !updatedLinear) {
      return null;
    }
    await this.persist();
    return this.gridIndex.getDriver(id);
  }

  async resetAllAvailable() {
    let resetCount = 0;
    for (const driver of this.linearIndex.getAllDrivers()) {
      if (!driver.available) {
        this.linearIndex.setAvailability(driver.id, true);
        this.gridIndex.setAvailability(driver.id, true);
        resetCount += 1;
      }
    }
    if (resetCount > 0) await this.persist();
    return { resetCount, status: this.getStatus() };
  }

  async removeDriver(id) {
    const removedGrid = this.gridIndex.remove(id);
    const removedLinear = this.linearIndex.remove(id);
    if (!removedGrid && !removedLinear) {
      return false;
    }
    await this.persist();
    return true;
  }

  matchNearest({
    x,
    y,
    k = 5,
    availableOnly = true,
    vehicleType = null,
    compareWithLinear = true,
    includeVisitedCells = false,
  }) {
    const filterOpts = {
      availableOnly: Boolean(availableOnly),
      vehicleType: vehicleType || undefined,
      includeVisitedCells: Boolean(includeVisitedCells),
    };

    const gridMatch = this.gridIndex.findKNearestWithStats(x, y, k, filterOpts);
    const response = {
      query: { x, y, k, availableOnly: Boolean(availableOnly), vehicleType: vehicleType || null },
      cellCoords: this.gridIndex.getCellCoords(x, y),
      cellSize: this.gridIndex.cellSize,
      matches: gridMatch.results,
      gridStats: gridMatch.stats,
      ...(gridMatch.visitedCells ? { visitedCells: gridMatch.visitedCells } : {}),
    };

    if (compareWithLinear) {
      const linearMatch = this.linearIndex.findKNearestWithStats(x, y, k, filterOpts);
      const speedup =
        gridMatch.stats.durationMs > 0
          ? Number((linearMatch.stats.durationMs / gridMatch.stats.durationMs).toFixed(2))
          : null;
      response.linearStats = linearMatch.stats;
      response.comparison = {
        speedup,
        exactMatch:
          gridMatch.results.length === linearMatch.results.length &&
          gridMatch.results.every((item, idx) => item.driver.id === linearMatch.results[idx].driver.id),
      };
    }

    return response;
  }
}
