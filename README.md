# Photon Route X


Photon Route X is an interactive teaching project about routing many chip-to-chip data flows across a shared grid. It compares shortest XY paths with crossing-aware routes that can avoid busy nodes and edges, then shows the tradeoff through a 3D visualization, live metrics, and charts. The project connects to Chapter 7 by illustrating why data movement and interconnect sharing matter in domain-specific architectures and chiplet systems.

**Presenter:** Rahul Sangaramahalingam  ·  **Student ID:** M153040106  ·  **Program:** M.S., CSE  ·  **University:** NSYSU, Taiwan

## Open the demo

**GitHub Pages:** [Open Photon Route X](https://srahul04.github.io/PhotonRouteX/)

No installation is needed. In the page, try **Shuffle**, **Ring**, and **Busy shuffle**. Change the penalty slider and select a route or grid node to inspect it. The charts and counters update with the selected traffic. Scroll below the chart for the full color and marker legend.

## Run it with Docker

Install Docker Desktop, then open a terminal in the downloaded project folder and run:

```powershell
docker build -t photon-route-x .
docker run --rm -p 8001:8001 photon-route-x
```

Open <http://127.0.0.1:8001>. Leave the terminal running during the demo. Press `Ctrl+C` to stop it.

To download the project, use GitHub's **Code** button and choose **Download ZIP**, then extract the ZIP and open the extracted `PhotonRouteX` folder in VS Code. Docker runs the interactive web demo and Python simulation API together without a separate host Python setup.

## Python API

To start the Python API locally in VS Code, run these commands from the project folder:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe web_demo.py
```

If `.venv` already exists, skip the first command. The local page and Docker container use the Python router at `/api/simulate`. With the server running, open this sample request to inspect the returned JSON:

```text
http://127.0.0.1:8001/api/simulate?grid=8&flows=14&penalty=2
```

GitHub Pages is a static host. Its page runs the same deterministic routing logic in the browser and does not request a Python service. The UI stays interactive in both places. Use the local page or Docker when you want the Python API itself to run.

For the request parameters, response fields, setup, and Docker steps, see the [Python API guide](Python_API_guide.md).

## What problem does it show?

Collective operations such as AllReduce send many flows at once. If every flow takes its shortest route, several can reuse the same grid nodes and edges. That shared use is a simple model of routing contention. Photon Route X adds a penalty for busy resources. A larger penalty can make routes detour, trading extra hops for less shared edge use.

This illustrates a Chapter 7 domain-specific architecture point: moving data across chiplets can matter as much as computing on it. A link's peak bandwidth alone does not describe how well a many-flow interconnect behaves.

## Screenshots

The first image shows the main demo. The other views show how changing the traffic pattern changes the routing picture and counters.

![Full demo page with 3D routes, metrics, penalty sweep, and matching legend](docs/images/01-live-demo-overview.png)

*Main view: grid routes, controls, and summary.*

![Ring traffic preset in the live demo](docs/images/02-ring-traffic.jpg)

*Ring preset: neighboring endpoints form a collective-style pattern.*

![Busy shuffle preset in the live demo](docs/images/03-busy-shuffle.jpg)

*Busy shuffle: more flows share the grid, making busy resources easier to see.*

## Example results

These results use the default 8 by 8 grid and 14 seeded flows. The hosted and local demos use the same flow generator, so identical settings route the same pairs.

| Router | Penalty | Hops | Longest flow | Shared edges | Peak edge use | Modeled loss |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| XY baseline | 0 | 59 | 13 | 11 | 3 | 5.380 |
| Crossing-aware | 0.5 | 59 | 13 | 2 | 2 | 4.480 |
| Crossing-aware | 10.0 | 61 | 15 | 5 | 2 | 4.520 |

In this run, the larger penalty takes more hops, reduces shared nodes, and increases shared edge use slightly. Modeled loss rises slightly too. The router minimizes a weighted reuse cost, so an individual metric can move in a different direction. Results depend on the traffic and penalty.

On the live page, green badges mean a metric is lower than XY, red means it is higher, and gray means it is equal. This is a routing-metric comparison, not a physical chip quality grade. The page also shows detour percentage, longest flow, and peak edge use.

## Model note

The model is named **PRX-Grid v1**. It is an abstract 8 by 8 communication graph with 64 routing nodes and 112 undirected neighbor links. It has no processor core and uses no foundry PDK. The default XY reference is 59 hops, 20 shared nodes, 28 crossing events, 11 shared edges, and 5.380 model units for 14 flows with seed 7.

Loss weights `0.02` per hop and `0.15` per shared-node event are explicit teaching assumptions, not measured values, textbook numbers, or EDA sign-off data. Shared edges are reported separately. The project does not claim to represent a fabricated photonic core.

## Repeatable benchmark

Run:

```powershell
python benchmark.py
```

The benchmark compares XY with crossing-aware routing across two flow counts, five seeded shuffle workloads, a ring pattern, four penalty weights, and a reversed flow-order check. It writes `outputs/benchmark_results.csv` and `outputs/benchmark_report.pdf`. These are results from the named graph model, not foundry measurements.

The short [benchmark PDF](outputs/benchmark_report.pdf) contains the exact default reference, formula, averaged penalty sweep, and flow-order comparison. The [raw benchmark CSV](outputs/benchmark_results.csv) contains all 72 measured rows.

Across five seeded 14-flow shuffle runs, XY averages 7.044 model units and 17.2 shared edges. Crossing-aware at penalty `0.5` averages 6.774 units and 11.4 shared edges. At penalty `10`, it averages 7.568 units and 10.6 shared edges. At penalty `2`, reversing flow order changes average loss from 7.182 to 6.742 units. These are averages over this benchmark set, not physical predictions.

**Contribution beyond the visualization:** a deterministic routing benchmark, explicit routing and metric formulas, a measured flow-order sensitivity check, and a report that exposes the tradeoffs. The 3D page presents those computations.

For a guided explanation of every term, project file, control, and metric, read the [Project Walkthrough](Project_walkthrough.md). The [step by step setup guide](Stepbystepdoc.md) covers the Python command line demo.

## Tools used

- 🧑‍💻 **VS Code** for editing and presenting the project.
- 🐍 **Python** for deterministic traffic, routing, metrics, and charts.
- ✨ **JavaScript and Three.js** for the interactive 3D browser view.
- 📦 **Docker** for running the local web demo in a container.
- 🌐 **GitHub Pages** for opening the hosted demo in a browser.
