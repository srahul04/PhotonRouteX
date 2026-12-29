# Photon Route X

A small, deterministic Python simulation for a Chapter 7 / domain-specific architecture presentation. It compares fixed XY routing with sequential crossing-aware routing on a 2D grid.

## Install

From this directory, create and activate a virtual environment, then install the single Python dependency:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

## Run

```bash
python demo.py
python demo.py --penalty 0.5
python demo.py --penalty 10.0
python demo.py --grid 10 --flows 20 --penalty 3.0
python demo.py --mode both
python demo.py --mode sweep
```

`--grid`, `--flows`, and `--penalty` adjust the live demo. `--mode both` (the default) writes `outputs/routing_compare.png` and `outputs/metrics_bars.png`. `--mode sweep` writes `outputs/penalty_sweep.png`.

## Open the live 3D demo

Start the local server from this directory:

```powershell
.\.venv\Scripts\python.exe web_demo.py
```

Then open <http://127.0.0.1:8001> in a browser. Keep the server terminal open while presenting; press `Ctrl+C` there when finished. The page uses the existing Python traffic, routing, and metrics modules through a local JSON endpoint. Three.js is loaded from jsDelivr, so the browser needs internet access. Drag to orbit, scroll to zoom, and use **Recompute routing** after changing the controls. If port 8001 is occupied, choose another with `web_demo.py --port 8002` and open the matching URL.

## Inspect outputs

Open the PNG files in `outputs/`. The comparison image shows per-flow routes and red X markers at nodes used by multiple flows. The bars chart summarizes hops, shared nodes, crossing events, shared edges, and modeled loss.

## Model Assumptions vs. Real EDA

`LOSS_PER_HOP` and `LOSS_PER_CROSSING` in `config.py` are simplified simulation model assumptions chosen to make the demo measurable. They are not physical silicon-photonics values, EDA sign-off data, or textbook constants. The grid omits detailed waveguide geometry, process variation, optical/electrical effects, design rules, and technology-specific constraints. Treat the output as a routing trade-off illustration, not a fabrication prediction.

## Beginner notes

See `Project_overviewdoc.md` for the objective and Chapter 7 connection, `Stepbystepdoc.md` for presentation steps and verified results, `Code_generationdoc.md` for source listings, and `Codecommentsdoc.md` for a plain language code tour.
