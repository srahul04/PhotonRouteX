"""Collective routing metrics using explicitly simplified model assumptions."""

from config import LOSS_PER_CROSSING, LOSS_PER_HOP


def compute_metrics(paths, node_usage, edge_usage):
    """Return hop/crossing counts and modeled loss with a visible breakdown."""
    total_hops = sum(max(0, len(path) - 1) for path in paths)
    max_flow_hops = max((max(0, len(path) - 1) for path in paths), default=0)
    crossing_nodes = {node: count for node, count in node_usage.items() if count > 1}
    crossing_events = sum(count - 1 for count in crossing_nodes.values())
    edge_crossings = sum(count - 1 for count in edge_usage.values() if count > 1)
    hop_loss = total_hops * LOSS_PER_HOP
    crossing_loss = crossing_events * LOSS_PER_CROSSING
    return {
        "total_hops": total_hops,
        "max_flow_hops": max_flow_hops,
        "unique_crossing_nodes": len(crossing_nodes),
        "crossing_events": crossing_events,
        "edge_crossings": edge_crossings,
        "max_edge_uses": max(edge_usage.values(), default=0),
        "modeled_loss": hop_loss + crossing_loss,
        "loss_breakdown": {"hop_loss": hop_loss, "crossing_loss": crossing_loss},
        "crossing_nodes": set(crossing_nodes),
    }
