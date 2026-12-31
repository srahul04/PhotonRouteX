# Code walkthrough for a beginner

This guide explains the purpose of each file and the important blocks in ordinary language. The project separates traffic, routing, measurement, charts, command line use, and the live page so one change has one main home.

## `config.py`: the shared knobs

`GRID_SIZE` is the number of cells across each side of the square. `NUM_FLOWS` is how many source and destination pairs to create. `SEED` makes random traffic repeatable. `PENALTY_WEIGHT` is the starting cost for reusing an occupied node or edge. `LOSS_PER_HOP` and `LOSS_PER_CROSSING` are simplified model assumptions. `OUTPUT_DIR` names the chart folder.

These values make a demo reproducible. They are not physical constants. The web page reads defaults from this file through the Python server too.

## `traffic.py`: make the communication requests

### `random_pairs(grid_size, num_flows, seed)`

* Checks that the grid has at least two positions in each direction.
* Uses the small Mulberry32 generator with the given seed. Python and browser versions share this formula, so the same settings create the same flow pairs in the CLI, local page, and GitHub Pages.
* Builds every coordinate as an `(x, y)` pair, then chooses two different cells for each flow.
* Returns a list shaped like `[((source_x, source_y), (dest_x, dest_y)), ...]`.

### `ring_like(grid_size)`

Builds coordinates around the outside edge in clockwise order. The final list connects each edge point to the next one and wraps the last point to the first. It is a small ring shaped traffic preset, not a protocol implementation.

### `make_flows(...)`

This is the public traffic entry point. It selects either random pairs or the ring preset based on `pattern`. If the name is unknown, it raises an error instead of silently choosing something else.

## `routers.py`: find paths and count use

### `_edge(a, b)`

Sorts the two endpoint coordinates so an edge has one canonical key. The same physical grid connection is counted the same way whether a path travels forward or backward.

### `xy_route(src, dst)`

Starts with the source coordinate, repeatedly moves X toward the destination, then repeatedly moves Y. Each move changes one coordinate by exactly one. This is the baseline and uses the shortest Manhattan hop count.

### `crossing_aware_route(...)`

This uses Dijkstra shortest path search, which repeatedly expands the cheapest known location.

1. It validates the penalty and chooses the grid size.
2. `queue` stores candidate locations. Each item contains path cost, a serial number for deterministic ties, and the coordinate.
3. `best` records the cheapest known cost to each coordinate. `parent` remembers which coordinate led there.
4. The `while queue` loop removes the cheapest candidate. It stops when the destination is reached.
5. The neighbor list checks right, down, left, and up. Coordinates outside the grid are skipped.
6. Each step costs one hop plus `penalty` times the existing node usage and edge usage. With a small penalty, extra hops are expensive. With a large penalty, avoiding already used resources can justify a detour.
7. The `if new_cost < best...` block only saves a path when it is better than the known one. This avoids looping through worse candidates.
8. Finally, `parent` is followed backward from destination to source, and the path is reversed into travel order.

### `route_all(flows, mode, penalty, grid_size)`

Routes flows in their given order. It starts empty counters for node and edge usage. Each flow uses either XY or crossing aware routing. After a path is selected, the function increments counters for each node and each adjacent node pair. It returns `paths`, `node_usage`, and `edge_usage` so metrics and charts use the same result.

Flow order matters because later routes see earlier usage. The fixed seed and stable routing order make the result reproducible.

## `metrics.py`: explain what the router produced

`compute_metrics(paths, node_usage, edge_usage)` calculates:

* `total_hops`: path length minus one for every route, added together.
* `max_flow_hops`: the hop count of the longest individual path.
* `crossing_nodes`: the set of nodes with usage greater than one.
* `crossing_events`: for every shared node, count the visits after the first one.
* `edge_crossings`: the same extra use idea applied to shared edges.
* `max_edge_uses`: the largest number of flows using a single grid edge.
* `hop_loss` and `crossing_loss`: each count multiplied by a simplified constant from `config.py`.
* `modeled_loss`: the sum of those two modeled pieces.

The names `crossing_nodes` and `edge_crossings` are convenient demo labels. They represent resource reuse in this grid abstraction, not geometric crossings in a fabricated chip.

## `charts.py`: save evidence as PNG files

Matplotlib is switched to the non interactive `Agg` backend so chart creation works in a terminal without opening plot windows.

`_panel` draws paths, labels axes, adds grid lines, and places red X marks at shared nodes. `save_comparison_chart` makes the side by side XY and crossing aware image. `save_bars_chart` makes a baseline versus aware metric bar chart. `save_penalty_sweep` plots hop count and crossing events for several penalty values. Each save function creates the output directory if it is missing and closes the figure after writing it.

## `demo.py`: command line entry point

`main()` defines `--grid`, `--flows`, `--penalty`, and `--mode`. `argparse` reads those values from the terminal. The input check rejects tiny grids, zero flows, or negative penalties. The function creates one deterministic flow list, routes it with both algorithms, computes metrics, and prints a table. In `both` mode it writes two charts. In `sweep` mode it routes the same traffic at several weights and writes the sweep chart.

The model assumptions are printed before the summary so a presenter can identify the numbers as modeled values.

## `web_demo.py`: connect the page to Python

`DemoHandler` extends Python's built in static file server. Normal requests serve `index.html`, `app.js`, and other project assets. Requests to `/api/simulate` read grid size, flow count, penalty, and pattern from the query string.

The handler validates sensible demo ranges, calls the exact same `make_flows`, `route_all`, and `compute_metrics` functions as the CLI, then serializes both routing results to JSON. `pack_metrics` converts the Python set of crossing coordinates into a JSON safe list. The server binds to `127.0.0.1`, so it is intended for a local presentation. `--port` lets you move it if the default is occupied.

## `index.html`: page structure and style

The HTML contains the title, 3D scene container, legend, control panel, buttons, and metric area. CSS gives the page its dark high contrast visual style and adapts it for smaller screens. The import map loads the Three.js module and camera controls from jsDelivr. The page needs internet access for those files.

The sliders set grid, flow count, and penalty. The pattern selector chooses random collective pairs or a perimeter ring. The three view buttons choose aware routes, XY routes, or both.

## `app.js`: draw and update the 3D model

### Scene setup

The script creates a Three.js `Scene`, `PerspectiveCamera`, `WebGLRenderer`, orbit controls, and lights. The `fabric` group holds all geometry for the current simulation. `pulseMeshes` remembers moving light markers. `activeView` tracks which route layer is selected. `lastData` holds the most recent Python response.

### Coordinate and geometry helpers

`point` maps a grid coordinate to a 3D coordinate with the grid centered on screen. `clearFabric` disposes old geometry and materials before removing the old scene group, which prevents stale drawings from piling up. `addNode` draws a sphere and a soft glow. `addGrid` draws the floor, grid lines, node markers, and red rings and X shaped markers for shared nodes.

### Route drawing

`addRoutes` turns each coordinate path into a smooth curve and tube. Baseline routes are muted. Crossing aware routes use a color palette and get animated pulse spheres. The first and final path coordinates get source and destination markers.

### Refreshing a simulation

`renderFabric(data)` clears old geometry, picks the selected route data, draws the grid and paths, adjusts the camera, then updates the metric cards. `renderMetrics` shows five measures. Its delta badges compare the selected result with the XY baseline.

`updateReadouts` copies slider values into the visible labels. `recompute` builds a URL query, asks `/api/simulate` for Python results, handles errors, then redraws the scene. If Python is not available, `localSimulation` uses the same routing cost and metric formulas inside the browser. The hosted page uses that fallback. Its seeded flow generator matches Python, so the same settings create the same exact flow pairs. The **Recompute routing** button calls this function. The route layer buttons redraw from the latest result without asking Python again.

### Animation and resize

`resize` updates the camera aspect ratio and renderer size when the container changes. The `animate` loop runs each screen frame, moves each pulse along its route curve, updates orbit controls, and draws the scene.

## Why changing the penalty changes the route

The crossing aware router scores a next step as one hop plus a penalty multiplied by current node and edge usage. At low values, it usually prefers short paths. At higher values, a detour can be cheaper than another use of a busy resource. Some flows cannot avoid reuse, and some penalty values can settle on the same routes. For the default traffic, 0.5 and 4.0 produce different paths, while 4.0 and 10.0 produce the same paths. This is a useful example of a routing plateau and a tradeoff, not proof of a universal best weight.

## `Dockerfile` and `.dockerignore`

The Dockerfile starts with a small Python image, installs `matplotlib`, copies the project, exposes port 8001, and starts `web_demo.py` on `0.0.0.0`. Binding to `0.0.0.0` is needed inside the container so the host browser can reach the published container port. `.dockerignore` keeps the host virtual environment, Git internals, and local recitation notes out of the image.

## `docs/` and `.github/workflows/pages.yml`

The `docs` folder holds the static copies used by GitHub Pages. It includes the HTML and JavaScript page. If the Python API is unavailable, the JavaScript fallback performs the same routing cost and metric calculations in the browser. The GitHub Actions workflow uploads `docs` as the Pages site whenever `main` changes, then deploys it to the project Pages URL.

## New interactive demo details

### `app.js`: route inspection and visual checks

`addRoutes` takes each actual path from the result object and makes one straight 3D segment for every neighboring coordinate pair. It gives every segment a `flow` tag with its mode and flow index. The tag lets the click and hover handlers find the right route and show its details. A selected route gets a brighter color while the others fade.

`addSharedEdgeHeat` counts undirected grid edges from the same path arrays. Edges used more than once get an amber overlay. `addGrid` gets shared-node coordinates from metrics and puts the red X marker on those exact coordinates when the overlay checkbox is on.

`verifyRouteData` checks the input to the rendering code before it draws. It checks that route steps are neighboring cells, sums the route steps and checks the hop metric, recounts shared-node coordinates, and recounts shared edges. If any check disagrees, the simulation reports a visible error and uses its browser fallback. These checks verify that the scene uses consistent route data. They do not validate physical silicon geometry.

`selectRouteAt` uses a Three.js raycaster to see which route segment was clicked. It saves that route's mode and index and redraws it brighter. `updateFlowInspector` reads source, destination, and hop count from the saved route. The pointer hover handler shows the same essentials in a small scene tooltip. The clear button removes the selection.

`renderPenaltySweep` routes the current traffic at penalty values 0, 2, 4, 6, 8, and 10. Local Python API replies include `flow_pairs`, so the chart reroutes exactly the same pairs as the scene. The static browser page and Python server use the same Mulberry32 seeded flow generator, so matching settings produce matching flow pairs. Clicking an SVG chart point copies its penalty into the slider and recomputes.

The three preset buttons update the existing pattern, flow count, and penalty controls before recomputing. Shuffle restores the everyday default. Ring selects perimeter neighbor pairs. Busy shuffle increases the number of collective shuffle flows and sets a stronger congestion penalty.

## `benchmark.py`: repeatable experiment and report

`collect_results` measures the same XY baseline and four crossing-aware penalties for seeded shuffle cases and a ring pattern. It also repeats penalty 2 with the flow order reversed, which measures sensitivity to the sequential order used by `route_all`. `save_csv` writes every measured row. `save_pdf` builds a concise two-page summary with the exact default case, averaged results, and flow-order comparison. The benchmark uses the same `compute_metrics` function as the demo, so the report is generated from the route paths rather than hand-entered chart data.

The benchmark model is called **PRX-Grid v1**. It has 64 abstract communication nodes and 112 undirected neighbor links at the default size. It does not contain a CPU core, a foundry PDK, physical waveguides, or sign-off rules.
