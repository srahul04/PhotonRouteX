# Project overview: Photon Route X

## The idea in one minute

Photon Route X is a small teaching simulation. It sends several communication flows across a square grid, then compares two routing choices.

Think of the grid as a city and each flow as a delivery van. The XY router takes a shortest route by going horizontally and then vertically. If many vans choose the same intersections or streets, those places get busy. The crossing aware router checks which grid nodes and links earlier flows used, then gives busy places an extra cost. At a high penalty it can take a longer detour.

In this project, the red markers mean that multiple flows use the same grid node. Shared edges are counted separately. These are simple congestion and overlap indicators. They are not a physical drawing of two waveguides crossing in silicon.

## Project objective

Compare a shortest Manhattan route with a route that accounts for previously used nodes and edges. Show the tradeoff through total hops, shared nodes, repeated node visits, repeated edge use, and a simplified modeled loss number. The goal is to make the routing choice visible and discussable in a live demo.

The local 3D page calls the Python traffic generator, router, and metrics code through `web_demo.py`. GitHub Pages is static, so it uses a matching browser implementation. Both use the same seeded flow generator, so the same settings produce the same source and destination pairs.

The model is named **PRX-Grid v1**. It is an abstract 8 by 8 communication graph with no processor core and no fabrication PDK. Beyond the visualization, `benchmark.py` runs seeded traffic cases, compares penalty settings, reverses flow order, verifies computed metrics, and produces a CSV plus a concise PDF report.

The visual supports hovering and clicking a grid node to see its coordinate, reuse count, and highlight the flows that pass through it. Clicking a route shows its source, destination, mode, and hop count. Red X overlays identify shared nodes and amber segments identify shared edges. A toggle hides or shows those markers. Shuffle, Ring, and Busy shuffle presets change the workload with one click. The penalty sweep reroutes the same flow pairs at six penalty values, and a chart point can set the live penalty slider.

The Three.js routes are rendered as straight segments between consecutive coordinates in each returned path. They do not use curved smoothing at turns. Browser checks compare rendered input paths with hop totals, shared node coordinates, and shared edge counts before display.

## How this connects to Chapter 7

| Chapter 7 idea | Connection in this demo | Boundary |
| --- | --- | --- |
| Data movement can cost more than arithmetic | A route with extra hops or repeated use of a shared place represents more movement and possible contention | The project does not model joules, laser power, tuning power, or circuit energy |
| Collective communication such as AllReduce | Several source and destination pairs are routed as one deterministic batch | These pairs are a small traffic pattern, not a complete AllReduce protocol or schedule |
| Pod scale interconnects | The grid is a simple picture of many connected endpoints sharing an interconnect | It is not a model of a commercial accelerator pod or its topology |
| 2.5D and 3D chiplet packaging | The grid helps explain why placement and paths matter as systems connect more chiplets | Grid coordinates are abstract. They do not represent package geometry, layers, or physical distances |
| Peak link bandwidth can mislead | A fast individual link does not by itself describe end to end performance when routes share resources | This demo counts reuse. It does not calculate bandwidth, throughput, queueing, or latency |

The main connection is the system level question: how should a group of flows share a limited interconnect? A peak bandwidth number describes an ideal link capability. It does not tell us whether many simultaneous flows compete for the same places or whether the entire collective finishes quickly.

## What the model measures

The named model is **PRX-Grid v1**, an abstract 2D communication graph. Its default fabric has 64 nodes and 112 undirected neighbor links. It has no processor core and no fabrication PDK. It represents routes between endpoints, not a physical chip layout.

* **Total hops:** number of grid steps across all flow paths.
* **Shared nodes:** grid nodes visited by at least two flows. The Python metric is named `unique_crossing_nodes` for the presentation, but interpret it as shared grid nodes in this simplified model.
* **Crossing events:** sum of the extra visits at those shared nodes. If a node is used by four flows, it contributes three events.
* **Edge crossings:** extra uses of a shared grid edge. This is an edge reuse count, not a geometric waveguide intersection count.
* **Modeled loss:** `total_hops × LOSS_PER_HOP + crossing_events × LOSS_PER_CROSSING`.

The loss and energy constants are **simplified simulation model assumptions**. They are not physical EDA sign off data, measured silicon photonics values, or textbook constants. Modeled loss is only a teaching score with arbitrary units.

## Honest limitations and real EDA work

The grid does not model real waveguide shapes, bend radii, layer changes, fabrication variation, optical power, wavelength behavior, laser power, thermal effects, or time dependent queueing. The overlap counters are proxies for a routing discussion, not physical crossings.

A real silicon photonics flow needs technology specific layout rules and design rule checking, wavelength assignment and compatibility, thermal tuning and heater planning, optical loss and power analysis, package and process constraints, plus timing and design closure. This project does not replace any of those sign off steps.

## Five slide presentation outline

1. **Motivation:** Chapter 7 data movement and collective communication. Introduce the traffic on light highways analogy.
2. **Problem model:** Show the square grid and several flows. Explain that XY is short but can reuse busy nodes and edges.
3. **Routing choices:** Compare XY with crossing aware routing. Explain the penalty as how strongly the router dislikes already used places.
4. **Live results:** Inspect an individual flow, switch between traffic presets, and use the penalty sweep chart to show the hop versus overlap tradeoff. Point out cases where modeled loss does not improve.
5. **Scope and next steps:** State that this is a deterministic software model. Name the physical EDA work that would be needed before making silicon claims.

## Short introduction for the professor or TA

**English**

“I chose Crossing Aware Collective Routing as a small simulation connected to Chapter 7’s data movement and interconnect topics. It compares shortest XY paths with paths that penalize already used grid nodes and edges. I will show how the penalty changes the routes and the tradeoff between extra hops and shared resources. The loss constants are simplified model assumptions, not physical EDA sign off values.”

**繁體中文**

「我選擇了考量共享資源的集體通訊繞線作為小型模擬，連結第七章的資料搬運與互連主題。這個展示會比較 XY 最短路徑與對已使用節點和邊增加成本的路徑，並觀察懲罰權重如何改變路線，以及額外跳數和資源重用之間的取捨。損耗常數只是簡化的模擬假設，不是實體 EDA 簽核數據。」
