"""Serve the Three.js demo and expose the existing Python simulation as JSON."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse
import argparse
import json

from config import (GRID_SIZE, LOSS_PER_CROSSING, LOSS_PER_HOP, MODEL_CLASS,
                    MODEL_CORE, MODEL_NAME, NUM_FLOWS, PENALTY_WEIGHT, SEED)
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
                "model": {"name": MODEL_NAME, "class": MODEL_CLASS,
                          "graph_nodes": grid * grid,
                          "undirected_edges": 2 * grid * (grid - 1),
                          "compute_core": MODEL_CORE, "fabrication_pdk": None},
                "flow_pairs": flows,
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
