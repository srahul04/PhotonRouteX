# Code generation reference

This file contains the runnable project source, grouped by filename. The files beside this document are the versions to run. If you copy code from this reference, keep each block in its matching filename. Python files use the standard library plus `matplotlib`. The web page loads Three.js from jsDelivr. GitHub Pages uses the copies in `docs/` and the GitHub Actions workflow deploys that folder.

## `requirements.txt`

``text
matplotlib
``

## `.gitignore`

``text
.venv/
__pycache__/
*.py[cod]
Recitation_notes_local.md
``

## `.dockerignore`

``text
.git
.venv
__pycache__
*.py[cod]
Recitation_notes_local.md
photon_route_x.zip
``

## `Dockerfile`

``dockerfile
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MPLBACKEND=Agg

WORKDIR /app

COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8001
CMD ["python", "web_demo.py", "--host", "0.0.0.0", "--port", "8001"]
``

## `config.py`

``python
"""Default settings for the lightweight routing demonstration."""

GRID_SIZE = 8
NUM_FLOWS = 14
SEED = 7
PENALTY_WEIGHT = 2.0

# Simplified simulation model assumptions for visualization only; these are
# neither physical EDA sign-off values nor textbook constants.
LOSS_PER_HOP = 0.02
LOSS_PER_CROSSING = 0.15

OUTPUT_DIR = "outputs"
``

## `traffic.py`

``python
"""Deterministic collective-style traffic patterns on a square grid."""

import random


def random_pairs(grid_size, num_flows, seed=7):
    """Return reproducible, distinct source/destination pairs."""
    if grid_size < 2:
        raise ValueError("grid_size must be at least 2")
    rng = random.Random(seed)
    cells = [(x, y) for y in range(grid_size) for x in range(grid_size)]
    pairs = []
    for _ in range(num_flows):
        src, dst = rng.sample(cells, 2)
        pairs.append((src, dst))
    return pairs


def ring_like(grid_size):
    """Connect perimeter nodes in a clockwise ring-like collective pattern."""
    if grid_size < 2:
        raise ValueError("grid_size must be at least 2")
    edge = []
    edge.extend((x, 0) for x in range(grid_size))
    edge.extend((grid_size - 1, y) for y in range(1, grid_size))
    edge.extend((x, grid_size - 1) for x in range(grid_size - 2, -1, -1))
    edge.extend((0, y) for y in range(grid_size - 2, 0, -1))
    return [(edge[i], edge[(i + 1) % len(edge)]) for i in range(len(edge))]


def make_flows(grid_size=8, num_flows=14, seed=7, pattern="random"):
    """Create a deterministic list of source/destination pairs."""
    if pattern == "ring":
        ring = ring_like(grid_size)
        return [ring[i % len(ring)] for i in range(num_flows)]
    if pattern == "random":
        return random_pairs(grid_size, num_flows, seed)
    raise ValueError("pattern must be 'random' or 'ring'")
``

## `routers.py`

``python
"""Grid routing algorithms and collective usage accounting."""

from collections import Counter
import heapq


def _edge(a, b):
    """Canonical undirected edge key."""
    return tuple(sorted((a, b)))


def xy_route(src, dst):
    """Shortest Manhattan route: move in X first, then Y."""
    x, y = src
    path = [(x, y)]
    while x != dst[0]:
        x += 1 if dst[0] > x else -1
        path.append((x, y))
    while y != dst[1]:
        y += 1 if dst[1] > y else -1
        path.append((x, y))
    return path


def crossing_aware_route(src, dst, node_usage, edge_usage, penalty=2.0,
                         grid_size=None):
    """Find a shortest-like path with extra cost for already-used resources."""
    if penalty < 0:
        raise ValueError("penalty must be non-negative")
    # Dijkstra can detour across the grid when congestion cost outweighs hops.
    # If no size is supplied, use the smallest grid containing both endpoints.
    grid_size = grid_size or max(src[0], dst[0], src[1], dst[1]) + 1
    if grid_size < 1:
        raise ValueError("grid_size must be positive")
    start, goal = src, dst
    queue = [(0.0, 0, start)]
    best = {start: 0.0}
    parent = {}
    serial = 1
    while queue:
        cost, _, node = heapq.heappop(queue)
        if node == goal:
            break
        if cost != best[node]:
            continue
        x, y = node
        neighbors = [(x + 1, y), (x, y + 1), (x - 1, y), (x, y - 1)]
        for nxt in neighbors:
            if not (0 <= nxt[0] < grid_size and 0 <= nxt[1] < grid_size):
                continue
            step = 1.0 + penalty * (node_usage[nxt] + edge_usage[_edge(node, nxt)])
            new_cost = cost + step
            if new_cost < best.get(nxt, float("inf")):
                best[nxt] = new_cost
                parent[nxt] = node
                heapq.heappush(queue, (new_cost, serial, nxt))
                serial += 1
    path = [goal]
    while path[-1] != start:
        path.append(parent[path[-1]])
    path.reverse()
    return path


def route_all(flows, mode="xy", penalty=2.0, grid_size=None):
    """Route flows sequentially and return paths plus node/edge usage counts."""
    paths = []
    node_usage, edge_usage = Counter(), Counter()
    for src, dst in flows:
        if mode == "xy":
            path = xy_route(src, dst)
        elif mode in ("aware", "crossing-aware"):
            path = crossing_aware_route(src, dst, node_usage, edge_usage, penalty,
                                        grid_size)
        else:
            raise ValueError("mode must be 'xy' or 'aware'")
        paths.append(path)
        node_usage.update(path)
        edge_usage.update(_edge(a, b) for a, b in zip(path, path[1:]))
    return paths, node_usage, edge_usage
``

## `metrics.py`

``python
"""Collective routing metrics using explicitly simplified model assumptions."""

from config import LOSS_PER_CROSSING, LOSS_PER_HOP


def compute_metrics(paths, node_usage, edge_usage):
    """Return hop/crossing counts and modeled loss with a visible breakdown."""
    total_hops = sum(max(0, len(path) - 1) for path in paths)
    crossing_nodes = {node: count for node, count in node_usage.items() if count > 1}
    crossing_events = sum(count - 1 for count in crossing_nodes.values())
    edge_crossings = sum(count - 1 for count in edge_usage.values() if count > 1)
    hop_loss = total_hops * LOSS_PER_HOP
    crossing_loss = crossing_events * LOSS_PER_CROSSING
    return {
        "total_hops": total_hops,
        "unique_crossing_nodes": len(crossing_nodes),
        "crossing_events": crossing_events,
        "edge_crossings": edge_crossings,
        "modeled_loss": hop_loss + crossing_loss,
        "loss_breakdown": {"hop_loss": hop_loss, "crossing_loss": crossing_loss},
        "crossing_nodes": set(crossing_nodes),
    }
``

## `charts.py`

``python
"""PNG visualizations for paths and metric comparisons."""

from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt


def _panel(ax, paths, crossings, grid_size, title):
    colors = plt.cm.tab20.colors
    for i, path in enumerate(paths):
        xs, ys = zip(*path)
        ax.plot(xs, ys, marker="o", linewidth=1.5, markersize=3,
                color=colors[i % len(colors)], alpha=0.8)
    if crossings:
        ax.scatter([p[0] for p in crossings], [p[1] for p in crossings],
                   marker="x", s=90, linewidths=2.5, color="red", zorder=5)
    ax.set(xlim=(-0.5, grid_size - 0.5), ylim=(-0.5, grid_size - 0.5),
           title=title, xlabel="X", ylabel="Y")
    ax.set_xticks(range(grid_size))
    ax.set_yticks(range(grid_size))
    ax.grid(True, alpha=0.25)
    ax.set_aspect("equal")
    ax.invert_yaxis()


def save_comparison_chart(xy_paths, xy_metrics, aware_paths, aware_metrics,
                          grid_size, output_path="outputs/routing_compare.png"):
    """Save side-by-side path views; red X marks shared routing nodes."""
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig, axes = plt.subplots(1, 2, figsize=(12, 5.5), constrained_layout=True)
    _panel(axes[0], xy_paths, xy_metrics["crossing_nodes"], grid_size, "XY baseline")
    _panel(axes[1], aware_paths, aware_metrics["crossing_nodes"], grid_size,
           "Crossing-aware")
    fig.suptitle("Crossing-Aware Collective Routing")
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def save_bars_chart(xy_metrics, aware_metrics,
                    output_path="outputs/metrics_bars.png"):
    """Save a compact baseline versus crossing-aware metric chart."""
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    keys = ["total_hops", "unique_crossing_nodes", "crossing_events",
            "edge_crossings", "modeled_loss"]
    labels = ["Hops", "Crossing\nnodes", "Crossing\nevents", "Edge\ncrossings",
              "Modeled\nloss"]
    fig, ax = plt.subplots(figsize=(9, 4.5), constrained_layout=True)
    pos = range(len(keys))
    width = 0.36
    ax.bar([x - width / 2 for x in pos], [xy_metrics[k] for k in keys], width,
           label="XY baseline")
    ax.bar([x + width / 2 for x in pos], [aware_metrics[k] for k in keys], width,
           label="Crossing-aware")
    ax.set_xticks(list(pos), labels)
    ax.set_ylabel("Count (loss is modeled units)")
    ax.set_title("Routing metrics comparison")
    ax.legend()
    ax.grid(axis="y", alpha=0.25)
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def save_penalty_sweep(results, output_path="outputs/penalty_sweep.png"):
    """Plot crossing events and hop count across penalty settings."""
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(7, 4), constrained_layout=True)
    ax.plot([r[0] for r in results], [r[1]["crossing_events"] for r in results],
            marker="o", label="Crossing events")
    ax.plot([r[0] for r in results], [r[1]["total_hops"] for r in results],
            marker="s", label="Total hops")
    ax.set(xlabel="Penalty weight", ylabel="Count", title="Penalty sweep")
    ax.grid(True, alpha=0.3)
    ax.legend()
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path
``

## `demo.py`

``python
"""CLI entry point for the live crossing-aware routing demonstration."""

import argparse
from pathlib import Path

from charts import save_bars_chart, save_comparison_chart, save_penalty_sweep
from config import (GRID_SIZE, LOSS_PER_CROSSING, LOSS_PER_HOP, NUM_FLOWS,
                    OUTPUT_DIR, PENALTY_WEIGHT, SEED)
from metrics import compute_metrics
from routers import route_all
from traffic import make_flows


def _summary(name, metrics):
    return (f"{name:<18} {metrics['total_hops']:>5} {metrics['unique_crossing_nodes']:>8} "
            f"{metrics['crossing_events']:>8} {metrics['edge_crossings']:>7} "
            f"{metrics['modeled_loss']:>10.3f}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--grid", type=int, default=GRID_SIZE, help="square grid width")
    parser.add_argument("--flows", type=int, default=NUM_FLOWS, help="number of flows")
    parser.add_argument("--penalty", type=float, default=PENALTY_WEIGHT,
                        help="cost per occupied node/edge")
    parser.add_argument("--mode", choices=("both", "sweep"), default="both",
                        help="generate comparison charts or a penalty sweep")
    args = parser.parse_args()
    if args.grid < 2 or args.flows < 1 or args.penalty < 0:
        parser.error("grid must be >= 2, flows >= 1, and penalty >= 0")

    flows = make_flows(args.grid, args.flows, SEED)
    xy_paths, xy_nodes, xy_edges = route_all(flows, "xy")
    xy = compute_metrics(xy_paths, xy_nodes, xy_edges)
    aware_paths, aware_nodes, aware_edges = route_all(flows, "aware", args.penalty,
                                                       args.grid)
    aware = compute_metrics(aware_paths, aware_nodes, aware_edges)

    print(f"Grid {args.grid}x{args.grid} | flows {args.flows} | penalty {args.penalty:g}")
    print(f"Modeled loss assumptions: {LOSS_PER_HOP:g}/hop + {LOSS_PER_CROSSING:g}/crossing event")
    print("Algorithm            hops  X nodes  X events  X edges  loss units")
    print(_summary("XY baseline", xy))
    print(_summary("Crossing-aware", aware))
    output = Path(OUTPUT_DIR)
    if args.mode == "both":
        save_comparison_chart(xy_paths, xy, aware_paths, aware, args.grid,
                              output / "routing_compare.png")
        save_bars_chart(xy, aware, output / "metrics_bars.png")
        print(f"Charts saved in {output.resolve()}")
    else:
        sweep = []
        for value in (0.0, 0.5, 1.0, 2.0, 5.0, 10.0):
            paths, nodes, edges = route_all(flows, "aware", value, args.grid)
            sweep.append((value, compute_metrics(paths, nodes, edges)))
        save_penalty_sweep(sweep, output / "penalty_sweep.png")
        print(f"Penalty sweep chart saved in {(output / 'penalty_sweep.png').resolve()}")


if __name__ == "__main__":
    main()
``

## `web_demo.py`

``python
"""Serve the Three.js demo and expose the existing Python simulation as JSON."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse
import argparse
import json

from config import GRID_SIZE, LOSS_PER_CROSSING, LOSS_PER_HOP, NUM_FLOWS, PENALTY_WEIGHT, SEED
from metrics import compute_metrics
from routers import route_all
from traffic import make_flows


ROOT = Path(__file__).resolve().parent


def pack_metrics(metrics):
    """Convert metric values into JSON-safe types."""
    return {key: (sorted([list(point) for point in value]) if key == "crossing_nodes" else value)
            for key, value in metrics.items()}


class DemoHandler(SimpleHTTPRequestHandler):
    """Serve local assets and the project's real routing results."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path != "/api/simulate":
            if parsed.path == "/":
                self.path = "/index.html"
            return super().do_GET()
        try:
            query = parse_qs(parsed.query)
            grid = int(query.get("grid", [GRID_SIZE])[0])
            count = int(query.get("flows", [NUM_FLOWS])[0])
            penalty = float(query.get("penalty", [PENALTY_WEIGHT])[0])
            pattern = query.get("pattern", ["random"])[0]
            if not 2 <= grid <= 20 or not 1 <= count <= 80 or not 0 <= penalty <= 100:
                raise ValueError("grid 2 to 20, flows 1 to 80, penalty 0 to 100")
            if pattern not in ("random", "ring"):
                raise ValueError("pattern must be random or ring")
            flows = make_flows(grid, count, SEED, pattern)
            base_paths, base_nodes, base_edges = route_all(flows, "xy")
            aware_paths, aware_nodes, aware_edges = route_all(flows, "aware", penalty, grid)
            payload = {
                "grid": grid, "flows": count, "penalty": penalty, "pattern": pattern,
                "loss_assumptions": {"per_hop": LOSS_PER_HOP,
                                     "per_crossing": LOSS_PER_CROSSING},
                "baseline": {"paths": base_paths,
                             "metrics": pack_metrics(compute_metrics(base_paths, base_nodes, base_edges))},
                "aware": {"paths": aware_paths,
                          "metrics": pack_metrics(compute_metrics(aware_paths, aware_nodes, aware_edges))},
            }
            body = json.dumps(payload).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
        except (ValueError, TypeError) as error:
            body = json.dumps({"error": str(error)}).encode("utf-8")
            self.send_response(400)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)


def main():
    """Start the local demo server."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1", help="interface to bind")
    parser.add_argument("--port", type=int, default=8001, help="local HTTP port")
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), DemoHandler)
    display_host = "127.0.0.1" if args.host == "0.0.0.0" else args.host
    print(f"Photon Route X 3D demo: http://{display_host}:{args.port}")
    print("Press Ctrl+C to stop the local server.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping demo server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
``

## `index.html`

``html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#090d18">
  <title>Photon Route X | Collective Routing Lab</title>
  <style>
    :root{color-scheme:dark;--bg:#090d18;--panel:rgba(15,22,38,.86);--line:rgba(151,177,221,.15);--muted:#8290aa;--text:#edf4ff;--cyan:#49e6ff;--violet:#ad7cff;--orange:#ffae61;--red:#ff526e}
    *{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 64% 42%,#162548 0%,#0b1222 39%,#080c16 76%);font:14px/1.45 Inter,ui-sans-serif,system-ui,"Segoe UI",sans-serif;color:var(--text);overflow-x:hidden}
    body:before{content:"";position:fixed;inset:0;pointer-events:none;opacity:.22;background-image:linear-gradient(rgba(128,164,229,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(128,164,229,.045) 1px,transparent 1px);background-size:48px 48px;mask-image:linear-gradient(transparent,#000 14%,#000 86%,transparent)}
    .shell{position:relative;max-width:1600px;margin:auto;padding:26px 34px 22px}.topbar{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.brand{display:flex;align-items:center;gap:14px}.brandmark{width:42px;height:42px;display:grid;place-items:center;border:1px solid rgba(73,230,255,.38);border-radius:13px;color:var(--cyan);background:linear-gradient(135deg,rgba(73,230,255,.18),rgba(173,124,255,.12));box-shadow:0 0 30px rgba(73,230,255,.12);font-size:22px}.brand h1{font-size:15px;letter-spacing:.17em;text-transform:uppercase;margin:0;font-weight:750}.brand small{display:block;color:var(--muted);font-size:11px;letter-spacing:.08em;margin-top:2px}.live{display:flex;align-items:center;gap:8px;color:#a6b7d5;font-size:11px;letter-spacing:.14em;text-transform:uppercase}.dot{width:7px;height:7px;background:#60edbb;border-radius:50%;box-shadow:0 0 12px #60edbb}
    .heading{display:flex;align-items:end;justify-content:space-between;margin:0 0 18px}.heading h2{font-size:clamp(26px,3vw,40px);letter-spacing:-.045em;line-height:1.08;margin:0;font-weight:650}.heading h2 em{font-style:normal;color:var(--cyan)}.heading p{margin:9px 0 0;color:#a4b1c8;font-size:13px}.assumption{font-size:10px;color:#9ca9bf;border:1px solid var(--line);background:rgba(13,19,32,.65);padding:8px 12px;border-radius:9px;letter-spacing:.035em}.layout{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:stretch}.scene-card,.side-card,.metric-card{border:1px solid var(--line);background:linear-gradient(145deg,rgba(18,27,47,.84),rgba(10,15,27,.88));box-shadow:0 18px 48px rgba(0,0,0,.22);backdrop-filter:blur(14px);border-radius:16px}.scene-card{min-height:560px;position:relative;overflow:hidden}.scene-card:after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:16px;background:linear-gradient(125deg,rgba(73,230,255,.035),transparent 26%,transparent 72%,rgba(173,124,255,.04))}.canvas{position:absolute;inset:0}.scene-top{position:absolute;z-index:2;top:18px;left:20px;right:20px;display:flex;justify-content:space-between;align-items:start;pointer-events:none}.scene-label{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#a8b8d2}.scene-label strong{display:block;color:#ecf4ff;font-size:13px;letter-spacing:.06em;margin-top:4px}.view-chip{pointer-events:auto;border:1px solid rgba(166,187,224,.2);background:rgba(9,14,25,.7);color:#cad7ec;border-radius:8px;padding:8px 10px;font:inherit;font-size:11px;cursor:pointer}.scene-bottom{position:absolute;z-index:2;left:20px;right:20px;bottom:16px;display:flex;align-items:center;justify-content:space-between;pointer-events:none}.legend{display:flex;gap:15px;flex-wrap:wrap;color:#9eaac0;font-size:10px}.legend span{display:flex;gap:6px;align-items:center}.swatch{width:8px;height:8px;border-radius:50%;display:inline-block}.hint{font-size:10px;color:#71809b}
    .side-card{padding:18px 18px 16px;display:flex;flex-direction:column;gap:15px}.side-head{display:flex;align-items:center;justify-content:space-between}.side-head h3{font-size:12px;letter-spacing:.13em;text-transform:uppercase;margin:0}.reset{border:0;background:transparent;color:#8b9ab3;cursor:pointer;font-size:11px}.control{display:grid;gap:8px}.control-head{display:flex;justify-content:space-between;align-items:center;color:#aab7cb;font-size:11px}.control-head output{color:#f2f7ff;font-variant-numeric:tabular-nums}.range{width:100%;accent-color:var(--cyan);height:4px}.select{width:100%;color:#e8f0fc;background:#101a2b;border:1px solid rgba(151,177,221,.19);border-radius:8px;padding:10px 11px;font:inherit;font-size:12px}.segmented{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;background:#0b1220;border:1px solid var(--line);padding:4px;border-radius:10px}.segmented button{border:0;border-radius:7px;background:transparent;color:#8593aa;padding:8px 3px;font:inherit;font-size:10px;cursor:pointer}.segmented button.active{color:#eff9ff;background:linear-gradient(120deg,rgba(73,230,255,.22),rgba(173,124,255,.2));box-shadow:inset 0 0 0 1px rgba(141,199,255,.22)}.run{border:0;border-radius:10px;padding:11px 12px;color:#07121b;font:700 12px inherit;cursor:pointer;background:linear-gradient(100deg,#52e7fd,#9ab8ff 58%,#bd8aff);box-shadow:0 7px 22px rgba(73,230,255,.16);transition:transform .15s,filter .15s}.run:hover{transform:translateY(-1px);filter:brightness(1.08)}.run:disabled{opacity:.55;cursor:wait}.model-note{border-top:1px solid var(--line);padding-top:12px;color:#8391a8;font-size:10px;line-height:1.6}.model-note b{color:#b4c2da;font-weight:600}.status{min-height:14px;color:#92a3bd;font-size:10px}.metrics{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-top:15px}.metric-card{padding:15px 16px 13px}.metric-top{display:flex;justify-content:space-between;align-items:center;color:#91a0b8;font-size:10px;letter-spacing:.09em;text-transform:uppercase}.metric-value{font-size:25px;font-weight:650;letter-spacing:-.04em;margin-top:8px;font-variant-numeric:tabular-nums}.metric-sub{font-size:10px;color:#7888a2;margin-top:2px}.delta{font-size:10px;padding:3px 7px;border-radius:20px;background:rgba(74,230,255,.1);color:#83edff}.bottomline{display:flex;justify-content:space-between;color:#64748b;font-size:10px;margin:12px 2px 0}.error{color:#ff8192!important}
    @media(max-width:1050px){.layout{grid-template-columns:minmax(0,1fr) 285px}.scene-card{min-height:510px}.metrics{grid-template-columns:repeat(3,1fr)}}@media(max-width:760px){.shell{padding:18px 14px}.heading{display:block}.assumption{display:inline-block;margin-top:13px}.layout{grid-template-columns:1fr}.scene-card{min-height:440px;order:0}.side-card{order:1}.metrics{grid-template-columns:repeat(2,1fr)}.bottomline{display:block;line-height:1.7}.hint{display:none}}
  </style>
</head>
<body>
  <main class="shell">
    <header class="topbar"><div class="brand"><div class="brandmark">⌁</div><div><h1>Photon Route X</h1><small>Collective Routing Lab · Chapter 07</small></div></div><div class="live"><i class="dot"></i> live simulation</div></header>
    <section class="heading"><div><h2>Route the light.<br><em>Untangle the collective.</em></h2><p>Explore how shared paths reshape routing cost across a photonic fabric.</p></div><div class="assumption">ILLUSTRATIVE MODEL · NOT EDA SIGN-OFF</div></section>
    <section class="layout">
      <div class="scene-card"><div id="scene" class="canvas" aria-label="Interactive three dimensional routing simulation"></div><div class="scene-top"><div class="scene-label">3D fabric view<strong id="sceneTitle">Crossing-aware routes</strong></div><button id="cameraBtn" class="view-chip">Reset camera</button></div><div class="scene-bottom"><div class="legend"><span><i class="swatch" style="background:#49e6ff"></i>source</span><span><i class="swatch" style="background:#ffae61"></i>destination</span><span><i class="swatch" style="background:#ff526e"></i>shared node</span><span><i class="swatch" style="background:#ad7cff"></i>active route</span></div><div class="hint">DRAG TO ORBIT · SCROLL TO ZOOM</div></div></div>
      <aside class="side-card"><div class="side-head"><h3>Experiment controls</h3><button class="reset" id="defaults">Reset</button></div>
        <label class="control"><span class="control-head"><span>Fabric dimension</span><output id="gridOut">8 × 8</output></span><input class="range" id="grid" type="range" min="4" max="12" value="8"></label>
        <label class="control"><span class="control-head"><span>Collective flows</span><output id="flowsOut">14 flows</output></span><input class="range" id="flows" type="range" min="4" max="28" step="1" value="14"></label>
        <label class="control"><span class="control-head"><span>Congestion penalty</span><output id="penaltyOut">2.0×</output></span><input class="range" id="penalty" type="range" min="0" max="10" step="0.1" value="2"></label>
        <label class="control"><span class="control-head"><span>Traffic pattern</span></span><select id="pattern" class="select"><option value="random">Collective shuffle</option><option value="ring">Perimeter ring</option></select></label>
        <div class="control"><span class="control-head"><span>Route layer</span></span><div class="segmented"><button data-view="aware" class="active">Aware</button><button data-view="baseline">XY baseline</button><button data-view="both">Compare</button></div></div>
        <button class="run" id="run">Recompute routing ↗</button><div id="status" class="status">Ready · Python simulation connected</div>
        <div class="model-note"><b>Model assumptions.</b> Loss is simplified to <span id="lossNote">0.02</span> units per hop + <span id="crossNote">0.15</span> per shared-node event. These are demo constants, not measured silicon-photonics or textbook values.</div>
      </aside>
    </section>
    <section id="metrics" class="metrics"></section>
    <footer class="bottomline"><span>Deterministic traffic · sequential routing · shared-resource penalties</span><span>Drag the scene to inspect the fabric</span></footer>
  </main>
  <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
  <script type="module" src="./app.js"></script>
</body>
</html>
``

## `app.js`

``javascript
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const sceneHost = $('scene');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a1020, 0.018);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 180);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(sceneHost.clientWidth, sceneHost.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
sceneHost.appendChild(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 9;
controls.maxDistance = 38;
controls.maxPolarAngle = Math.PI * 0.48;
scene.add(new THREE.HemisphereLight(0x9dcfff, 0x161329, 1.55));
const keyLight = new THREE.PointLight(0x51dfff, 95, 35); keyLight.position.set(-5, 8, 4); scene.add(keyLight);
const fillLight = new THREE.PointLight(0x9a6dff, 75, 35); fillLight.position.set(6, 3, -5); scene.add(fillLight);

let fabric = new THREE.Group();
scene.add(fabric);
let pulseMeshes = [];
let activeView = 'aware';
let lastData = null;
let loading = false;
const routePalette = [0x49e6ff, 0x9a7cff, 0x4ce1b6, 0x75a8ff, 0xff79bb, 0x8ae5ff, 0xd093ff, 0x64d5ce, 0xffc36c, 0x8dbbff, 0xe37bff, 0x69f0cf, 0x70c3ff, 0xf28de4];

function point([x, y], grid) {
  const spacing = 1.22;
  return new THREE.Vector3((x - (grid - 1) / 2) * spacing, 0.12, (y - (grid - 1) / 2) * spacing);
}
function clearFabric() {
  fabric.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => m.dispose());
  });
  scene.remove(fabric);
  fabric = new THREE.Group();
  scene.add(fabric);
  pulseMeshes = [];
}
function addNode(position, color, radius, opacity = 1) {
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65, roughness: 0.28, metalness: 0.15, transparent: opacity < 1, opacity });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), material);
  mesh.position.copy(position); mesh.position.y += 0.08; fabric.add(mesh);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(radius * 2.4, 16, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false }));
  glow.position.copy(mesh.position); fabric.add(glow);
}
function addGrid(grid, crossings) {
  const span = (grid - 1) * 1.22;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(span + 1.1, span + 1.1), new THREE.MeshStandardMaterial({ color: 0x111b30, roughness: 0.9, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.12; fabric.add(floor);
  const gridHelper = new THREE.GridHelper(span + 1.1, grid - 1, 0x315178, 0x1d2c47);
  gridHelper.position.y = -0.105;
  gridHelper.material.transparent = true; gridHelper.material.opacity = 0.5; fabric.add(gridHelper);
  for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) {
    const p = point([x, y], grid); const shared = crossings.has(`${x},${y}`);
    addNode(p, shared ? 0xff526e : 0x526888, shared ? 0.105 : 0.045, shared ? 1 : 0.75);
    if (shared) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 28), new THREE.MeshBasicMaterial({ color: 0xff526e, transparent: true, opacity: 0.9 }));
      ring.rotation.x = Math.PI / 2; ring.position.copy(p); ring.position.y = 0.17; fabric.add(ring);
      const crossMat = new THREE.MeshBasicMaterial({ color: 0xff526e });
      for (const angle of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.035), crossMat);
        bar.position.copy(p); bar.position.y = 0.21; bar.rotation.y = angle; fabric.add(bar);
      }
    }
  }
}
function addRoutes(paths, grid, mode, animated = true) {
  paths.forEach((path, index) => {
    if (path.length < 2) return;
    const color = mode === 'baseline' ? 0x5d83bc : routePalette[index % routePalette.length];
    const alpha = mode === 'baseline' ? 0.3 : 0.72;
    const points = path.map((p) => { const v = point(p, grid); v.y += mode === 'baseline' ? 0.16 : 0.23 + (index % 5) * 0.012; return v; });
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.02);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, path.length * 8), mode === 'baseline' ? 0.012 : 0.019, 5, false), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: alpha }));
    fabric.add(tube);
    if (animated && mode === 'aware') {
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      fabric.add(pulse); pulseMeshes.push({ mesh: pulse, curve, offset: index / Math.max(paths.length, 1), speed: 0.055 + (index % 4) * 0.009 });
    }
    addNode(points[0], 0x49e6ff, 0.085, 1);
    addNode(points[points.length - 1], 0xffae61, 0.085, 1);
  });
}
function renderFabric(data) {
  lastData = data;
  clearFabric();
  const grid = data.grid;
  const display = activeView === 'both' ? data.aware : data[activeView];
  const crossings = new Set(display.metrics.crossing_nodes.map(([x, y]) => `${x},${y}`));
  addGrid(grid, crossings);
  if (activeView === 'both') {
    addRoutes(data.baseline.paths, grid, 'baseline', false);
    addRoutes(data.aware.paths, grid, 'aware', true);
  } else addRoutes(display.paths, grid, activeView, activeView === 'aware');
  $('sceneTitle').textContent = activeView === 'both' ? 'XY baseline + crossing-aware' : activeView === 'baseline' ? 'XY baseline routes' : 'Crossing-aware routes';
  const span = (grid - 1) * 1.22;
  controls.target.set(0, 0, 0);
  camera.position.set(span * 0.9 + 5, span * 0.9 + 4, span * 1.1 + 6);
  controls.update();
  renderMetrics(data);
}
function renderMetrics(data) {
  const base = data.baseline.metrics; const aware = data.aware.metrics;
  const shown = activeView === 'baseline' ? base : aware;
  const items = [
    ['Total hops', shown.total_hops, 'Manhattan + detour steps', 'total_hops'],
    ['Shared nodes', shown.unique_crossing_nodes, 'Nodes used by multiple flows', 'unique_crossing_nodes'],
    ['Crossing events', shown.crossing_events, 'Additional node traversals', 'crossing_events'],
    ['Shared edges', shown.edge_crossings, 'Additional edge traversals', 'edge_crossings'],
    ['Modeled loss', shown.modeled_loss.toFixed(2), 'Simplified model units', 'modeled_loss'],
  ];
  $('metrics').innerHTML = items.map(([label, value, note, key]) => {
    const delta = Number(aware[key]) - Number(base[key]);
    const sign = delta > 0 ? '+' : '';
    return `<article class="metric-card"><div class="metric-top">${label}<span class="delta">${activeView === 'baseline' ? 'XY' : `${sign}${key === 'modeled_loss' ? delta.toFixed(2) : delta} vs XY`}</span></div><div class="metric-value">${value}</div><div class="metric-sub">${note}</div></article>`;
  }).join('');
}
function updateReadouts() {
  $('gridOut').textContent = `${$('grid').value} × ${$('grid').value}`;
  $('flowsOut').textContent = `${$('flows').value} flows`;
  $('penaltyOut').textContent = `${Number($('penalty').value).toFixed(1)}×`;
}
function makeLocalFlows(grid, count, pattern) {
  if (pattern === 'ring') {
    const edge = [];
    for (let x = 0; x < grid; x++) edge.push([x, 0]);
    for (let y = 1; y < grid; y++) edge.push([grid - 1, y]);
    for (let x = grid - 2; x >= 0; x--) edge.push([x, grid - 1]);
    for (let y = grid - 2; y > 0; y--) edge.push([0, y]);
    return Array.from({ length: count }, (_, i) => [edge[i % edge.length], edge[(i + 1) % edge.length]]);
  }
  // A small fixed-seed browser generator keeps the static Pages demo repeatable.
  let seed = 7;
  const random = () => {
    let value = seed += 0x6D2B79F5;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const cells = Array.from({ length: grid * grid }, (_, i) => [i % grid, Math.floor(i / grid)]);
  return Array.from({ length: count }, () => {
    const source = Math.floor(random() * cells.length);
    let destination = Math.floor(random() * cells.length);
    if (destination === source) destination = (destination + 1) % cells.length;
    return [cells[source], cells[destination]];
  });
}
function localEdgeKey(a, b) {
  const first = a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? a : b;
  const second = first === a ? b : a;
  return `${first[0]},${first[1]}|${second[0]},${second[1]}`;
}
function localXYRoute(source, destination) {
  const [xEnd, yEnd] = destination;
  let [x, y] = source;
  const path = [[x, y]];
  while (x !== xEnd) { x += xEnd > x ? 1 : -1; path.push([x, y]); }
  while (y !== yEnd) { y += yEnd > y ? 1 : -1; path.push([x, y]); }
  return path;
}
function localAwareRoute(source, destination, nodeUsage, edgeUsage, penalty, grid) {
  const key = (point) => `${point[0]},${point[1]}`;
  const start = key(source); const goal = key(destination);
  const points = new Map([[start, source]]);
  const best = new Map([[start, 0]]); const parent = new Map();
  const queue = [{ point: source, cost: 0, order: 0 }]; let order = 1;
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost || a.order - b.order);
    const current = queue.shift(); const currentKey = key(current.point);
    if (currentKey === goal) break;
    if (current.cost !== best.get(currentKey)) continue;
    const [x, y] = current.point;
    for (const next of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) {
      if (next[0] < 0 || next[1] < 0 || next[0] >= grid || next[1] >= grid) continue;
      const nextKey = key(next);
      const cost = current.cost + 1 + penalty * ((nodeUsage[nextKey] || 0) + (edgeUsage[localEdgeKey(current.point, next)] || 0));
      if (cost < (best.get(nextKey) ?? Infinity)) {
        best.set(nextKey, cost); parent.set(nextKey, currentKey); points.set(nextKey, next);
        queue.push({ point: next, cost, order: order++ });
      }
    }
  }
  const path = [destination]; let cursor = goal;
  while (cursor !== start) { cursor = parent.get(cursor); path.push(points.get(cursor)); }
  return path.reverse();
}
function localRouteAll(flows, mode, penalty, grid) {
  const paths = []; const nodeUsage = {}; const edgeUsage = {};
  for (const [source, destination] of flows) {
    const path = mode === 'xy' ? localXYRoute(source, destination) : localAwareRoute(source, destination, nodeUsage, edgeUsage, penalty, grid);
    paths.push(path);
    for (const node of path) { const key = `${node[0]},${node[1]}`; nodeUsage[key] = (nodeUsage[key] || 0) + 1; }
    for (let i = 0; i < path.length - 1; i++) { const key = localEdgeKey(path[i], path[i + 1]); edgeUsage[key] = (edgeUsage[key] || 0) + 1; }
  }
  return { paths, nodeUsage, edgeUsage };
}
function localMetrics(result, lossPerHop, lossPerCrossing) {
  const totalHops = result.paths.reduce((sum, path) => sum + path.length - 1, 0);
  const sharedNodes = Object.entries(result.nodeUsage).filter(([, count]) => count > 1);
  const crossingEvents = sharedNodes.reduce((sum, [, count]) => sum + count - 1, 0);
  const edgeCrossings = Object.values(result.edgeUsage).reduce((sum, count) => sum + (count > 1 ? count - 1 : 0), 0);
  return {
    total_hops: totalHops,
    unique_crossing_nodes: sharedNodes.length,
    crossing_events: crossingEvents,
    edge_crossings: edgeCrossings,
    modeled_loss: totalHops * lossPerHop + crossingEvents * lossPerCrossing,
    loss_breakdown: { hop_loss: totalHops * lossPerHop, crossing_loss: crossingEvents * lossPerCrossing },
    crossing_nodes: sharedNodes.map(([key]) => key.split(',').map(Number)),
  };
}
function localSimulation(grid, count, penalty, pattern) {
  const flows = makeLocalFlows(grid, count, pattern);
  const baseline = localRouteAll(flows, 'xy', penalty, grid);
  const aware = localRouteAll(flows, 'aware', penalty, grid);
  const lossPerHop = 0.02; const lossPerCrossing = 0.15;
  return {
    grid, flows: count, penalty, pattern,
    loss_assumptions: { per_hop: lossPerHop, per_crossing: lossPerCrossing },
    baseline: { paths: baseline.paths, metrics: localMetrics(baseline, lossPerHop, lossPerCrossing) },
    aware: { paths: aware.paths, metrics: localMetrics(aware, lossPerHop, lossPerCrossing) },
  };
}
async function recompute() {
  if (loading) return;
  loading = true; $('run').disabled = true; $('status').textContent = 'Routing flows through the Python model…'; $('status').classList.remove('error');
  updateReadouts();
  const query = new URLSearchParams({ grid: $('grid').value, flows: $('flows').value, penalty: $('penalty').value, pattern: $('pattern').value });
  try {
    const response = await fetch(`/api/simulate?${query}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Simulation request failed');
    $('lossNote').textContent = data.loss_assumptions.per_hop;
    $('crossNote').textContent = data.loss_assumptions.per_crossing;
    renderFabric(data);
    $('status').textContent = `Updated · ${data.flows} flows · penalty ${Number(data.penalty).toFixed(1)}×`;
  } catch (error) {
    const data = localSimulation(Number($('grid').value), Number($('flows').value), Number($('penalty').value), $('pattern').value);
    $('lossNote').textContent = data.loss_assumptions.per_hop;
    $('crossNote').textContent = data.loss_assumptions.per_crossing;
    renderFabric(data);
    $('status').textContent = `Updated in browser mode · Python API unavailable`;
  } finally { loading = false; $('run').disabled = false; }
}
document.querySelectorAll('.segmented button').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('.segmented button').forEach((b) => b.classList.remove('active'));
  button.classList.add('active'); activeView = button.dataset.view;
  if (lastData) renderFabric(lastData);
}));
for (const id of ['grid', 'flows', 'penalty']) $(id).addEventListener('input', updateReadouts);
$('run').addEventListener('click', recompute);
$('defaults').addEventListener('click', () => { $('grid').value = 8; $('flows').value = 14; $('penalty').value = 2; $('pattern').value = 'random'; updateReadouts(); recompute(); });
$('cameraBtn').addEventListener('click', () => { if (lastData) renderFabric(lastData); });
function resize() {
  const width = sceneHost.clientWidth; const height = sceneHost.clientHeight;
  camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height);
}
new ResizeObserver(resize).observe(sceneHost);
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const time = clock.getElapsedTime();
  for (const pulse of pulseMeshes) pulse.mesh.position.copy(pulse.curve.getPoint((time * pulse.speed + pulse.offset) % 1));
  controls.update(); renderer.render(scene, camera);
}
updateReadouts(); animate(); recompute();
``

## `docs/index.html`

``html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#090d18">
  <title>Photon Route X | Collective Routing Lab</title>
  <style>
    :root{color-scheme:dark;--bg:#090d18;--panel:rgba(15,22,38,.86);--line:rgba(151,177,221,.15);--muted:#8290aa;--text:#edf4ff;--cyan:#49e6ff;--violet:#ad7cff;--orange:#ffae61;--red:#ff526e}
    *{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 64% 42%,#162548 0%,#0b1222 39%,#080c16 76%);font:14px/1.45 Inter,ui-sans-serif,system-ui,"Segoe UI",sans-serif;color:var(--text);overflow-x:hidden}
    body:before{content:"";position:fixed;inset:0;pointer-events:none;opacity:.22;background-image:linear-gradient(rgba(128,164,229,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(128,164,229,.045) 1px,transparent 1px);background-size:48px 48px;mask-image:linear-gradient(transparent,#000 14%,#000 86%,transparent)}
    .shell{position:relative;max-width:1600px;margin:auto;padding:26px 34px 22px}.topbar{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.brand{display:flex;align-items:center;gap:14px}.brandmark{width:42px;height:42px;display:grid;place-items:center;border:1px solid rgba(73,230,255,.38);border-radius:13px;color:var(--cyan);background:linear-gradient(135deg,rgba(73,230,255,.18),rgba(173,124,255,.12));box-shadow:0 0 30px rgba(73,230,255,.12);font-size:22px}.brand h1{font-size:15px;letter-spacing:.17em;text-transform:uppercase;margin:0;font-weight:750}.brand small{display:block;color:var(--muted);font-size:11px;letter-spacing:.08em;margin-top:2px}.live{display:flex;align-items:center;gap:8px;color:#a6b7d5;font-size:11px;letter-spacing:.14em;text-transform:uppercase}.dot{width:7px;height:7px;background:#60edbb;border-radius:50%;box-shadow:0 0 12px #60edbb}
    .heading{display:flex;align-items:end;justify-content:space-between;margin:0 0 18px}.heading h2{font-size:clamp(26px,3vw,40px);letter-spacing:-.045em;line-height:1.08;margin:0;font-weight:650}.heading h2 em{font-style:normal;color:var(--cyan)}.heading p{margin:9px 0 0;color:#a4b1c8;font-size:13px}.assumption{font-size:10px;color:#9ca9bf;border:1px solid var(--line);background:rgba(13,19,32,.65);padding:8px 12px;border-radius:9px;letter-spacing:.035em}.layout{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:stretch}.scene-card,.side-card,.metric-card{border:1px solid var(--line);background:linear-gradient(145deg,rgba(18,27,47,.84),rgba(10,15,27,.88));box-shadow:0 18px 48px rgba(0,0,0,.22);backdrop-filter:blur(14px);border-radius:16px}.scene-card{min-height:560px;position:relative;overflow:hidden}.scene-card:after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:16px;background:linear-gradient(125deg,rgba(73,230,255,.035),transparent 26%,transparent 72%,rgba(173,124,255,.04))}.canvas{position:absolute;inset:0}.scene-top{position:absolute;z-index:2;top:18px;left:20px;right:20px;display:flex;justify-content:space-between;align-items:start;pointer-events:none}.scene-label{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#a8b8d2}.scene-label strong{display:block;color:#ecf4ff;font-size:13px;letter-spacing:.06em;margin-top:4px}.view-chip{pointer-events:auto;border:1px solid rgba(166,187,224,.2);background:rgba(9,14,25,.7);color:#cad7ec;border-radius:8px;padding:8px 10px;font:inherit;font-size:11px;cursor:pointer}.scene-bottom{position:absolute;z-index:2;left:20px;right:20px;bottom:16px;display:flex;align-items:center;justify-content:space-between;pointer-events:none}.legend{display:flex;gap:15px;flex-wrap:wrap;color:#9eaac0;font-size:10px}.legend span{display:flex;gap:6px;align-items:center}.swatch{width:8px;height:8px;border-radius:50%;display:inline-block}.hint{font-size:10px;color:#71809b}
    .side-card{padding:18px 18px 16px;display:flex;flex-direction:column;gap:15px}.side-head{display:flex;align-items:center;justify-content:space-between}.side-head h3{font-size:12px;letter-spacing:.13em;text-transform:uppercase;margin:0}.reset{border:0;background:transparent;color:#8b9ab3;cursor:pointer;font-size:11px}.control{display:grid;gap:8px}.control-head{display:flex;justify-content:space-between;align-items:center;color:#aab7cb;font-size:11px}.control-head output{color:#f2f7ff;font-variant-numeric:tabular-nums}.range{width:100%;accent-color:var(--cyan);height:4px}.select{width:100%;color:#e8f0fc;background:#101a2b;border:1px solid rgba(151,177,221,.19);border-radius:8px;padding:10px 11px;font:inherit;font-size:12px}.segmented{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;background:#0b1220;border:1px solid var(--line);padding:4px;border-radius:10px}.segmented button{border:0;border-radius:7px;background:transparent;color:#8593aa;padding:8px 3px;font:inherit;font-size:10px;cursor:pointer}.segmented button.active{color:#eff9ff;background:linear-gradient(120deg,rgba(73,230,255,.22),rgba(173,124,255,.2));box-shadow:inset 0 0 0 1px rgba(141,199,255,.22)}.run{border:0;border-radius:10px;padding:11px 12px;color:#07121b;font:700 12px inherit;cursor:pointer;background:linear-gradient(100deg,#52e7fd,#9ab8ff 58%,#bd8aff);box-shadow:0 7px 22px rgba(73,230,255,.16);transition:transform .15s,filter .15s}.run:hover{transform:translateY(-1px);filter:brightness(1.08)}.run:disabled{opacity:.55;cursor:wait}.model-note{border-top:1px solid var(--line);padding-top:12px;color:#8391a8;font-size:10px;line-height:1.6}.model-note b{color:#b4c2da;font-weight:600}.status{min-height:14px;color:#92a3bd;font-size:10px}.metrics{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-top:15px}.metric-card{padding:15px 16px 13px}.metric-top{display:flex;justify-content:space-between;align-items:center;color:#91a0b8;font-size:10px;letter-spacing:.09em;text-transform:uppercase}.metric-value{font-size:25px;font-weight:650;letter-spacing:-.04em;margin-top:8px;font-variant-numeric:tabular-nums}.metric-sub{font-size:10px;color:#7888a2;margin-top:2px}.delta{font-size:10px;padding:3px 7px;border-radius:20px;background:rgba(74,230,255,.1);color:#83edff}.bottomline{display:flex;justify-content:space-between;color:#64748b;font-size:10px;margin:12px 2px 0}.error{color:#ff8192!important}
    @media(max-width:1050px){.layout{grid-template-columns:minmax(0,1fr) 285px}.scene-card{min-height:510px}.metrics{grid-template-columns:repeat(3,1fr)}}@media(max-width:760px){.shell{padding:18px 14px}.heading{display:block}.assumption{display:inline-block;margin-top:13px}.layout{grid-template-columns:1fr}.scene-card{min-height:440px;order:0}.side-card{order:1}.metrics{grid-template-columns:repeat(2,1fr)}.bottomline{display:block;line-height:1.7}.hint{display:none}}
  </style>
</head>
<body>
  <main class="shell">
    <header class="topbar"><div class="brand"><div class="brandmark">⌁</div><div><h1>Photon Route X</h1><small>Collective Routing Lab · Chapter 07</small></div></div><div class="live"><i class="dot"></i> live simulation</div></header>
    <section class="heading"><div><h2>Route the light.<br><em>Untangle the collective.</em></h2><p>Explore how shared paths reshape routing cost across a photonic fabric.</p></div><div class="assumption">ILLUSTRATIVE MODEL · NOT EDA SIGN-OFF</div></section>
    <section class="layout">
      <div class="scene-card"><div id="scene" class="canvas" aria-label="Interactive three dimensional routing simulation"></div><div class="scene-top"><div class="scene-label">3D fabric view<strong id="sceneTitle">Crossing-aware routes</strong></div><button id="cameraBtn" class="view-chip">Reset camera</button></div><div class="scene-bottom"><div class="legend"><span><i class="swatch" style="background:#49e6ff"></i>source</span><span><i class="swatch" style="background:#ffae61"></i>destination</span><span><i class="swatch" style="background:#ff526e"></i>shared node</span><span><i class="swatch" style="background:#ad7cff"></i>active route</span></div><div class="hint">DRAG TO ORBIT · SCROLL TO ZOOM</div></div></div>
      <aside class="side-card"><div class="side-head"><h3>Experiment controls</h3><button class="reset" id="defaults">Reset</button></div>
        <label class="control"><span class="control-head"><span>Fabric dimension</span><output id="gridOut">8 × 8</output></span><input class="range" id="grid" type="range" min="4" max="12" value="8"></label>
        <label class="control"><span class="control-head"><span>Collective flows</span><output id="flowsOut">14 flows</output></span><input class="range" id="flows" type="range" min="4" max="28" step="1" value="14"></label>
        <label class="control"><span class="control-head"><span>Congestion penalty</span><output id="penaltyOut">2.0×</output></span><input class="range" id="penalty" type="range" min="0" max="10" step="0.1" value="2"></label>
        <label class="control"><span class="control-head"><span>Traffic pattern</span></span><select id="pattern" class="select"><option value="random">Collective shuffle</option><option value="ring">Perimeter ring</option></select></label>
        <div class="control"><span class="control-head"><span>Route layer</span></span><div class="segmented"><button data-view="aware" class="active">Aware</button><button data-view="baseline">XY baseline</button><button data-view="both">Compare</button></div></div>
        <button class="run" id="run">Recompute routing ↗</button><div id="status" class="status">Ready · Python simulation connected</div>
        <div class="model-note"><b>Model assumptions.</b> Loss is simplified to <span id="lossNote">0.02</span> units per hop + <span id="crossNote">0.15</span> per shared-node event. These are demo constants, not measured silicon-photonics or textbook values.</div>
      </aside>
    </section>
    <section id="metrics" class="metrics"></section>
    <footer class="bottomline"><span>Deterministic traffic · sequential routing · shared-resource penalties</span><span>Drag the scene to inspect the fabric</span></footer>
  </main>
  <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
  <script type="module" src="./app.js"></script>
</body>
</html>
``

## `docs/app.js`

``javascript
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const sceneHost = $('scene');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a1020, 0.018);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 180);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(sceneHost.clientWidth, sceneHost.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
sceneHost.appendChild(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 9;
controls.maxDistance = 38;
controls.maxPolarAngle = Math.PI * 0.48;
scene.add(new THREE.HemisphereLight(0x9dcfff, 0x161329, 1.55));
const keyLight = new THREE.PointLight(0x51dfff, 95, 35); keyLight.position.set(-5, 8, 4); scene.add(keyLight);
const fillLight = new THREE.PointLight(0x9a6dff, 75, 35); fillLight.position.set(6, 3, -5); scene.add(fillLight);

let fabric = new THREE.Group();
scene.add(fabric);
let pulseMeshes = [];
let activeView = 'aware';
let lastData = null;
let loading = false;
const routePalette = [0x49e6ff, 0x9a7cff, 0x4ce1b6, 0x75a8ff, 0xff79bb, 0x8ae5ff, 0xd093ff, 0x64d5ce, 0xffc36c, 0x8dbbff, 0xe37bff, 0x69f0cf, 0x70c3ff, 0xf28de4];

function point([x, y], grid) {
  const spacing = 1.22;
  return new THREE.Vector3((x - (grid - 1) / 2) * spacing, 0.12, (y - (grid - 1) / 2) * spacing);
}
function clearFabric() {
  fabric.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => m.dispose());
  });
  scene.remove(fabric);
  fabric = new THREE.Group();
  scene.add(fabric);
  pulseMeshes = [];
}
function addNode(position, color, radius, opacity = 1) {
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65, roughness: 0.28, metalness: 0.15, transparent: opacity < 1, opacity });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), material);
  mesh.position.copy(position); mesh.position.y += 0.08; fabric.add(mesh);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(radius * 2.4, 16, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false }));
  glow.position.copy(mesh.position); fabric.add(glow);
}
function addGrid(grid, crossings) {
  const span = (grid - 1) * 1.22;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(span + 1.1, span + 1.1), new THREE.MeshStandardMaterial({ color: 0x111b30, roughness: 0.9, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.12; fabric.add(floor);
  const gridHelper = new THREE.GridHelper(span + 1.1, grid - 1, 0x315178, 0x1d2c47);
  gridHelper.position.y = -0.105;
  gridHelper.material.transparent = true; gridHelper.material.opacity = 0.5; fabric.add(gridHelper);
  for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) {
    const p = point([x, y], grid); const shared = crossings.has(`${x},${y}`);
    addNode(p, shared ? 0xff526e : 0x526888, shared ? 0.105 : 0.045, shared ? 1 : 0.75);
    if (shared) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 28), new THREE.MeshBasicMaterial({ color: 0xff526e, transparent: true, opacity: 0.9 }));
      ring.rotation.x = Math.PI / 2; ring.position.copy(p); ring.position.y = 0.17; fabric.add(ring);
      const crossMat = new THREE.MeshBasicMaterial({ color: 0xff526e });
      for (const angle of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.035), crossMat);
        bar.position.copy(p); bar.position.y = 0.21; bar.rotation.y = angle; fabric.add(bar);
      }
    }
  }
}
function addRoutes(paths, grid, mode, animated = true) {
  paths.forEach((path, index) => {
    if (path.length < 2) return;
    const color = mode === 'baseline' ? 0x5d83bc : routePalette[index % routePalette.length];
    const alpha = mode === 'baseline' ? 0.3 : 0.72;
    const points = path.map((p) => { const v = point(p, grid); v.y += mode === 'baseline' ? 0.16 : 0.23 + (index % 5) * 0.012; return v; });
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.02);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, path.length * 8), mode === 'baseline' ? 0.012 : 0.019, 5, false), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: alpha }));
    fabric.add(tube);
    if (animated && mode === 'aware') {
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      fabric.add(pulse); pulseMeshes.push({ mesh: pulse, curve, offset: index / Math.max(paths.length, 1), speed: 0.055 + (index % 4) * 0.009 });
    }
    addNode(points[0], 0x49e6ff, 0.085, 1);
    addNode(points[points.length - 1], 0xffae61, 0.085, 1);
  });
}
function renderFabric(data) {
  lastData = data;
  clearFabric();
  const grid = data.grid;
  const display = activeView === 'both' ? data.aware : data[activeView];
  const crossings = new Set(display.metrics.crossing_nodes.map(([x, y]) => `${x},${y}`));
  addGrid(grid, crossings);
  if (activeView === 'both') {
    addRoutes(data.baseline.paths, grid, 'baseline', false);
    addRoutes(data.aware.paths, grid, 'aware', true);
  } else addRoutes(display.paths, grid, activeView, activeView === 'aware');
  $('sceneTitle').textContent = activeView === 'both' ? 'XY baseline + crossing-aware' : activeView === 'baseline' ? 'XY baseline routes' : 'Crossing-aware routes';
  const span = (grid - 1) * 1.22;
  controls.target.set(0, 0, 0);
  camera.position.set(span * 0.9 + 5, span * 0.9 + 4, span * 1.1 + 6);
  controls.update();
  renderMetrics(data);
}
function renderMetrics(data) {
  const base = data.baseline.metrics; const aware = data.aware.metrics;
  const shown = activeView === 'baseline' ? base : aware;
  const items = [
    ['Total hops', shown.total_hops, 'Manhattan + detour steps', 'total_hops'],
    ['Shared nodes', shown.unique_crossing_nodes, 'Nodes used by multiple flows', 'unique_crossing_nodes'],
    ['Crossing events', shown.crossing_events, 'Additional node traversals', 'crossing_events'],
    ['Shared edges', shown.edge_crossings, 'Additional edge traversals', 'edge_crossings'],
    ['Modeled loss', shown.modeled_loss.toFixed(2), 'Simplified model units', 'modeled_loss'],
  ];
  $('metrics').innerHTML = items.map(([label, value, note, key]) => {
    const delta = Number(aware[key]) - Number(base[key]);
    const sign = delta > 0 ? '+' : '';
    return `<article class="metric-card"><div class="metric-top">${label}<span class="delta">${activeView === 'baseline' ? 'XY' : `${sign}${key === 'modeled_loss' ? delta.toFixed(2) : delta} vs XY`}</span></div><div class="metric-value">${value}</div><div class="metric-sub">${note}</div></article>`;
  }).join('');
}
function updateReadouts() {
  $('gridOut').textContent = `${$('grid').value} × ${$('grid').value}`;
  $('flowsOut').textContent = `${$('flows').value} flows`;
  $('penaltyOut').textContent = `${Number($('penalty').value).toFixed(1)}×`;
}
function makeLocalFlows(grid, count, pattern) {
  if (pattern === 'ring') {
    const edge = [];
    for (let x = 0; x < grid; x++) edge.push([x, 0]);
    for (let y = 1; y < grid; y++) edge.push([grid - 1, y]);
    for (let x = grid - 2; x >= 0; x--) edge.push([x, grid - 1]);
    for (let y = grid - 2; y > 0; y--) edge.push([0, y]);
    return Array.from({ length: count }, (_, i) => [edge[i % edge.length], edge[(i + 1) % edge.length]]);
  }
  // A small fixed-seed browser generator keeps the static Pages demo repeatable.
  let seed = 7;
  const random = () => {
    let value = seed += 0x6D2B79F5;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const cells = Array.from({ length: grid * grid }, (_, i) => [i % grid, Math.floor(i / grid)]);
  return Array.from({ length: count }, () => {
    const source = Math.floor(random() * cells.length);
    let destination = Math.floor(random() * cells.length);
    if (destination === source) destination = (destination + 1) % cells.length;
    return [cells[source], cells[destination]];
  });
}
function localEdgeKey(a, b) {
  const first = a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? a : b;
  const second = first === a ? b : a;
  return `${first[0]},${first[1]}|${second[0]},${second[1]}`;
}
function localXYRoute(source, destination) {
  const [xEnd, yEnd] = destination;
  let [x, y] = source;
  const path = [[x, y]];
  while (x !== xEnd) { x += xEnd > x ? 1 : -1; path.push([x, y]); }
  while (y !== yEnd) { y += yEnd > y ? 1 : -1; path.push([x, y]); }
  return path;
}
function localAwareRoute(source, destination, nodeUsage, edgeUsage, penalty, grid) {
  const key = (point) => `${point[0]},${point[1]}`;
  const start = key(source); const goal = key(destination);
  const points = new Map([[start, source]]);
  const best = new Map([[start, 0]]); const parent = new Map();
  const queue = [{ point: source, cost: 0, order: 0 }]; let order = 1;
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost || a.order - b.order);
    const current = queue.shift(); const currentKey = key(current.point);
    if (currentKey === goal) break;
    if (current.cost !== best.get(currentKey)) continue;
    const [x, y] = current.point;
    for (const next of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) {
      if (next[0] < 0 || next[1] < 0 || next[0] >= grid || next[1] >= grid) continue;
      const nextKey = key(next);
      const cost = current.cost + 1 + penalty * ((nodeUsage[nextKey] || 0) + (edgeUsage[localEdgeKey(current.point, next)] || 0));
      if (cost < (best.get(nextKey) ?? Infinity)) {
        best.set(nextKey, cost); parent.set(nextKey, currentKey); points.set(nextKey, next);
        queue.push({ point: next, cost, order: order++ });
      }
    }
  }
  const path = [destination]; let cursor = goal;
  while (cursor !== start) { cursor = parent.get(cursor); path.push(points.get(cursor)); }
  return path.reverse();
}
function localRouteAll(flows, mode, penalty, grid) {
  const paths = []; const nodeUsage = {}; const edgeUsage = {};
  for (const [source, destination] of flows) {
    const path = mode === 'xy' ? localXYRoute(source, destination) : localAwareRoute(source, destination, nodeUsage, edgeUsage, penalty, grid);
    paths.push(path);
    for (const node of path) { const key = `${node[0]},${node[1]}`; nodeUsage[key] = (nodeUsage[key] || 0) + 1; }
    for (let i = 0; i < path.length - 1; i++) { const key = localEdgeKey(path[i], path[i + 1]); edgeUsage[key] = (edgeUsage[key] || 0) + 1; }
  }
  return { paths, nodeUsage, edgeUsage };
}
function localMetrics(result, lossPerHop, lossPerCrossing) {
  const totalHops = result.paths.reduce((sum, path) => sum + path.length - 1, 0);
  const sharedNodes = Object.entries(result.nodeUsage).filter(([, count]) => count > 1);
  const crossingEvents = sharedNodes.reduce((sum, [, count]) => sum + count - 1, 0);
  const edgeCrossings = Object.values(result.edgeUsage).reduce((sum, count) => sum + (count > 1 ? count - 1 : 0), 0);
  return {
    total_hops: totalHops,
    unique_crossing_nodes: sharedNodes.length,
    crossing_events: crossingEvents,
    edge_crossings: edgeCrossings,
    modeled_loss: totalHops * lossPerHop + crossingEvents * lossPerCrossing,
    loss_breakdown: { hop_loss: totalHops * lossPerHop, crossing_loss: crossingEvents * lossPerCrossing },
    crossing_nodes: sharedNodes.map(([key]) => key.split(',').map(Number)),
  };
}
function localSimulation(grid, count, penalty, pattern) {
  const flows = makeLocalFlows(grid, count, pattern);
  const baseline = localRouteAll(flows, 'xy', penalty, grid);
  const aware = localRouteAll(flows, 'aware', penalty, grid);
  const lossPerHop = 0.02; const lossPerCrossing = 0.15;
  return {
    grid, flows: count, penalty, pattern,
    loss_assumptions: { per_hop: lossPerHop, per_crossing: lossPerCrossing },
    baseline: { paths: baseline.paths, metrics: localMetrics(baseline, lossPerHop, lossPerCrossing) },
    aware: { paths: aware.paths, metrics: localMetrics(aware, lossPerHop, lossPerCrossing) },
  };
}
async function recompute() {
  if (loading) return;
  loading = true; $('run').disabled = true; $('status').textContent = 'Routing flows through the Python model…'; $('status').classList.remove('error');
  updateReadouts();
  const query = new URLSearchParams({ grid: $('grid').value, flows: $('flows').value, penalty: $('penalty').value, pattern: $('pattern').value });
  try {
    const response = await fetch(`/api/simulate?${query}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Simulation request failed');
    $('lossNote').textContent = data.loss_assumptions.per_hop;
    $('crossNote').textContent = data.loss_assumptions.per_crossing;
    renderFabric(data);
    $('status').textContent = `Updated · ${data.flows} flows · penalty ${Number(data.penalty).toFixed(1)}×`;
  } catch (error) {
    const data = localSimulation(Number($('grid').value), Number($('flows').value), Number($('penalty').value), $('pattern').value);
    $('lossNote').textContent = data.loss_assumptions.per_hop;
    $('crossNote').textContent = data.loss_assumptions.per_crossing;
    renderFabric(data);
    $('status').textContent = `Updated in browser mode · Python API unavailable`;
  } finally { loading = false; $('run').disabled = false; }
}
document.querySelectorAll('.segmented button').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('.segmented button').forEach((b) => b.classList.remove('active'));
  button.classList.add('active'); activeView = button.dataset.view;
  if (lastData) renderFabric(lastData);
}));
for (const id of ['grid', 'flows', 'penalty']) $(id).addEventListener('input', updateReadouts);
$('run').addEventListener('click', recompute);
$('defaults').addEventListener('click', () => { $('grid').value = 8; $('flows').value = 14; $('penalty').value = 2; $('pattern').value = 'random'; updateReadouts(); recompute(); });
$('cameraBtn').addEventListener('click', () => { if (lastData) renderFabric(lastData); });
function resize() {
  const width = sceneHost.clientWidth; const height = sceneHost.clientHeight;
  camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height);
}
new ResizeObserver(resize).observe(sceneHost);
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const time = clock.getElapsedTime();
  for (const pulse of pulseMeshes) pulse.mesh.position.copy(pulse.curve.getPoint((time * pulse.speed + pulse.offset) % 1));
  controls.update(); renderer.render(scene, camera);
}
updateReadouts(); animate(); recompute();
``

## `.github/workflows/pages.yml`

``yaml
name: Deploy Photon Route X to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - name: Check out repository
        uses: actions/checkout@v4
      - name: Configure Pages
        uses: actions/configure-pages@v5
      - name: Upload static site
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./docs
      - name: Deploy static site
        id: deployment
        uses: actions/deploy-pages@v4
``
