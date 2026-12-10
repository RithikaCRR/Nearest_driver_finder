# NearestPlaceFinder — Rapido/Uber Nearest-Driver Dispatch Engine

**Team 6 (SNIST Y24 Phase 2 Project):**
- **Manjunath Reddy Dhanireddy** (`24311A05GW`)
- **Cheruku Rithika** (`24311A05U6`)
- **Suraj Peddi** (`24311A66E9`)

![NearestPlaceFinder Live Dispatch UI](docs/screenshot.png)

## Problem Statement

In a ride-hailing platform (Rapido/Uber-style), when a rider requests a pickup at `(x, y)`, the dispatch engine must find the **`k` nearest available drivers** in real time—filtered optionally by vehicle type (`bike`, `auto`, `cab`)—without scanning every active driver across the entire city.

## Chosen Algorithm & Why

We implemented a **Uniform Grid Spatial Index (`GridSpatialIndex`)** and benchmarked it against a **Naive Linear Scan (`LinearScanIndex`)**.

- **Why Naive Linear Scan Falls Short:** Every query computes the Euclidean distance from `(x, y)` to all `n` drivers (`O(n)`), even when 99% of drivers are kilometers away across the city.
- **How the Grid Index Works:**
  1. **Bucketing (`O(1)` average insert/update/remove):** Divides the 2D city plane into fixed `cellSize × cellSize` square cells (`cellX = Math.floor(x / cellSize)`, `cellY = Math.floor(y / cellSize)`). Each cell stores only the drivers currently inside it.
  2. **Outward Ring Expansion:** A query starts at the pickup cell `(qCellX, qCellY)` (`ring = 0`) and expands outward in Chebyshev rings (`ring = 1, 2, ...`).
  3. **Exact Geometric Stopping Condition:** Collecting `k` candidates in `ring = 0` is **not** always sufficient—a driver just across a nearby cell boundary can be closer than a driver inside the opposite corner of the pickup cell. The query stops only once we have `k` candidates **and** the minimum distance to any unvisited outer ring exceeds the `k`-th best distance found so far (`minOutsideSq > kthDistSq`), pruning any individual cell whose border is already farther than `kthDistSq`. This guarantees **100% exact parity** with linear scan.

## Time & Space Complexity

| Approach | Insert / Move | Query Time (`k` nearest) | Space |
|---|---|---|---|
| **Linear Scan (Naive)** | `O(1)` | `O(n)` per query (scans all `n` drivers) | `O(n)` |
| **Grid Spatial Index** | `O(1)` average | Checks only nearby cells around `(qCellX, qCellY)` until `minOutside > d_k` | `O(n)` (each driver stored once, bucketed by non-empty cell) |

## Engineering Trade-Offs

1. **Cell Size (`cellSize`):**
   - **Too large** (e.g., `50` on a `100 × 100` map → 4 cells): Too many drivers share each bucket, degrading toward linear scan (`3.92x` speedup at 5,000 drivers).
   - **Too small** (e.g., `1` → 3,991 non-empty cells): Queries expand multiple rings through mostly empty cells and allocate thousands of map buckets.
   - **Balanced (`cellSize = 5`):** `400` cells across `[0, 100]^2` gives ~`12.5` drivers per cell at 5,000 drivers (`148.21x` speedup, `3.59` cells checked per query).
2. **Clustered Hotspots:**
   - When 75% of drivers cluster in 3 hotspots, queries outside hotspots expand more rings (`7.45` vs. `3.59` cells) and hotspot cells hold denser buckets (`105.73x` vs. `132.46x` speedup). Adaptive structures like **Quadtrees**, **k-d trees**, or **hierarchical Geohashes** subdivide dense hotspots further.

## Recorded Benchmark Results

Measured with `npm run benchmark` (`[0, 100]^2` city grid, `cellSize = 5`, `k = 5`, averaged across 150 query points with V8 warmup and 100% result parity verified):

### 1. Scaling Benchmark (`1,000` vs. `5,000` vs. `20,000` Drivers)

| Drivers | Linear Avg (ms) | Grid Avg (ms) | Speedup | Latency Reduction | Avg Scanned (Linear vs. Grid) | Avg Cells Checked | Parity |
|---:|---:|---:|---:|---:|---:|---:|---:|
| **1,000** | 0.1452 ms | 0.0041 ms | **35.5x** | 97.18% | 1,000 vs. 20.9 | 7.58 | 100% |
| **5,000** | 0.8985 ms | 0.0061 ms | **148.21x** | 99.33% | 5,000 vs. 45.6 | 3.59 | 100% |
| **20,000** | 4.6466 ms | 0.0142 ms | **326.81x** | 99.69% | 20,000 vs. 96.7 | 1.91 | 100% |

### 2. Cell Size Trade-Off (`5,000` Drivers, Uniform)

| Cell Size | Non-Empty Cells | Grid Avg (ms) | Speedup | Drivers Scanned | Cells Checked | Avg Rings |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3,991 | 0.0043 ms | 198.59x | 11.8 | 9.38 | 2.15 |
| 2 | 2,164 | 0.0043 ms | 193.77x | 19.3 | 7.98 | 1.15 |
| 5 | 400 | 0.0060 ms | 138.64x | 45.6 | 3.59 | 0.88 |
| 10 | 100 | 0.0125 ms | 69.85x | 96.7 | 1.92 | 0.59 |
| 25 | 16 | 0.0529 ms | 15.77x | 370.5 | 1.18 | 0.19 |
| 50 | 4 | 0.2039 ms | 3.92x | 1,306.0 | 1.04 | 0.07 |

### 3. Uniform vs. Clustered Distribution (`5,000` Drivers, `cellSize = 5`)

| Distribution | Non-Empty Cells | Linear Avg (ms) | Grid Avg (ms) | Speedup | Drivers Scanned | Cells Checked |
|---|---:|---:|---:|---:|---:|---:|
| Uniform | 400 | 0.8331 ms | 0.0063 ms | 132.46x | 45.6 | 3.59 |
| Clustered (75% in 3 hotspots) | 389 | 0.8141 ms | 0.0077 ms | 105.73x | 58.4 | 7.45 |

> **Resume Bullet:** Built a nearest-location dispatch engine using a grid-based spatial index in Node.js, reducing k-nearest-neighbor query latency by **99.69% (326.81x faster)** versus brute-force scanning across **20,000** simulated locations.

## Project Structure

```text
nearest-driver-finder/
├── src/
│   ├── algorithm/        # GridSpatialIndex, LinearScanIndex, geometry helpers
│   ├── data/             # Simulated city driver generator & JSON-backed store
│   ├── server/           # Express REST API & static React build serving
│   └── benchmark/        # Scaling, cell-size, and distribution benchmark suite
├── client/               # React + Vite interactive dispatch map & benchmarks UI
├── test/                 # Unit, API integration, and benchmark tests (node --test)
└── docs/                 # UI screenshot and 10-minute expo prep guide
```

## Setup & Local Run

```bash
# 1. Install backend & frontend dependencies and build the React UI
npm install
npm run build:all

# 2. Run all unit, API, and benchmark tests
npm test

# 3. Run the full benchmark suite (updates src/benchmark/benchmark-results.json)
npm run benchmark

# 4. Start the full-stack server (API + React UI on http://localhost:3001)
npm start
```

For frontend hot-reload during development, run `npm start` in one terminal and `npm --prefix client run dev` in another (Vite proxies `/api` to `localhost:3001`).

## Deployment (Render / Railway)

The Express server serves the built `client/dist` bundle on `process.env.PORT`, so the entire app deploys as a single Node.js web service:
- **Build Command:** `npm install && npm run build:all`
- **Start Command:** `npm start`
- Included configs: [render.yaml](render.yaml) and [Procfile](Procfile).
