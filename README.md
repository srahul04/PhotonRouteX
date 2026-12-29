# Photon Route X

Photon Route X is a small routing tradeoff demo for a Computer Architecture Chapter 7 presentation. It compares shortest XY routes with routes that penalize previously used grid nodes and edges. Loss values are simplified simulation model assumptions, not physical EDA sign off data or textbook constants.

## Open the hosted demo

GitHub Pages site: <https://srahul04.github.io/PhotonRouteX/>

The hosted page is static and runs the routing visualization in the browser. Its traffic generator is deterministic, but its exact flow pairs can differ from the Python CLI. The local Python server uses the Python traffic generator and is the reference for sample results in `Stepbystepdoc.md`.

The live page supports route click and hover inspection, shared-node and shared-edge overlays, Shuffle, Ring, and Busy shuffle presets, and a clickable penalty sweep chart. The 3D route segments follow the returned grid paths without smoothing. The page checks that path hops, shared nodes, and shared edge counts match the displayed metrics.

## Download and run for a professor

The professor can download the project from [GitHub as a ZIP](https://github.com/srahul04/PhotonRouteX/archive/refs/heads/main.zip) or clone it:

```powershell
git clone https://github.com/srahul04/PhotonRouteX.git
cd PhotonRouteX
```

Install Python 3.12 or newer. Then, from the project folder, run:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python demo.py
```

The terminal prints the metrics table. The charts appear in `outputs/`. To adjust the model, try:

```powershell
python demo.py --penalty 0.5
python demo.py --penalty 10.0
python demo.py --grid 10 --flows 20 --penalty 3.0
python demo.py --mode both
python demo.py --mode sweep
```

To run the local live page with the Python router, keep this command running in a terminal:

```powershell
python web_demo.py
```

Then open <http://127.0.0.1:8001>. If that port is occupied, choose another with `python web_demo.py --port 8002` and open `http://127.0.0.1:8002`.

## Docker

Build and run the local web demo without installing Python on the host:

```powershell
docker build -t photon-route-x .
docker run --rm -p 8001:8001 photon-route-x
```

Open <http://127.0.0.1:8001>. Keep the Docker command running during the demo and press `Ctrl+C` to stop it. To run the command line demo in a container:

```powershell
docker run --rm photon-route-x python demo.py --penalty 4.0
```

The command line container writes charts inside the container. Use a volume mount if you need those chart files on the host.

## Files to read

`Project_overviewdoc.md` explains the objective and Chapter 7 connection. `Stepbystepdoc.md` has the beginner setup, live walkthrough, sample results, and Q and A. `Code_generationdoc.md` contains source listings. `Codecommentsdoc.md` explains the code in plain language. The private local recitation notes are not part of this repository.

## Model assumptions and real EDA

`LOSS_PER_HOP` and `LOSS_PER_CROSSING` in `config.py` are simplified simulation model assumptions chosen to make a teaching comparison measurable. They are not measured optical values, EDA sign off results, or textbook constants. Shared nodes and shared edges are resource reuse counters in a grid abstraction. They are not exact physical waveguide intersection counts. The model omits geometry, wavelength assignment, thermal tuning, optical power, process variation, design rule checking, and timing closure.
