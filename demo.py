"""CLI entry point for the live crossing-aware routing demonstration."""

import argparse
from pathlib import Path

from charts import save_bars_chart, save_comparison_chart, save_penalty_sweep
from config import (GRID_SIZE, LOSS_PER_CROSSING, LOSS_PER_HOP, NUM_FLOWS,
                    MODEL_CLASS, MODEL_NAME, OUTPUT_DIR, PENALTY_WEIGHT, SEED)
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

    print(f"Model {MODEL_NAME} ({MODEL_CLASS}) | graph {args.grid}x{args.grid} | flows {args.flows} | penalty {args.penalty:g}")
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
