# Step by step guide for a first demo

This guide assumes you are using Windows and VS Code or Antigravity. You do not need to understand the routing code before running it.

## 1. Open the correct folder

In VS Code, choose **File**, then **Open Folder**, and select `photon_route_x`. The terminal must be in that folder. In PowerShell, check the prompt ends with `\photon_route_x`.

```powershell
cd "C:\Users\ADMIN\Desktop\AntiG\Crossing-Aware Collective Routing\photon_route_x"
```

If you are already in the parent `Crossing-Aware Collective Routing` folder, use:

```powershell
cd .\photon_route_x
```

## 2. Create and prepare the Python environment

If `.venv` already exists, activate it and install the listed dependency:

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

If you are starting from a clean clone or ZIP and `.venv` does not exist, create it first:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

You can avoid activation and call the project interpreter directly:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

The project needs Python and `matplotlib`. The 3D page loads Three.js from jsDelivr, so the browser needs internet access for that library.

The routing model is named **PRX-Grid v1**. It is an abstract 8 by 8 graph with no processor core and no foundry PDK. The loss weights are visible simulation assumptions, not fabrication values.

## 3. Run the Python comparison

From the `photon_route_x` folder, run the requested baseline command:

```powershell
python demo.py
```

It prints a comparison table and writes `outputs/routing_compare.png` and `outputs/metrics_bars.png`.

For the repeatable benchmark and concise report, run:

```powershell
python benchmark.py
```

It writes `outputs/benchmark_results.csv` and `outputs/benchmark_report.pdf`. The benchmark uses five shuffle seeds, two flow counts, a ring pattern, four penalty values, and a reversed flow-order check.

Try the low penalty:

```powershell
python demo.py --penalty 0.5
```

Try a higher penalty:

```powershell
python demo.py --penalty 10.0
```

Change other live parameters:

```powershell
python demo.py --grid 10 --flows 20 --penalty 3.0
python demo.py --mode both
python demo.py --mode sweep
```

`--grid` changes the grid width and height. `--flows` changes how many source and destination pairs are routed. `--penalty` changes the extra cost for reusing nodes and edges. `--mode both` writes the route and metric comparison charts. `--mode sweep` writes `outputs/penalty_sweep.png` for several penalty values.

## 4. Run the live 3D simulation

Open a second terminal in the same `photon_route_x` folder and start the local server:

```powershell
python web_demo.py
```

The server prints its URL. The default is `http://127.0.0.1:8001`. Open that address in the browser. Leave the terminal open while the page is in use. Press `Ctrl+C` in that terminal when you are done.

The page has a 3D grid, source and destination markers, animated route pulses, live metrics, route inspection, crossing overlays, and a penalty sweep chart. Drag to orbit and scroll to zoom. The **Aware**, **XY baseline**, and **Compare** buttons change which paths are drawn.

### Python API check

The local page uses the Python API. With `python web_demo.py` still running, open this address in another browser tab:

```text
http://127.0.0.1:8001/api/simulate?grid=8&flows=14&penalty=2
```

The browser should show JSON containing the model settings, flow pairs, XY routes, crossing-aware routes, and metrics. Return to `http://127.0.0.1:8001/` for the visual demo. Docker serves the same Python API on port `8001`.

GitHub Pages is a static host, so it runs the same deterministic routing logic in the browser. It does not call a missing Python endpoint. The API-backed local and Docker demos use `web_demo.py`.

For the complete endpoint field list and query limits, see [Python API Guide](Python_API_guide.md).

If the default port is occupied, use another one:

```powershell
python web_demo.py --port 8002
```

Then open `http://127.0.0.1:8002`.

## 5. Interactive controls and what they mean

* **Shuffle** selects deterministic collective shuffle traffic with the familiar default size.
* **Ring** selects traffic requests that move between neighboring positions around the grid perimeter.
* **Busy shuffle** uses more flows and a stronger penalty to make congestion easier to see.
* **Click a colored route** to isolate it. The inspector tells you the flow number, route mode, source, destination, and hop count. Hover also shows a small route label. Click **Clear selected flow** to restore all paths.
* **Show shared-node X markers and edge heat** controls both overlays. Red X marks are nodes used by multiple flows. Amber segments are edges used repeatedly. The metric cards count those same shared resources.
* **Penalty sweep** shows modeled loss for the current traffic at six penalty values. Click a point to set the penalty slider and rerun the simulation.

The route tubes are drawn as straight segments between each adjacent pair of grid coordinates in the returned path. There is no smoothing across turns. The page checks that each step moves to a neighboring cell, that summed path steps equal the hop metric, that red marker coordinates equal the shared nodes, and that amber edge reuse equals the shared edge metric. A mismatch raises a visible simulation error instead of silently presenting inconsistent graphics.

## 6. Live presentation walkthrough

1. Start on the 3D page. Say: “Each colored path is one communication flow. The grid is an abstract interconnect. Cyan marks the source and orange marks the destination.”
2. Click **XY baseline**. Say: “This is the shortest Manhattan route. Each route takes X steps, then Y steps.”
3. Click **Aware** and leave the overlay checkbox selected. Say: “Red X markers show shared nodes. Amber glowing segments show shared edges. The cards below count the same resource reuse visible here.”
   Read the result badges as routing comparisons: green means lower cost than XY, red means higher, and gray means equal. The longest-flow card is the largest individual route, and peak edge use identifies the busiest link.
4. Click one colored path. Read the flow number, endpoints, and hops in the inspector. Say: “I can inspect an individual flow and trace its exact grid path.” Click **Clear selected flow**.
5. Click **Ring**. Say: “This preset changes the workload to neighbor communication around the perimeter.” Then click **Busy shuffle** and point out the higher flow count and denser traffic.
6. Click a point on the **Penalty sweep** chart. Say: “Each point reroutes this same traffic sample with a different penalty. The score can rise or fall because detours trade hops against shared resources.”
7. Return to **Shuffle**. Set **Congestion penalty** to `0.5`, then click **Recompute routing**. Note the route shapes and metrics.
8. Set the penalty to `4.0`, then recompute. Compare the longer detours and shared edges. For the default Python sample, penalties `4.0` and `10.0` produce the same routes, so use `0.5` versus `4.0` for the clearest change.
9. Click **Compare** to see both route sets. Toggle the crossing overlay off and on to show how the red and amber marks map to the counts. Finish by reading the model assumptions note aloud.

GitHub Pages and the Python API use the same Mulberry32 seeded flow generator. With matching settings, they create matching flow pairs. GitHub Pages runs routing in the browser because it only serves static files. The local page and Docker container send routing requests to Python at `/api/simulate`.

## 7. Verified sample results

These numbers were measured with grid `8`, flows `14`, seed `7`, and the current code. Values compare the crossing aware router at each penalty with the same XY baseline.

| Penalty | Aware hops | Shared nodes | Crossing events | Shared edges | Modeled loss | Aware paths different from previous row |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.5 | 59 | 19 | 22 | 2 | 4.480 | Baseline comparison |
| 4.0 | 61 | 16 | 22 | 5 | 4.520 | 3 of 14 differ from 0.5 |
| 10.0 | 61 | 16 | 22 | 5 | 4.520 | 0 of 14 differ from 4.0 |

The XY baseline at all three settings is 59 hops, 20 shared nodes, 28 crossing events, 11 shared edges, and 5.380 modeled loss units. The table is not a promise that crossing aware routing always lowers loss. In this sample the higher penalty slightly reduces shared-node count but increases hops and shared-edge use. Modeled loss rises slightly. The penalty optimizes combined node and edge reuse cost, so individual metrics can move differently.

## 8. Beginner friendly Q and A

**What does the penalty mean?** It is a knob that says how much the router should avoid places already used by earlier flows. Higher means detours are more acceptable.

**Why does a higher penalty sometimes make the answer worse?** The model has a particular scoring rule and traffic sample. Avoiding a shared place can require extra hops. The demo makes the tradeoff visible; it does not guarantee one metric improves every time.

**Are the red markers real optical crossings?** No. They mark shared grid nodes. Shared edge counts are also simple reuse counts. Real geometry is not modeled.

**Why are some path lines elevated?** Small height offsets keep routes visible when they share a grid connection. These offsets are for screen readability only and are not physical chip layers.

**Does the chart use the same flows as the 3D view?** Yes. It reuses the current deterministic flow list. Python and browser modes use the same generator for matching settings.

**Is the loss number from silicon photonics data?** No. It uses explicitly labeled simplified simulation model assumptions.

**How does this relate to Chapter 7?** It illustrates that data movement and shared interconnect resources matter when multiple flows communicate. It does not model a real accelerator, package, or AllReduce schedule.
