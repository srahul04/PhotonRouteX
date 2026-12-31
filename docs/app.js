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
let showCrossings = true;
let selectedFlow = null;
let selectedNode = null;
let cameraGrid = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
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
function addNode(position, color, radius, opacity = 1, interaction = null) {
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65, roughness: 0.28, metalness: 0.15, transparent: opacity < 1, opacity });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), material);
  mesh.position.copy(position); mesh.position.y += 0.08;
  if (interaction) mesh.userData.gridNode = interaction;
  fabric.add(mesh);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(radius * 2.4, 16, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false }));
  glow.position.copy(mesh.position); fabric.add(glow);
}
function addGrid(grid, crossings, paths) {
  const span = (grid - 1) * 1.22;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(span + 1.1, span + 1.1), new THREE.MeshStandardMaterial({ color: 0x111b30, roughness: 0.9, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.12; fabric.add(floor);
  const gridHelper = new THREE.GridHelper(span + 1.1, grid - 1, 0x315178, 0x1d2c47);
  gridHelper.position.y = -0.105;
  gridHelper.material.transparent = true; gridHelper.material.opacity = 0.5; fabric.add(gridHelper);
  const nodeFlows = new Map();
  paths.forEach((path, index) => path.forEach(([x, y]) => {
    const key = `${x},${y}`;
    if (!nodeFlows.has(key)) nodeFlows.set(key, new Set());
    nodeFlows.get(key).add(index);
  }));
  for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) {
    const p = point([x, y], grid); const shared = showCrossings && crossings.has(`${x},${y}`);
    const usedBy = [...(nodeFlows.get(`${x},${y}`) || [])];
    addNode(p, shared ? 0xff526e : 0x526888, shared ? 0.105 : 0.06, shared ? 1 : 0.85,
      { coordinate: [x, y], usedBy, uses: usedBy.length });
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
    const selected = selectedFlow && selectedFlow.mode === mode && selectedFlow.index === index;
    const passesSelectedNode = selectedNode && path.some(([x, y]) => x === selectedNode.coordinate[0] && y === selectedNode.coordinate[1]);
    const dimmed = (selectedFlow && !selected) || (selectedNode && !passesSelectedNode);
    const color = selected ? 0xffe08a : mode === 'baseline' ? 0x5d83bc : routePalette[index % routePalette.length];
    const alpha = dimmed ? 0.07 : selected ? 0.98 : mode === 'baseline' ? 0.34 : 0.78;
    const y = mode === 'baseline' ? 0.2 : 0.25 + (index % 3) * 0.004;
    const points = path.map((p) => { const v = point(p, grid); v.y = y; return v; });
    const curve = new THREE.CurvePath();
    for (let i = 0; i < points.length - 1; i++) curve.add(new THREE.LineCurve3(points[i], points[i + 1]));
    for (let i = 0; i < points.length - 1; i++) {
      const direction = new THREE.Vector3().subVectors(points[i + 1], points[i]);
      const radius = selected ? 0.034 : mode === 'baseline' ? 0.013 : 0.022;
      const segment = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 7), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: alpha }));
      segment.position.copy(points[i]).add(points[i + 1]).multiplyScalar(0.5);
      segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      segment.userData.flow = { mode, index };
      fabric.add(segment);
      const pickTarget = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, direction.length(), 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      pickTarget.position.copy(segment.position); pickTarget.quaternion.copy(segment.quaternion); pickTarget.userData.flow = { mode, index }; fabric.add(pickTarget);
    }
    if (animated && mode === 'aware') {
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      fabric.add(pulse); pulseMeshes.push({ mesh: pulse, curve, offset: index / Math.max(paths.length, 1), speed: 0.055 + (index % 4) * 0.009 });
    }
    addNode(points[0], 0x49e6ff, 0.085, 1);
    addNode(points[points.length - 1], 0xffae61, 0.085, 1);
  });
}
function addSharedEdgeHeat(paths, grid) {
  if (!showCrossings) return;
  const usage = new Map();
  paths.forEach((path) => path.slice(1).forEach((node, i) => {
    const key = localEdgeKey(path[i], node); usage.set(key, (usage.get(key) || 0) + 1);
  }));
  for (const [key, count] of usage) {
    if (count < 2) continue;
    const [aText, bText] = key.split('|');
    const a = aText.split(',').map(Number); const b = bText.split(',').map(Number);
    const start = point(a, grid); const end = point(b, grid);
    start.y = end.y = 0.13;
    const delta = new THREE.Vector3().subVectors(end, start);
    const heat = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, delta.length(), 8), new THREE.MeshBasicMaterial({ color: 0xffcf70, transparent: true, opacity: 0.9, toneMapped: false }));
    heat.position.copy(start).add(end).multiplyScalar(0.5);
    heat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    heat.userData.heat = true;
    fabric.add(heat);
  }
}
function renderFabric(data) {
  lastData = data;
  clearFabric();
  const grid = data.grid;
  const display = activeView === 'both' ? data.aware : data[activeView];
  const crossings = new Set(display.metrics.crossing_nodes.map(([x, y]) => `${x},${y}`));
  addGrid(grid, crossings, display.paths);
  if (activeView === 'both') {
    addRoutes(data.baseline.paths, grid, 'baseline', false);
    addRoutes(data.aware.paths, grid, 'aware', true);
  } else addRoutes(display.paths, grid, activeView, activeView === 'aware');
  addSharedEdgeHeat(display.paths, grid);
  $('sceneTitle').textContent = activeView === 'both' ? 'XY baseline + crossing-aware' : activeView === 'baseline' ? 'XY baseline routes' : 'Crossing-aware routes';
  const span = (grid - 1) * 1.22;
  if (cameraGrid !== grid) { controls.target.set(0, 0, 0); camera.position.set(span * 0.9 + 5, span * 0.9 + 4, span * 1.1 + 6); cameraGrid = grid; }
  controls.update();
  updateFlowInspector();
  renderMetrics(data);
}
function renderMetrics(data) {
  const base = data.baseline.metrics; const aware = data.aware.metrics;
  const shown = activeView === 'baseline' ? base : aware;
  const detour = base.total_hops ? ((aware.total_hops / base.total_hops) - 1) * 100 : 0;
  const items = [
    ['Total hops', shown.total_hops, 'All route steps', 'total_hops', 'lower'],
    ['Longest flow', shown.max_flow_hops, 'Hops on the longest route', 'max_flow_hops', 'lower'],
    ['Shared nodes', shown.unique_crossing_nodes, 'Nodes used by multiple flows', 'unique_crossing_nodes', 'lower'],
    ['Crossing events', shown.crossing_events, 'Extra visits to shared nodes', 'crossing_events', 'lower'],
    ['Shared edges', shown.edge_crossings, 'Extra uses of shared links', 'edge_crossings', 'lower'],
    ['Peak edge use', shown.max_edge_uses, 'Flows using the busiest link', 'max_edge_uses', 'lower'],
    ['Detour vs XY', activeView === 'baseline' ? '0.0%' : `${detour.toFixed(1)}%`, 'Change in total hops from XY', 'detour', 'lower'],
    ['Modeled loss', shown.modeled_loss.toFixed(2), 'Simplified model units', 'modeled_loss', 'lower'],
  ];
  $('metrics').innerHTML = items.map(([label, value, note, key, direction]) => {
    const delta = key === 'detour' ? detour : Number(aware[key]) - Number(base[key]);
    const better = direction === 'lower' ? delta < -1e-9 : delta > 1e-9;
    const same = Math.abs(delta) <= 1e-9;
    const badge = activeView === 'baseline' ? 'XY reference' : same ? 'Same as XY' : better ? 'Better vs XY' : 'Worse vs XY';
    const state = activeView === 'baseline' ? 'neutral' : same ? 'neutral' : better ? 'better' : 'worse';
    return `<article class="metric-card"><div class="metric-top"><span>${label}</span><span class="delta ${state}">${badge}</span></div><div class="metric-value">${value}</div><div class="metric-sub">${note}</div></article>`;
  }).join('');
  $('metricKey').textContent = 'Green means lower cost vs XY · red means higher cost · gray means equal. Simulation comparison only.';
}
function updateFlowInspector() {
  if (selectedNode && lastData) {
    const [x, y] = selectedNode.coordinate;
    const flows = selectedNode.usedBy.map((index) => `#${index + 1}`).join(', ') || 'none';
    $('flowInspector').innerHTML = `<b>Grid node (${x}, ${y})</b><br>Used by ${selectedNode.uses} flow${selectedNode.uses === 1 ? '' : 's'} · ${flows}`;
    return;
  }
  if (!selectedFlow || !lastData) { $('flowInspector').textContent = 'Click a grid node or colored path to inspect it.'; return; }
  const paths = lastData[selectedFlow.mode]?.paths;
  const path = paths?.[selectedFlow.index];
  if (!path) { selectedFlow = null; $('flowInspector').textContent = 'Click a grid node or colored path to inspect it.'; return; }
  const source = path[0]; const destination = path[path.length - 1];
  $('flowInspector').innerHTML = `<b>Flow ${selectedFlow.index + 1} · ${selectedFlow.mode === 'baseline' ? 'XY baseline' : 'crossing-aware'}</b><br>Source (${source[0]}, ${source[1]}) → destination (${destination[0]}, ${destination[1]}) · ${path.length - 1} hops`;
}
function selectRouteAt(event) {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const nodeHit = raycaster.intersectObjects(fabric.children.filter((object) => object.userData.gridNode), false)[0];
  if (nodeHit) {
    selectedNode = nodeHit.object.userData.gridNode;
    selectedFlow = null;
    renderFabric(lastData);
    return true;
  }
  const routeMeshes = fabric.children.filter((object) => object.userData.flow);
  const hit = raycaster.intersectObjects(routeMeshes, false)[0];
  if (!hit) return false;
  selectedFlow = hit.object.userData.flow;
  selectedNode = null;
  renderFabric(lastData);
  return true;
}
function renderPenaltySweep(data) {
  const values = [0, 2, 4, 6, 8, 10];
  const results = values.map((penalty) => ({ penalty, loss: localSimulation(data.grid, data.flows, penalty, data.pattern, data.flow_pairs || null).aware.metrics.modeled_loss }));
  const max = Math.max(1, ...results.map((point) => point.loss));
  const min = Math.min(0, ...results.map((point) => point.loss));
  const x = (index) => 24 + index * 128;
  const y = (value) => 112 - ((value - min) / Math.max(1, max - min)) * 82;
  const line = results.map((point, index) => `${x(index)},${y(point.loss)}`).join(' ');
  $('sweepChart').innerHTML = `<svg viewBox="0 0 700 132" preserveAspectRatio="none" aria-label="Modeled loss across congestion penalties"><line x1="20" y1="112" x2="680" y2="112" stroke="#40516c" stroke-width="1"/><polyline points="${line}" fill="none" stroke="#49e6ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${results.map((point, index) => `<g class="sweep-point" data-penalty="${point.penalty}"><circle cx="${x(index)}" cy="${y(point.loss)}" r="5" fill="#49e6ff"/><text x="${x(index)}" y="${y(point.loss) - 11}" fill="#d8eaff" text-anchor="middle" font-size="10">${point.loss.toFixed(2)}</text><text x="${x(index)}" y="129" fill="#8290aa" text-anchor="middle" font-size="10">${point.penalty}×</text></g>`).join('')}</svg>`;
  $('sweepChart').querySelectorAll('.sweep-point').forEach((dot) => dot.addEventListener('click', () => {
    $('penalty').value = dot.dataset.penalty; updateReadouts(); recompute();
  }));
}
function verifyRouteData(data) {
  for (const mode of ['baseline', 'aware']) {
    const paths = data[mode].paths;
    const hops = paths.reduce((sum, path) => sum + path.length - 1, 0);
    if (hops !== data[mode].metrics.total_hops) throw new Error(`${mode} visualization and hop metric disagree`);
    const maxFlowHops = Math.max(0, ...paths.map((path) => path.length - 1));
    if (maxFlowHops !== data[mode].metrics.max_flow_hops) throw new Error(`${mode} longest-flow metric disagrees`);
    const nodeUsage = new Map(); const edgeUsage = new Map();
    for (const path of paths) path.forEach((node, i) => {
      const nodeKey = `${node[0]},${node[1]}`; nodeUsage.set(nodeKey, (nodeUsage.get(nodeKey) || 0) + 1);
      if (i) { const edge = localEdgeKey(path[i - 1], node); edgeUsage.set(edge, (edgeUsage.get(edge) || 0) + 1); }
    });
    const shared = [...nodeUsage].filter(([, count]) => count > 1).map(([key]) => key).sort();
    const declared = data[mode].metrics.crossing_nodes.map(([x, y]) => `${x},${y}`).sort();
    if (shared.join(';') !== declared.join(';')) throw new Error(`${mode} crossing markers and route data disagree`);
    const edgeCrossings = [...edgeUsage.values()].reduce((sum, count) => sum + (count > 1 ? count - 1 : 0), 0);
    if (edgeCrossings !== data[mode].metrics.edge_crossings) throw new Error(`${mode} edge heat and metric disagree`);
    const maxEdgeUses = Math.max(0, ...edgeUsage.values());
    if (maxEdgeUses !== data[mode].metrics.max_edge_uses) throw new Error(`${mode} peak-edge metric disagrees`);
    for (const path of paths) for (let i = 1; i < path.length; i++) {
      const distance = Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1]);
      if (distance !== 1) throw new Error(`${mode} path has a non-grid step`);
    }
  }
  return true;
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
  const maxFlowHops = Math.max(0, ...result.paths.map((path) => path.length - 1));
  const sharedNodes = Object.entries(result.nodeUsage).filter(([, count]) => count > 1);
  const crossingEvents = sharedNodes.reduce((sum, [, count]) => sum + count - 1, 0);
  const edgeCrossings = Object.values(result.edgeUsage).reduce((sum, count) => sum + (count > 1 ? count - 1 : 0), 0);
  return {
    total_hops: totalHops,
    max_flow_hops: maxFlowHops,
    unique_crossing_nodes: sharedNodes.length,
    crossing_events: crossingEvents,
    edge_crossings: edgeCrossings,
    max_edge_uses: Math.max(0, ...Object.values(result.edgeUsage)),
    modeled_loss: totalHops * lossPerHop + crossingEvents * lossPerCrossing,
    loss_breakdown: { hop_loss: totalHops * lossPerHop, crossing_loss: crossingEvents * lossPerCrossing },
    crossing_nodes: sharedNodes.map(([key]) => key.split(',').map(Number)),
  };
}
function localSimulation(grid, count, penalty, pattern, flowsOverride = null) {
  const flows = flowsOverride || makeLocalFlows(grid, count, pattern);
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
    verifyRouteData(data);
    $('lossNote').textContent = data.loss_assumptions.per_hop;
    $('crossNote').textContent = data.loss_assumptions.per_crossing;
    renderFabric(data);
    renderPenaltySweep(data);
    $('status').textContent = `Updated · ${data.flows} flows · penalty ${Number(data.penalty).toFixed(1)}×`;
  } catch (error) {
    const data = localSimulation(Number($('grid').value), Number($('flows').value), Number($('penalty').value), $('pattern').value);
    verifyRouteData(data);
    $('lossNote').textContent = data.loss_assumptions.per_hop;
    $('crossNote').textContent = data.loss_assumptions.per_crossing;
    renderFabric(data);
    renderPenaltySweep(data);
    const verificationFailed = error.message.includes('disagree') || error.message.includes('non-grid step');
    $('status').textContent = verificationFailed ? `Route verification failed · ${error.message}` : 'Updated in browser mode · Python API unavailable';
    if (verificationFailed) $('status').classList.add('error');
  } finally { loading = false; $('run').disabled = false; }
}
document.querySelectorAll('.segmented button').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('.segmented button').forEach((b) => b.classList.remove('active'));
  button.classList.add('active'); activeView = button.dataset.view; selectedFlow = null; selectedNode = null;
  if (lastData) renderFabric(lastData);
}));
document.querySelectorAll('.presets button').forEach((button) => button.addEventListener('click', () => {
  $('pattern').value = button.dataset.pattern;
  if (button.dataset.heavy) { $('flows').value = 24; $('penalty').value = 4; }
  else if (button.dataset.pattern === 'ring') { $('flows').value = 20; $('penalty').value = 3; }
  else { $('flows').value = 14; $('penalty').value = 2; }
  selectedFlow = null; selectedNode = null; updateReadouts(); recompute();
}));
for (const id of ['grid', 'flows', 'penalty']) $(id).addEventListener('input', updateReadouts);
$('run').addEventListener('click', recompute);
$('defaults').addEventListener('click', () => { $('grid').value = 8; $('flows').value = 14; $('penalty').value = 2; $('pattern').value = 'random'; selectedFlow = null; selectedNode = null; updateReadouts(); recompute(); });
$('cameraBtn').addEventListener('click', () => { cameraGrid = null; if (lastData) renderFabric(lastData); });
$('clearFlow').addEventListener('click', () => { selectedFlow = null; selectedNode = null; if (lastData) renderFabric(lastData); });
$('crossingToggle').addEventListener('change', () => { showCrossings = $('crossingToggle').checked; if (lastData) renderFabric(lastData); });
renderer.domElement.addEventListener('click', selectRouteAt);
renderer.domElement.addEventListener('pointermove', (event) => {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const nodeHit = raycaster.intersectObjects(fabric.children.filter((object) => object.userData.gridNode), false)[0];
  const tip = $('flowTip');
  if (nodeHit) {
    const node = nodeHit.object.userData.gridNode;
    tip.innerHTML = `<b>Grid node (${node.coordinate[0]}, ${node.coordinate[1]})</b><br>Used by ${node.uses} flow${node.uses === 1 ? '' : 's'} · click to highlight`;
    tip.style.display = 'block'; tip.style.bottom = 'auto';
    tip.style.left = `${Math.max(12, Math.min(event.clientX - bounds.left + 12, bounds.width - 250))}px`;
    tip.style.top = `${Math.max(50, event.clientY - bounds.top - 40)}px`;
    renderer.domElement.style.cursor = 'pointer';
    return;
  }
  const hit = raycaster.intersectObjects(fabric.children.filter((object) => object.userData.flow), false)[0];
  if (!hit || !lastData) { tip.style.display = 'none'; renderer.domElement.style.cursor = 'grab'; return; }
  const { mode, index } = hit.object.userData.flow;
  const path = lastData[mode].paths[index];
  tip.innerHTML = `<b>Flow ${index + 1}</b> · ${mode === 'baseline' ? 'XY' : 'aware'}<br>(${path[0].join(', ')}) → (${path[path.length - 1].join(', ')}) · ${path.length - 1} hops`;
  tip.style.display = 'block';
  tip.style.bottom = 'auto';
  tip.style.left = `${Math.max(12, Math.min(event.clientX - bounds.left + 12, bounds.width - 250))}px`;
  tip.style.top = `${Math.max(50, event.clientY - bounds.top - 40)}px`;
  renderer.domElement.style.cursor = 'pointer';
});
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
