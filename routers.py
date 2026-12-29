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
