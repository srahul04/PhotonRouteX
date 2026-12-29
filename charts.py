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
