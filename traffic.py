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
