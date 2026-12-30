"""Deterministic collective-style traffic patterns on a square grid."""


_UINT32 = 0xFFFFFFFF


def _mulberry32(seed):
    """Yield the same compact seeded values as the browser demo generator."""
    state = seed & _UINT32
    while True:
        state = (state + 0x6D2B79F5) & _UINT32
        value = state
        value = ((value ^ (value >> 15)) * (value | 1)) & _UINT32
        value ^= (value + (((value ^ (value >> 7)) * (value | 61)) & _UINT32)) & _UINT32
        value &= _UINT32
        yield ((value ^ (value >> 14)) & _UINT32) / 4294967296


def random_pairs(grid_size, num_flows, seed=7):
    """Return reproducible, distinct source/destination pairs."""
    if grid_size < 2:
        raise ValueError("grid_size must be at least 2")
    cells = [(x, y) for y in range(grid_size) for x in range(grid_size)]
    random_value = _mulberry32(seed)
    pairs = []
    for _ in range(num_flows):
        src = cells[int(next(random_value) * len(cells))]
        dst = cells[int(next(random_value) * len(cells))]
        if dst == src:
            dst = cells[(cells.index(dst) + 1) % len(cells)]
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
