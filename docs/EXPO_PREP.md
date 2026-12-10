# 10-Minute Expo — Team 6 Presentation & Q&A Guide

**Team 6:** Manjunath Reddy Dhanireddy (`24311A05GW`), Cheruku Rithika (`24311A05U6`), Peddi Suraj (`24311A66E9`)  
**Project:** NearestPlaceFinder (Rapido/Uber Nearest-Driver Dispatch)

---

## 1. 10-Minute Time Split (All 3 Members Speak)

| Window | Segment | Speaker Suggestion | Key Points |
|---|---|---|---|
| **0:00–1:00** | **STAR Pitch (60s, no slide reading)** | Member 1 | Situation, Task, Action, Result (`326.81x` speedup / `99.69%` latency drop at 20,000 drivers). |
| **1:00–4:00** | **Live Demo Walkthrough** | Member 2 | Click pickup on city map -> show yellow query cell, blue checked-cells ring, `100% Exact Parity` badge, ETA list -> toggle `Set Busy` -> switch to `Clustered` or `20,000` drivers. |
| **4:00–6:00** | **Algorithm Explanation** | Member 1 / 3 | `floor(x / cellSize)` bucketing (`O(1)` insert/move), outward Chebyshev ring expansion, and why exact stopping (`minOutside > d_k`) prevents boundary errors. |
| **6:00–8:00** | **Benchmark Results** | Member 3 | Open **Benchmarks** tab: `35.5x` (1k) -> `148.21x` (5k) -> `326.81x` (20k); cell-size trade-off (`cellSize=5` vs `50` & `1`); uniform vs. clustered (`132.46x` vs `105.73x`). |
| **8:00–10:00** | **Live Q&A** | All 3 | Any member can be asked any question below — no notes, no re-running scripts mid-answer. |

---

## 2. 60-Second STAR Pitch

- **Situation:** *"On a ride-hailing app like Rapido or Uber, thousands of riders request pickups every minute across a city with 20,000 active drivers."*
- **Task:** *"Our dispatch engine has to find the `k` nearest available drivers in real time without brute-force scanning every driver in the city on every request."*
- **Action:** *"We built a grid-based spatial index in Node.js that buckets drivers into fixed city cells in `O(1)` time and searches outward in expanding rings with an exact geometric stopping check, backed by an Express API and an interactive React dispatch map."*
- **Result:** *"Across 20,000 simulated drivers, our grid index delivers 100% identical results to a linear scan while cutting query latency by **99.69%** — running **326.81x faster** and evaluating under **100** drivers instead of **20,000**."*

---

## 3. Core Interview Questions & Answers

### Q1: How do you decide the cell size, and what happens if it is too large or too small?
- **How to choose:** Pick `cellSize` relative to average driver density and typical `k` so each cell holds roughly a few to ~20 drivers (in our `[0, 100]^2` city at 5,000 drivers, `cellSize = 5` yields `400` cells with ~`12.5` drivers/cell).
- **Too large (`cellSize = 50`):** Only 4 cells; each bucket holds ~1,250 drivers, so the query degrades toward linear scan (`3.92x` speedup, scanning `1,306` drivers).
- **Too small (`cellSize = 1`):** `3,991` non-empty cells; higher hash-map memory overhead and queries must expand across multiple mostly empty rings (`2.15` rings, `9.38` cells checked).

### Q2: When the query cell lacks `k` candidates (or has boundary issues), how does ring expansion work, and how do you know when to stop?
- **Ring expansion:** Starting at `ring = 0` (the pickup cell `(qCellX, qCellY)`), each step `ring = 1, 2, ...` inspects the perimeter cells at Chebyshev distance `max(|cx - qCellX|, |cy - qCellY|) == ring`.
- **When to stop (exactness guarantee):** Stopping as soon as we collect `k` drivers is **wrong** if the pickup is near a cell edge (like the PDF's Pre-Work Exercise: `(4,4)` with `cellSize=5` has `X(3,4)` and `W(1,1)` in `(0,0)`, yet `Y(7,2)` in `(1,0)` is closer than `W`). So we track `d_k` (the `k`-th smallest distance found) and compute the minimum distance from `(qx, qy)` to any cell outside the current ring. We stop only when `minOutside > d_k` (or all active cells are covered), and sort candidates by exact distance.
- **Individual cell pruning:** Even inside the next ring, any cell whose closest point to `(qx, qy)` is farther than `d_k` is skipped without inspecting its drivers.

### Q3: What happens if all locations are clustered in one small area instead of spread out evenly? How do you fix it?
- **Impact:** Hot cells accumulate a large fraction of `n` drivers (so querying inside a hotspot scans a huge bucket, approaching `O(n)`), while querying outside hotspots expands across many empty rings before reaching any drivers. In our benchmark at 5,000 drivers, switching from uniform to clustered (75% in 3 hotspots) increased cells checked from `3.59` to `7.45` and lowered speedup from `132.46x` to `105.73x`.
- **Fixes:** Use a **Quadtree** (recursively splits only dense cells), a **k-d tree**, or **multi-resolution Geohash / H3** cells so cell granularity adapts to local driver density.

---

## 4. Pre-Expo Checklist
- [ ] Push all commits to GitHub (submit repo link on **Dec 13**).
- [ ] Deploy on Render/Railway and test the live URL.
- [ ] Record a 2–3 minute MP4 screen backup showing Live Dispatch + Benchmarks in case Wi-Fi/deploy fails during the **Dec 15** expo.
- [ ] Prepare **1 slide maximum** (either `docs/screenshot.png` or the Scaling Benchmark table).
