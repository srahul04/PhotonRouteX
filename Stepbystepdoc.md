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

## 3. Run the Python comparison

From the `photon_route_x` folder, run the requested baseline command:

```powershell
python demo.py
```

It prints a comparison table and writes `outputs/routing_compare.png` and `outputs/metrics_bars.png`.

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

The page has a 3D grid, source and destination markers, animated route pulses, shared node markers, and live metric cards. Drag to orbit and scroll to zoom. The **Aware**, **XY baseline**, and **Compare** buttons change which paths are drawn.

If the default port is occupied, use another one:

```powershell
python web_demo.py --port 8002
```

Then open `http://127.0.0.1:8002`.

## 5. Live presentation walkthrough

1. Start on the 3D page with the default 8 by 8 grid and 14 flows. Say: “Each colored line is one communication flow. The grid represents possible interconnect routes.”
2. Click **XY baseline**. Say: “This is the simple shortest route. It moves across X, then Y, so it uses the fewest Manhattan hops.”
3. Click **Aware**. Point to the glowing red shared nodes. Say: “The aware router sees where previous flows have gone and adds a cost for reused nodes and links.”
4. Set **Congestion penalty** to `0.5`, then click **Recompute routing**. Point out the low hop count and compare the shared edges.
5. Set the penalty to `4.0`, click **Recompute routing**, and describe the extra hops as detours.
6. Set the penalty to `10.0`, click **Recompute routing**. For the fixed default traffic, 4.0 and 10.0 currently produce the same routes. Explain that this traffic pattern has reached a routing choice plateau. Use 0.5 versus 4.0 for a visible contrast.
7. Click **Compare** to show both route styles. Finish by reading the model assumptions note aloud. Do not describe the modeled units as measured physical loss or energy.

## 6. Verified sample results

These numbers were measured with grid `8`, flows `14`, seed `7`, and the current code. Values compare the crossing aware router at each penalty with the same XY baseline.

| Penalty | Aware hops | Shared nodes | Crossing events | Shared edges | Modeled loss | Aware paths different from previous row |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.5 | 88 | 36 | 51 | 22 | 9.410 | Baseline comparison |
| 4.0 | 100 | 37 | 51 | 17 | 9.650 | 7 of 14 differ from 0.5 |
| 10.0 | 100 | 37 | 51 | 17 | 9.650 | 0 of 14 differ from 4.0 |

The XY baseline at all three settings is 88 hops, 30 shared nodes, 52 crossing events, 29 shared edges, and 9.560 modeled loss units. The table is not a promise that crossing aware routing always lowers loss. In this sample it reduces shared edge use, but the higher hop count slightly raises modeled loss. That is a useful tradeoff result, not a failure.

## 7. Beginner friendly Q and A

**What does the penalty mean?** It is a knob that says how much the router should avoid places already used by earlier flows. Higher means detours are more acceptable.

**Why does a higher penalty sometimes make the answer worse?** The model has a particular scoring rule and traffic sample. Avoiding a shared place can require extra hops. The demo makes the tradeoff visible; it does not guarantee one metric improves every time.

**Are the red markers real optical crossings?** No. They mark shared grid nodes. Shared edge counts are also simple reuse counts. Real geometry is not modeled.

**Is the loss number from silicon photonics data?** No. It uses explicitly labeled simplified simulation model assumptions.

**How does this relate to Chapter 7?** It illustrates that data movement and shared interconnect resources matter when multiple flows communicate. It does not model a real accelerator, package, or AllReduce schedule.
