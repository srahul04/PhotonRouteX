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
