"""Repeatable routing benchmark and short PDF summary for PRX-Grid v1."""

import argparse
import csv
from collections import Counter
from pathlib import Path
from statistics import mean

import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages

from config import (GRID_SIZE, LOSS_PER_CROSSING, LOSS_PER_HOP, MODEL_CLASS,
                    MODEL_CORE, MODEL_NAME, OUTPUT_DIR, SEED)
from metrics import compute_metrics
from routers import route_all
from traffic import make_flows

SEEDS = (7, 11, 23, 42, 101)
FLOW_COUNTS = (14, 24)
PENALTIES = (0.5, 2.0, 4.0, 10.0)
FIELDS = ("pattern", "seed", "grid", "flows", "algorithm", "penalty", "order",
          "hops", "max_flow_hops", "shared_nodes", "crossing_events", "shared_edges",
          "max_edge_uses", "detour_pct", "modeled_loss")


def _measure(flows, mode, penalty, grid, order):
    ordered = flows if order == "forward" else list(reversed(flows))
    paths, nodes, edges = route_all(ordered, mode, penalty, grid)
    if any(path[0] != source or path[-1] != destination
           for path, (source, destination) in zip(paths, ordered)):
        raise ValueError("benchmark route endpoints do not match their flow")
    result = compute_metrics(paths, nodes, edges)
    _verify_paths(paths, result, grid)
    return {
        "hops": result["total_hops"],
        "max_flow_hops": result["max_flow_hops"],
        "shared_nodes": result["unique_crossing_nodes"],
        "crossing_events": result["crossing_events"],
        "shared_edges": result["edge_crossings"],
        "max_edge_uses": result["max_edge_uses"],
        "modeled_loss": result["modeled_loss"],
    }


def _verify_paths(paths, reported, grid):
    """Independently recount the route geometry and shared-resource metrics."""
    node_use, edge_use = Counter(), Counter()
    hops = 0
    for path in paths:
        for (x, y), (nx, ny) in zip(path, path[1:]):
            if not (0 <= x < grid and 0 <= y < grid and 0 <= nx < grid and 0 <= ny < grid):
                raise ValueError("benchmark route leaves the grid")
            if abs(x - nx) + abs(y - ny) != 1:
                raise ValueError("benchmark route contains a non-neighbor step")
            hops += 1
        node_use.update(path)
        edge_use.update(tuple(sorted((a, b))) for a, b in zip(path, path[1:]))
    shared = {node: count for node, count in node_use.items() if count > 1}
    events = sum(count - 1 for count in shared.values())
    edge_events = sum(count - 1 for count in edge_use.values() if count > 1)
    max_flow_hops = max((len(path) - 1 for path in paths), default=0)
    max_edge_uses = max(edge_use.values(), default=0)
    expected_loss = hops * LOSS_PER_HOP + events * LOSS_PER_CROSSING
    checks = (("hops", reported["total_hops"], hops),
              ("longest flow", reported["max_flow_hops"], max_flow_hops),
              ("shared nodes", reported["unique_crossing_nodes"], len(shared)),
              ("crossing events", reported["crossing_events"], events),
              ("shared edges", reported["edge_crossings"], edge_events),
              ("peak edge use", reported["max_edge_uses"], max_edge_uses),
              ("modeled loss", reported["modeled_loss"], expected_loss))
    for label, actual, expected in checks:
        if actual != expected:
            raise ValueError(f"benchmark {label} mismatch: reported {actual}, recounted {expected}")


def collect_results(grid=GRID_SIZE):
    """Measure XY and aware routing over seeded shuffle and ring workloads."""
    rows = []
    workloads = [("shuffle", seed, count) for seed in SEEDS for count in FLOW_COUNTS]
    workloads += [("ring", SEED, count) for count in FLOW_COUNTS]
    for pattern, seed, count in workloads:
        flows = make_flows(grid, count, seed, "ring" if pattern == "ring" else "random")
        baseline = _measure(flows, "xy", 0.0, grid, "forward")
        baseline["detour_pct"] = 0.0
        rows.append(dict(pattern=pattern, seed=seed, grid=grid, flows=count,
                         algorithm="XY baseline", penalty=0.0, order="forward", **baseline))
        for penalty in PENALTIES:
            aware = _measure(flows, "aware", penalty, grid, "forward")
            aware["detour_pct"] = ((aware["hops"] / baseline["hops"]) - 1) * 100 if baseline["hops"] else 0.0
            rows.append(dict(pattern=pattern, seed=seed, grid=grid, flows=count,
                             algorithm="Crossing-aware", penalty=penalty,
                             order="forward", **aware))
        order_check = _measure(flows, "aware", 2.0, grid, "reverse")
        order_check["detour_pct"] = ((order_check["hops"] / baseline["hops"]) - 1) * 100 if baseline["hops"] else 0.0
        rows.append(dict(pattern=pattern, seed=seed, grid=grid, flows=count,
                         algorithm="Crossing-aware", penalty=2.0,
                         order="reverse", **order_check))
    return rows


def save_csv(rows, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)


def _summary(rows, flows, penalty, pattern="shuffle", order="forward"):
    return [r for r in rows if r["pattern"] == pattern and r["flows"] == flows
            and r["order"] == order
            and (r["algorithm"] == "XY baseline" or r["penalty"] == penalty)]


def save_pdf(rows, path, grid=GRID_SIZE):
    """Create a concise two-page report with method, exact baseline and sweep."""
    path.parent.mkdir(parents=True, exist_ok=True)
    base_rows = [r for r in rows if r["pattern"] == "shuffle" and r["flows"] == 14
                 and r["algorithm"] == "XY baseline"]
    base = {key: mean(r[key] for r in base_rows)
            for key in ("hops", "shared_nodes", "crossing_events", "shared_edges", "modeled_loss")}
    with PdfPages(path) as pdf:
        fig = plt.figure(figsize=(8.27, 11.69), facecolor="white")
        fig.text(0.08, 0.95, "Photon Route X | Benchmark Report", fontsize=19, weight="bold")
        fig.text(0.08, 0.91, f"Model: {MODEL_NAME} | {MODEL_CLASS}", fontsize=11)
        fig.text(0.08, 0.88, f"Fabric: {grid}x{grid} graph | Compute core: none | Fabrication PDK: none", fontsize=10)
        fig.text(0.08, 0.855, "Prepared by Rahul Sangaramahalingam | M153040106 | M.S., CSE | NSYSU, Taiwan", fontsize=9)
        fig.text(0.08, 0.825, "This is an abstract routing benchmark, not a fabrication model or sign-off report.", fontsize=10)
        fig.text(0.08, 0.79, "Method", fontsize=14, weight="bold")
        fig.text(0.08, 0.75,
                 "Seeded shuffle workloads use seeds 7, 11, 23, 42 and 101 with 14 or 24 flows. "
                 "Ring workloads use the same perimeter pattern with 14 or 24 flows. Each workload "
                 "runs XY plus crossing-aware penalties 0.5, 2, 4 and 10. Penalty 2 is also run in reverse flow order.",
                 fontsize=10, wrap=True)
        fig.text(0.08, 0.67, "Exact default reference | grid 8x8, 14 flows, seed 7", fontsize=14, weight="bold")
        reference = [r for r in rows if r["pattern"] == "shuffle" and r["seed"] == SEED and r["flows"] == 14
                     and r["order"] == "forward" and (r["algorithm"] == "XY baseline" or r["penalty"] in (0.5, 10.0))]
        table_rows = [[r["algorithm"], f'{r["penalty"]:g}', str(r["hops"]), str(r["max_flow_hops"]),
                       str(r["shared_nodes"]), str(r["crossing_events"]), str(r["shared_edges"]),
                       str(r["max_edge_uses"]), f'{r["modeled_loss"]:.3f}']
                      for r in reference]
        ax = fig.add_axes([0.06, 0.46, 0.88, 0.17]); ax.axis("off")
        table = ax.table(cellText=table_rows,
                         colLabels=["Router", "P", "Hops", "Max flow", "Shared nodes", "Events", "Shared edges", "Peak edge", "Loss"],
                         loc="center", cellLoc="center")
        table.auto_set_font_size(False); table.set_fontsize(7); table.scale(1, 1.5)
        formula = (f"Loss formula: hops x {LOSS_PER_HOP:g} + crossing events x {LOSS_PER_CROSSING:g}. "
                   "These are stated teaching assumptions. Shared edge count is reported separately and is not added to this loss formula.")
        fig.text(0.08, 0.40, formula, fontsize=9, wrap=True)
        fig.text(0.08, 0.33, "Interpretation", fontsize=14, weight="bold")
        fig.text(0.08, 0.28,
                 "Tradeoff: higher penalty may not improve every metric. Contribution beyond the "
                 "visualization: repeatable benchmark, independently checked formulas, and measured "
                 "sensitivity to sequential flow order.", fontsize=9, wrap=True)
        fig.text(0.08, 0.15, f"Average XY reference across 5 shuffle seeds, 14 flows: {base['hops']:.2f} hops, "
                 f"{base['shared_nodes']:.2f} shared nodes, {base['crossing_events']:.2f} events, "
                 f"{base['shared_edges']:.2f} shared edges, {base['modeled_loss']:.3f} modeled units.", fontsize=9, wrap=True)
        fig.text(0.08, 0.07, f"{MODEL_CORE}", fontsize=8, wrap=True)
        pdf.savefig(fig); plt.close(fig)

        fig, axes = plt.subplots(1, 2, figsize=(11.69, 8.27), facecolor="white")
        for count in FLOW_COUNTS:
            means_loss = []
            means_edges = []
            for penalty in PENALTIES:
                sample = _summary(rows, count, penalty)
                aware_rows = [r for r in sample if r["algorithm"] == "Crossing-aware"]
                means_loss.append(mean(r["modeled_loss"] for r in aware_rows))
                means_edges.append(mean(r["shared_edges"] for r in aware_rows))
            axes[0].plot(PENALTIES, means_loss, marker="o", label=f"{count} flows")
            axes[1].plot(PENALTIES, means_edges, marker="o", label=f"{count} flows")
        for ax, title, ylabel in ((axes[0], "Modeled loss", "Model units"),
                                  (axes[1], "Shared edge use", "Additional uses")):
            ax.set_title(title); ax.set_xlabel("Penalty weight"); ax.set_ylabel(ylabel)
            ax.grid(True, alpha=.25); ax.legend()
        fig.suptitle(f"{MODEL_NAME} | five seeded shuffle cases per flow count", fontsize=15, weight="bold")
        order_lines = []
        for count in FLOW_COUNTS:
            forward = [r["modeled_loss"] for r in rows if r["pattern"] == "shuffle" and r["flows"] == count
                       and r["algorithm"] == "Crossing-aware" and r["penalty"] == 2.0 and r["order"] == "forward"]
            reverse = [r["modeled_loss"] for r in rows if r["pattern"] == "shuffle" and r["flows"] == count
                       and r["algorithm"] == "Crossing-aware" and r["penalty"] == 2.0 and r["order"] == "reverse"]
            order_lines.append(f"{count} flows, penalty 2: forward {mean(forward):.3f}, reversed {mean(reverse):.3f} model units")
        fig.text(.08, .07, "Flow-order check: " + " | ".join(order_lines), fontsize=9)
        fig.text(.08, .035, "The chart summarizes simulated grid metrics. It does not represent measured optical loss.", fontsize=9)
        fig.tight_layout(rect=(0.04, 0.11, .98, .93)); pdf.savefig(fig); plt.close(fig)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--grid", type=int, default=GRID_SIZE, help="square graph dimension")
    args = parser.parse_args()
    if args.grid < 2:
        parser.error("grid must be at least 2")
    rows = collect_results(args.grid)
    output = Path(OUTPUT_DIR)
    csv_path = output / "benchmark_results.csv"
    pdf_path = output / "benchmark_report.pdf"
    save_csv(rows, csv_path)
    save_pdf(rows, pdf_path, args.grid)
    print(f"Model: {MODEL_NAME} ({MODEL_CLASS})")
    print(f"Workload rows: {len(rows)} | grid: {args.grid}x{args.grid}")
    print(f"CSV: {csv_path.resolve()}")
    print(f"PDF: {pdf_path.resolve()}")


if __name__ == "__main__":
    main()
