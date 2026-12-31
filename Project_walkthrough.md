# Photon Route X: Project Walkthrough

This guide follows the same order as a short demo: understand the question, open the simulation, try the controls, then look at the files and results.

## 1. The project in one minute

Imagine many delivery trips crossing the same small road network at once. The shortest trip for each driver may send many drivers through the same intersections. Photon Route X models that idea with data flows on a grid.

The **XY baseline** routes each flow horizontally, then vertically. It is simple and uses a Manhattan shortest path. The **crossing-aware router** considers how busy grid resources already are and can choose a longer route to reduce shared use.

This is connected to Chapter 7 because chiplet systems and collective operations such as AllReduce move a lot of data between compute units. Peak link bandwidth is only one part of performance. How flows share the interconnect also matters.

The model is named **PRX-Grid v1**. It is an abstract 8 by 8 communication graph with 64 nodes and 112 undirected neighbor links. It has no processor core and no foundry PDK. The loss weights are teaching assumptions, not fabrication values.

### Terms used in the demo

| Term | Meaning in this project |
| --- | --- |
| **Grid node** | One coordinate in the 2D routing fabric. It represents a routing point in the teaching model. |
| **Flow** | One source and destination pair that needs a path. |
| **Path** | The ordered grid nodes a flow visits from source to destination. |
| **Hop** | One move from a grid node to a neighboring node. A path with more steps has more hops. |
| **XY route** | A shortest Manhattan path that finishes the X direction before the Y direction. |
| **Crossing node / shared node** | A grid node used by multiple routed paths. It is a contention proxy, not a physical optical crossing. |
| **Crossing event** | Reuse of a node by additional paths, counted by the metrics code. |
| **Shared edge** | A grid link used by multiple paths. This helps show when flows reuse the same segment. |
| **Penalty** | Extra routing cost for using resources already used by earlier flows. A higher value encourages detours. |
| **Modeled loss** | A teaching score formed from hop and crossing-event counts using constants in `config.py`. |
| **Traffic pattern** | The source/destination arrangement, such as shuffle or perimeter ring. |
| **Penalty sweep** | Results for the same traffic routed repeatedly with several penalty values. |

The loss constants are **simplified simulation model assumptions**. They are not measured optical values, textbook values, or physical EDA sign-off data. The project does not model wavelength assignment, thermal tuning, optical power, design-rule checking, or timing closure.

## 2. Open and use the live demo

### Open it

1. Open [Photon Route X on GitHub Pages](https://srahul04.github.io/PhotonRouteX/).
2. Wait for the 3D grid, controls, and metrics to appear. The hosted demo does not need a Python install.
3. Drag the grid to orbit it. Use the mouse wheel to zoom.

The visual model uses Three.js. The hosted site loads Three.js from jsDelivr, so the browser needs internet access.

Scroll below the penalty chart to the **Legend · reading the fabric** panel. Its swatches match the actual 3D elements: cyan source, orange destination, red shared-node X, yellow shared-edge line, multicolor crossing-aware paths, blue XY paths, gray grid nodes, and the pale yellow selected path.

### Try one clear experiment

1. Start with **Shuffle** and the displayed default values.
2. Look at the selected **Aware** routing layer and note the hop and shared-edge metrics.
3. Select **XY baseline** to see the shortest-path comparison. Select **Compare** to draw both route sets.
4. Move **Congestion penalty** toward `0.5`, then toward `10.0`. The page recomputes paths and updates the counters and penalty chart.
5. Click **Busy shuffle** to create a busier traffic sample. Click **Ring** to change the source and destination arrangement.
6. Turn off **Show shared-node X markers and edge heat** to hide those overlays. Turn it on again to restore them.
7. Hover over a grid node to see its coordinate and reuse count. Click a node to highlight the flows that pass through it. Click a colored path to inspect its source, destination, and hop count. Click **Clear selection** to return to the full view.
8. Use **Reset** to return the controls to their starting values.

### What each control changes

| Control | Live effect |
| --- | --- |
| **Fabric dimension** slider | Changes the grid width and height, then routes flows on the new grid. |
| **Collective flows** slider | Changes how many source/destination pairs are routed. |
| **Congestion penalty** slider | Changes the additional cost of reusing busy nodes and edges. Higher values can create longer paths. |
| **Traffic pattern** menu | Selects shuffle or perimeter ring source/destination pairs. |
| **Shuffle / Ring / Busy shuffle** buttons | Load a ready traffic preset and immediately update the demo. Busy shuffle uses a larger flow set and penalty to make shared use easier to see. |
| **Aware / XY baseline / Compare** buttons | Choose which route set is drawn. They change the view, not the underlying traffic. |
| **Shared-node X markers and edge heat** checkbox | Shows or hides red X markers at shared nodes and amber highlighting on shared edges. |
| **Recompute routing** button | Runs the current settings through the Python simulation and refreshes routes, metrics, and sweep data. |
| **Penalty sweep** chart | Shows modeled loss for the same traffic at different penalty values. Select a point to inspect that setting. |
| **Reset camera** button | Restores the 3D camera angle and zoom. |
| **Reset** button | Restores the control settings to their initial values. |

### How to read the metrics

- **Total hops** measures the total number of grid moves across all flows. Fewer hops usually means shorter routes.
- **Longest flow** is the hop count on the single longest route. It is a route-length proxy for the slowest participant in a collective.
- **Shared nodes** counts grid nodes used by more than one flow.
- **Crossing events** counts the repeated uses contributing to shared-node contention.
- **Shared edges** counts grid links used by multiple flows.
- **Peak edge use** is the largest number of flows using any one grid link.
- **Detour vs XY** is the percentage change in total hops from the XY baseline.
- **Modeled loss** adds the configured per-hop and per-crossing assumptions. It is a comparison score, not physical optical loss.

A high penalty can reduce shared edges while increasing hops. Modeled loss may go up or down because it includes both route length and crossing events. The demo illustrates a tradeoff, not a guarantee that one route is always better.

In the result cards, green means the value is lower than XY, red means higher, and gray means equal. This compares routing metrics only. It does not grade the quality of a physical chip.

## 3. Project files, in simple terms

| File or folder | What it does |
| --- | --- |
| `config.py` | Keeps default grid size, flow count, random seed, penalty, loss assumptions, and output folder in one place. |
| `traffic.py` | Creates repeatable source/destination pairs for shuffle and ring traffic. |
| `routers.py` | Contains the XY baseline and crossing-aware routing algorithms, plus the function that routes all flows. |
| `metrics.py` | Counts hops, shared nodes, crossing events, shared edges, and modeled loss. |
| `charts.py` | Writes the Python comparison charts into `outputs/`. |
| `demo.py` | Runs the command-line Python experiment and prints its summary table. |
| `benchmark.py` | Repeats the routing comparison across seeded workloads, penalty weights, and reversed flow order, then writes CSV and PDF results. |
| `web_demo.py` | Serves the local browser demo and connects its controls to the Python router through a small JSON API. |
| `Python_API_guide.md` | Explains how to install, start, and inspect the Python API locally or in Docker. |
| `index.html` | Defines the browser page, labels, controls, and layout. |
| `app.js` | Draws and animates the 3D grid, handles browser interactions, and displays returned paths and metrics. |
| `docs/` | Contains the GitHub Pages site and screenshots used in the repository README. |
| `Python_API_guide.md` | Lists API setup, query fields, Docker usage, and the static hosting boundary. |
| `outputs/` | Receives charts created by `demo.py`. |
| `requirements.txt` | Lists the Python dependency, matplotlib. |
| `Dockerfile` | Packages the local Python web demo so it can run in Docker. |
| `README.md` | Short project introduction and professor-facing run instructions. |

### How the pieces connect

1. `traffic.py` makes a deterministic list of flows.
2. `routers.py` routes those flows with XY and crossing-aware strategies.
3. `metrics.py` measures both route sets.
4. The local page and Docker container call `/api/simulate`. `web_demo.py` runs the Python router and returns paths and metrics as JSON. GitHub Pages is static and selects the same routing logic in the browser directly.
5. `app.js` draws the returned paths in Three.js. The displayed route geometry follows the grid path, and the counters come from the same simulation response.
6. For the command-line version, `demo.py` prints the comparison and `charts.py` saves PNG charts.

## 4. Presenter notes

You can say:

> “This demo compares shortest routing with routing that accounts for shared resources. I will change the penalty and show how route length and resource reuse shift. The numbers are simplified teaching metrics, not a silicon-photonics sign-off result.”

Use the results as evidence of the tradeoff. For the default Python experiment, penalty `0.5` gives 59 aware-router hops and 2 shared edges. Penalty `10.0` gives 61 hops and 5 shared edges. The route is longer and shared edge use rises in this deterministic sample, while shared nodes decrease. The penalty optimizes combined busy-node and busy-edge cost, not every metric independently.

For a local Docker run, follow the two commands in [README.md](README.md). The container serves the demo at `http://127.0.0.1:8001`.

To reproduce the expanded benchmark and report, run `python benchmark.py`. It saves all 72 rows to `outputs/benchmark_results.csv` and a short summary to `outputs/benchmark_report.pdf`.
