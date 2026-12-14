# NearestPlaceFinder (SmartRide Dispatch Console) — Rapido/Uber Nearest-Driver Dispatch Engine

**Team 6 (SNIST Y24 Phase 2 Project):**
- **Manjunath Reddy Dhanireddy** (`24311A05GW`)
- **Cheruku Rithika** (`24311A05U6`)
- **Suraj Peddi** (`24311A66E9`)

![SmartRide Dispatch Console Live UI](screenshot.png)

## Problem Statement

In a ride-hailing platform (Rapido/Uber-style), when a rider requests a pickup at `(x, y)`, the dispatch engine must find the **`k` nearest available drivers** in real time—filtered optionally by vehicle type (`bike`, `auto`, `cab`) and availability—without scanning every active driver across the entire city.

## Chosen Algorithm & Why

We implemented a **Uniform Grid Spatial Index (`GridSpatialIndex`)** and benchmarked it against a **Naive Linear Scan (`LinearScanIndex`)**.

- **Why Naive Linear Scan Falls Short:** Every query computes the Euclidean distance from `(x, y)` to all `n` drivers (`O(n)`), even when 99% of drivers are kilometers away across the city.
- **How the Grid Index Works:**
  1. **Bucketing (`O(1)` average insert/update/remove):** Divides the 2D city plane into fixed `cellSize × cellSize` square cells (`cellX = Math.floor(x / cellSize)`, `cellY = Math.floor(y / cellSize)`). Each non-empty cell stores only the drivers currently inside it, using swap-pop removal for `O(1)` bucket updates when drivers move across cells or go offline.
  2. **Outward Ring Expansion:** A query starts at the pickup cell `(qCellX, qCellY)` (`ring = 0`) and expands outward in Chebyshev rings (`ring = 1, 2, ...`), with a sparse-map safeguard that switches to scanning remaining non-empty buckets directly whenever a ring perimeter (`8 * ring`) exceeds the total non-empty cell count.
  3. **Exact Geometric Stopping Condition:** Collecting `k` candidates in `ring = 0` is **not** always sufficient—a driver just across a nearby cell boundary can be closer than a driver inside the opposite corner of the pickup cell. The query stops only once we have `k` candidates **and** the minimum squared distance to any unvisited outer ring exceeds the `k`-th best squared distance found so far (`minOutsideSq > kthDistSq`), pruning any individual cell whose closest border (`minSquaredDistanceToCell`) is already farther than `kthDistSq`. This guarantees **100% exact parity** with linear scan.

## Time & Space Complexity

| Approach | Insert / Move | Query Time (`k` nearest) | Space |
|---|---|---|---|
| **Linear Scan (Naive)** | `O(1)` | `O(n)` per query (scans all `n` drivers) | `O(n)` |
| **Grid Spatial Index** | `O(1)` average | Checks only nearby cells around `(qCellX, qCellY)` until `minOutside > d_k` | `O(n)` (each driver stored once, bucketed by non-empty cell) |

## Engineering Trade-Offs

1. **Cell Size (`cellSize`):**
   - **Too large** (e.g., `50` on a `100 × 100` map → `4` cells): Too many drivers share each bucket, degrading toward linear scan (`4.33x` speedup, `1,306` drivers scanned per query at 5,000 drivers).
   - **Too small** (e.g., `1` → `3,991` non-empty cells): Queries expand multiple rings (`2.15` rings, `9.38` cells checked) through mostly empty cells and allocate thousands of map buckets.
   - **Balanced (`cellSize = 5`):** `400` cells across `[0, 100]^2` gives ~`12.5` drivers per cell at 5,000 drivers (`108.24x` speedup in the cell-size suite, `3.59` cells checked per query, `45.6` drivers scanned), offering the best speed-to-memory balance.
2. **Clustered Hotspots:**
   - When 75% of drivers cluster in 3 hotspots (`5,000` drivers, `cellSize = 5`), queries outside hotspots expand more rings (`7.45` vs. `3.59` cells checked) and hotspot cells hold denser buckets (`74.74x` vs. `128.37x` speedup, P95 latency `0.055452 ms` vs. `0.017756 ms`). Adaptive structures like **Quadtrees**, **k-d trees**, or **hierarchical Geohashes / H3** subdivide dense hotspots further.

## SmartRide Dispatch Console Features

- **Interactive Dual-Canvas City Grid (`CityGridMap`):** Click or drag to reposition the pickup pin (with `Arrow` keys and `Shift + Arrow` for 5-unit steps), toggle map layers (`Grid`, `Searched cells`, `Fleet`, `Busy`), switch to **Zoom to matches**, or toggle between **Set pickup** and **Add driver** click modes.
- **Any-Driver Map Inspection:** Hovering or clicking any driver dot on the city map (matched or unmatched) highlights it and displays a tooltip with Driver Name, ID, Vehicle Type, Rating, Availability, exact `(x, y)` coordinates, and distance/ETA when matched.
- **Live Debounced Matching & Telemetry:** Automatically re-runs queries as `k` (`1–100`), pickup coordinates, vehicle filter (`All`, `Bike`, `Auto`, `Cab`), or `Available drivers only` changes, displaying side-by-side **Grid Index vs. Linear Scan** latency bars, speedup factor, `%` fleet scanned, cells checked, rings expanded, and a `✓ Exact parity` verification badge.
- **Fleet Controls & Export:** Reseed the fleet (`1,000` / `5,000` / `20,000` drivers in UI, up to `50,000` via API) with `Uniform` or `Clustered` distributions, toggle individual drivers busy/available, **Reset all busy → available**, export matched drivers as **CSV** or copy **JSON**, and switch between **Light / Dark** themes.
- **Benchmarks Dashboard:** Dedicated **Benchmarks** view visualizing scaling race bars, KPI summary cards, cell-size trade-off highlights, distribution comparisons, and detailed Median / P95 / Index Build Time metrics.

## Recorded Benchmark Results

Measured with `npm run benchmark` (`[0, 100]^2` city grid, `cellSize = 5`, `k = 5`, averaged across **5 alternating-order trials** of **150 query points** each with V8 warmup, median-of-trials aggregation, and 100% result parity verified):

### 1. Scaling Benchmark (`1,000` to `50,000` Drivers)

| Drivers | Linear Avg (ms) | Grid Avg (ms) | Speedup | Latency Reduction | Avg Scanned (Linear vs. Grid) | Avg Cells Checked | Parity |
|---:|---:|---:|---:|---:|---:|---:|---:|
| **1,000** | 0.1924 ms | 0.0068 ms | **28.37x** | 96.48% | 1,000 vs. 20.9 | 7.58 | 100% |
| **5,000** | 1.1693 ms | 0.0111 ms | **104.96x** | 99.05% | 5,000 vs. 45.6 | 3.59 | 100% |
| **10,000** | 2.8784 ms | 0.0123 ms | **233.84x** | 99.57% | 10,000 vs. 59.9 | 2.41 | 100% |
| **20,000** | 6.9066 ms | 0.0208 ms | **332.08x** | 99.70% | 20,000 vs. 96.7 | 1.91 | 100% |
| **50,000** | 22.0318 ms | 0.0479 ms | **460.03x** | 99.78% | 50,000 vs. 199.6 | 1.60 | 100% |

### 2. Detailed Latency & Build Time Comparison (Median, P95 & Index Build)

| Drivers | Linear Median (ms) | Grid Median (ms) | Linear P95 (ms) | Grid P95 (ms) | Linear Build (ms) | Grid Build (ms) |
|---:|---:|---:|---:|---:|---:|---:|
| **1,000** | 0.167227 ms | 0.005530 ms | 0.310136 ms | 0.010766 ms | 0.5266 ms | 2.4121 ms |
| **5,000** | 1.052174 ms | 0.011066 ms | 1.867673 ms | 0.020388 ms | 3.3848 ms | 6.2582 ms |
| **10,000** | 2.351242 ms | 0.009572 ms | 4.501315 ms | 0.026286 ms | 2.1791 ms | 5.4000 ms |
| **20,000** | 5.488184 ms | 0.016345 ms | 11.220448 ms | 0.046984 ms | 3.7291 ms | 8.8705 ms |
| **50,000** | 19.179402 ms | 0.042559 ms | 34.414994 ms | 0.122181 ms | 8.0209 ms | 16.1251 ms |

### 3. Cell Size Trade-Off (`5,000` Drivers, Uniform)

| Cell Size | Non-Empty Cells | Grid Avg (ms) | Speedup | Drivers Scanned | Cells Checked | Avg Rings |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3,991 | 0.0064 ms | 195.30x | 11.8 | 9.38 | 2.15 |
| 2 | 2,164 | 0.0056 ms | 201.18x | 19.3 | 7.98 | 1.15 |
| **5 (best balance)** | **400** | **0.0108 ms** | **108.24x** | **45.6** | **3.59** | **0.88** |
| 10 | 100 | 0.0227 ms | 49.95x | 96.7 | 1.92 | 0.59 |
| 25 | 16 | 0.0660 ms | 17.46x | 370.5 | 1.18 | 0.19 |
| 50 | 4 | 0.2763 ms | 4.33x | 1,306.0 | 1.04 | 0.07 |

### 4. Uniform vs. Clustered Distribution (`5,000` Drivers, `cellSize = 5`)

| Distribution | Non-Empty Cells | Linear Avg (ms) | Grid Avg (ms) | Speedup | Grid P95 (ms) | Drivers Scanned | Cells Checked |
|---|---:|---:|---:|---:|---:|---:|---:|
| Uniform | 400 | 1.1622 ms | 0.0091 ms | 128.37x | 0.017756 ms | 45.6 | 3.59 |
| Clustered (75% in 3 hotspots) | 389 | 1.2258 ms | 0.0164 ms | 74.74x | 0.055452 ms | 58.4 | 7.45 |

> **Resume Bullet:** Built a nearest-location dispatch engine using a grid-based spatial index in Node.js, reducing k-nearest-neighbor query latency by **99.78% (460.03x faster)** versus brute-force scanning across **50,000** simulated locations (and **99.70% / 332.08x** at **20,000** locations) with 100% exact result parity.

## REST API Endpoints

| Method & Path | Description |
|---|---|
| `GET /api/health` | Health check and current fleet/grid status |
| `POST /api/match` | Find `k` nearest drivers with optional `vehicleType`, `availableOnly`, linear scan comparison, and `visitedCells` |
| `GET /api/drivers` | List drivers (supports `limit`, `offset`, `availableOnly`, `vehicleType`) |
| `POST /api/drivers` | Insert a new custom driver into both spatial indexes |
| `PATCH /api/drivers/:id/location` | Move a driver to `(x, y)` and re-bucket in `O(1)` average time |
| `PATCH /api/drivers/:id/availability` | Toggle driver `available` status (`true` / `false`) |
| `POST /api/drivers/reset-availability` | Reset all busy drivers back to available |
| `DELETE /api/drivers/:id` | Remove a driver from both indexes |
| `POST /api/drivers/seed` | Reseed fleet (`count` 1–50,000, `cellSize`, `bounds`, `distribution`, `seed`) |
| `GET /api/benchmark` | Return recorded `src/benchmark/benchmark-results.json` report |

## Project Structure

```text
Nearest_driver_finder/
├── .github/workflows/    # GitHub Actions workflow for deploying React UI to GitHub Pages
├── src/
│   ├── algorithm/        # GridSpatialIndex, LinearScanIndex, geometry & filter helpers
│   ├── data/             # Simulated city driver generator & JSON-backed store
│   ├── server/           # Express REST API & static React build serving
│   └── benchmark/        # Multi-trial scaling, cell-size, and distribution benchmark suite
├── client/               # SmartRide Dispatch Console (React 19 + Vite interactive UI)
├── data/                 # Default persisted 5,000-driver dataset (drivers.json)
├── test/                 # Unit, API integration, and benchmark tests (node --test)
├── docs/                 # 10-minute expo prep guide and legacy UI screenshot
└── screenshot.png        # SmartRide Dispatch Console live UI screenshot
```

## Setup & Local Run

```bash
# 1. Install backend & frontend dependencies and build the React UI
npm install
npm run build:all

# 2. Run all unit, API, and benchmark tests
npm test

# 3. Run the full multi-trial benchmark suite (updates src/benchmark/benchmark-results.json)
npm run benchmark

# 4. Start the full-stack server (API + React UI on http://localhost:3001)
npm start
```

For frontend hot-reload during development, run `npm start` in one terminal and `npm --prefix client run dev` in another (Vite proxies `/api` to `localhost:3001`).

## Deployment (Render)

Live Application: https://nearest-driver-finder.onrender.com/

The Express server serves the built `client/dist` bundle and listens on `process.env.PORT`, so the whole app (API + UI) deploys as a single Render **Web Service**. The repo already includes [render.yaml](render.yaml), so you can follow steps  below.
Manual Web Service

1. In the Render dashboard, click **New +** → **Web Service** and select your GitHub repo.
2. Fill in the settings:

| Setting | Value |
|---|---|
| Runtime | `Node` |
| Branch | `main` |
| Build Command | `npm install && npm run build:all` |
| Start Command | `npm start` |
| Instance Type | `Free` |

3. Click **Create Web Service**. No environment variables are required; Render sets `PORT` automatically.

### Notes

- **Cold starts:** on the free plan the service sleeps after about 15 minutes of inactivity, so the first request afterwards can take 30 to 60 seconds. Open the URL a minute before a demo.
- **Data persistence:** on first start the server generates 5,000 drivers into `data/drivers.json`. Render's free plan has an ephemeral filesystem, so changes you make through the UI reset when the service restarts or redeploys. If the file can't be written, the app falls back to in-memory data automatically.
- **Health check:** set the service's Health Check Path to `/api/health` if you want Render to monitor it.
- **Auto-deploy:** every push to the connected branch triggers a new deploy.
