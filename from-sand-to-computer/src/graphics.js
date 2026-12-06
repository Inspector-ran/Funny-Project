import { PARTS, pinKey, samePin } from './model.js';

const ICONS = {
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3m-11-4 2-2 2 2v2l-2 2-2-2z"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 8h18M8 8v12m4-7h5m-5 3h3"/>',
  book: '<path d="M12 6a8 8 0 0 0-9-1v14a8 8 0 0 1 9 1 8 8 0 0 1 9-1V5a8 8 0 0 0-9 1Zm0 0v14"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  save: '<path d="M5 3h12l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 3v6h9V3M7 21v-8h10v8"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 1 1 4.3 2.1C12.5 12 12 12.3 12 14m0 3h.01"/>',
  circuit: '<circle cx="5" cy="7" r="2"/><circle cx="5" cy="17" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7 7h4v10H7m4-5h6"/>',
  edit: '<path d="m4 16-1 5 5-1L20 8a2 2 0 0 0-4-4ZM14 6l4 4"/>',
  cursor: '<path d="m5 3 14 10-7 1-4 6z"/>',
  hand: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-2c-2 0-3.5-1-4.7-2.5L4 14a1.5 1.5 0 0 1 2.2-2Z"/>',
  undo: '<path d="M9 5 4 10l5 5m-5-5h10a5 5 0 0 1 0 10h-2"/>',
  redo: '<path d="m15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h2"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6"/>',
  wire: '<circle cx="4" cy="6" r="2"/><circle cx="20" cy="18" r="2"/><path d="M6 6h6v12h6"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  fit: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  pulse: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18m-18 5h18M9 9v11m6-11v11"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  bulb: '<path d="M9 18h6m-5 3h4M8 15a6 6 0 1 1 8 0l-1 2H9z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5m3 6v4H4v-4"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5m3 7v4H4v-4"/>',
};
export function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] ?? '') + '</svg>';
}
export const escapeHTML = text => String(text).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

export const NODE_W = 112;
export const NODE_H = 76;
export const signalClass = value => value === 1 ? 'high' : value === 0 ? 'low' : 'unknown';

function gateFigure(type) {
  const and = '<path d="M7 4h8a8 8 0 0 1 0 16H7zM2 8h5M2 16h5"/>';
  const or = '<path d="M6 4h5c6 0 10 4 13 8-3 4-7 8-13 8H6c4-5 4-11 0-16ZM2 8h6M2 16h6"/>';
  switch (type) {
    case 'and': return and + '<path d="M23 12h5"/>';
    case 'nand': return and + '<circle cx="25" cy="12" r="2"/><path d="M27 12h3"/>';
    case 'or': return or + '<path d="M24 12h5"/>';
    case 'nor': return or + '<circle cx="26" cy="12" r="2"/><path d="M28 12h2"/>';
    case 'xor': return or + '<path d="M3 4c4 5 4 11 0 16m21-8h5"/>';
    case 'not': return '<path d="M7 4v16l14-8ZM2 12h5m18 0h5"/><circle cx="23" cy="12" r="2"/>';
    case 'switch': return '<rect x="4" y="7" width="23" height="10" rx="5"/><circle cx="11" cy="12" r="2.5"/>';
    case 'led': return '<path d="M11 20h9m-8 3h7M11 17l-1-3a6 6 0 1 1 11 0l-1 3Z"/>';
    default: return '';
  }
}

export function partGlyph(type) {
  return '<svg class="part-glyph" viewBox="0 0 32 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">' + gateFigure(type) + '</g></svg>';
}

export function pinPoint(node, pin) {
  const y = pin === 'OUT' || PARTS[node.type].inputs.length === 1 ? 49 : pin === 'A' ? 37 : 61;
  return { x: node.x + (pin === 'OUT' ? NODE_W : 0), y: node.y + y };
}

export function nearestPin(nodes, point, scale, radius, required = null) {
  let closest = null;
  let best = (radius / scale) ** 2;
  for (const node of nodes) {
    const spec = PARTS[node.type];
    for (const pin of [...spec.inputs, ...(spec.output ? ['OUT'] : [])]) {
      const candidate = { id: node.id, pin };
      if (required && !samePin(required, candidate)) continue;
      const anchor = pinPoint(node, pin);
      const distance = (anchor.x - point.x) ** 2 + (anchor.y - point.y) ** 2;
      if (distance > best || (distance === best && closest)) continue;
      best = distance;
      closest = candidate;
    }
  }
  return closest;
}

function previewPath(nodes, start, end) {
  if (!start || !nodes.has(start.id)) return '';
  const anchor = pinPoint(nodes.get(start.id), start.pin);
  const tip = end ?? { x: anchor.x + (start.pin === 'OUT' ? 32 : -32), y: anchor.y };
  return start.pin === 'OUT' ? pathBetween(anchor, tip) : pathBetween(tip, anchor);
}

export function renderWirePreview(svg, nodes, start, end) {
  svg.querySelector('[data-wire-preview]').setAttribute('d', previewPath(nodes, start, end));
}

function pathBetween(start, end) {
  const { x: x1, y: y1 } = start;
  const { x: x2, y: y2 } = end;
  if (y1 === y2 && x2 > x1) return 'M ' + x1 + ' ' + y1 + ' H ' + x2;
  const middle = Math.round((x1 + x2) / 2);
  const points = x2 > x1 + 32
    ? [start, { x: middle, y: y1 }, { x: middle, y: y2 }, end]
    : [start, { x: x1 + 20, y: y1 }, { x: x1 + 20, y: Math.min(y1, y2) - 33 }, { x: x2 - 20, y: Math.min(y1, y2) - 33 }, { x: x2 - 20, y: y2 }, end];
  let path = 'M ' + x1 + ' ' + y1;
  for (let index = 1; index < points.length - 1; index++) {
    const [before, corner, after] = points.slice(index - 1, index + 2);
    const first = Math.hypot(before.x - corner.x, before.y - corner.y);
    const second = Math.hypot(after.x - corner.x, after.y - corner.y);
    if (!first || !second) continue;
    const radius = Math.min(7, first / 2, second / 2);
    const step = (point, distance) => (corner.x + (point.x - corner.x) * radius / distance) + ' ' + (corner.y + (point.y - corner.y) * radius / distance);
    path += ' L ' + step(before, first) + ' Q ' + corner.x + ' ' + corner.y + ' ' + step(after, second);
  }
  return path + ' L ' + x2 + ' ' + y2;
}

function nodeSVG(node, result, options) {
  const { id, type, label } = node;
  const spec = PARTS[type];
  const value = result.values.get(id);
  const signal = signalClass(value);
  const isSwitch = type === 'switch';
  const isLed = type === 'led';
  const kind = isSwitch ? 'in' : isLed ? 'out' : 'gate';
  const safeLabel = escapeHTML(label);
  const short = escapeHTML([...label].length > 12 ? [...label].slice(0, 11).join('') + '…' : label);
  const selected = options.selection?.kind === 'node' && options.selection.id === id ? ' selected' : '';
  const trace = options.traceLevel != null && options.trace.some(row => row.id === id && row.level === options.traceLevel) ? ' trace' : '';
  const guideTarget = options.guideTargets.find(target => target.id === id);
  let guideMark = '';
  if (guideTarget?.kind === 'pin') {
    const point = pinPoint({ ...node, x: 0, y: 0 }, guideTarget.pin);
    guideMark = '<circle class="guide-mark" cx="' + point.x + '" cy="' + point.y + '" r="' + (16 / options.view.scale) + '"/>';
  } else if (guideTarget?.kind === 'switch') {
    guideMark = '<rect class="guide-mark" x="11" y="31" width="77" height="36" rx="9"/>';
  } else if (guideTarget?.kind === 'led') {
    guideMark = '<circle class="guide-mark" cx="53" cy="49" r="17"/>';
  }
  const pins = [...spec.inputs, ...(spec.output ? ['OUT'] : [])].map(pin => {
    const p = pinPoint({ ...node, x: 0, y: 0 }, pin);
    const output = pin === 'OUT';
    const pinValue = output ? value : result.readInput(id, pin);
    const armed = samePin(options.wireStart, { id, pin }) ? ' armed' : '';
    const connected = output || options.graph.incoming.has(pinKey(id, pin));
    const className = connected ? signalClass(pinValue) : '';
    const pinName = safeLabel + ' ' + (output ? '输出' : '输入 ' + pin);
    const mark = armed ? '<circle class="pin-armed" r="' + (10 / options.view.scale) + '"/>' : '';
    const ring = Math.max(4.9, 3.9 / options.view.scale);
    return '<g class="pin' + armed + '" transform="translate(' + p.x + ' ' + p.y + ')" data-pin="' + pin + '" data-owner="' + id + '" data-focus="' + id + '-' + pin + '" role="button" tabindex="0" aria-label="' + pinName + '"><title>' + pinName + ' = ' + pinValue + '</title><circle class="pin-target" r="13"/>' + mark + '<circle class="pin-ring ' + className + '" r="' + ring + '"/></g>' +
      (!output && !isLed ? '<text class="pin-letter" x="12" y="' + (p.y + 3) + '">' + pin + '</text>' : '');
  }).join('');
  let body;
  if (isSwitch) {
    body = '<g class="switch-toggle" data-toggle="' + id + '" data-focus="' + id + '-toggle" role="switch" tabindex="0" aria-checked="' + (value === 1) + '" aria-label="开关 ' + safeLabel + '"><title>切换 ' + safeLabel + '</title><rect x="14" y="35" width="69" height="32" fill="transparent"/><rect class="switch-case ' + signal + '" x="19" y="39" width="42" height="19" rx="9.5"/><circle cx="' + (value ? '50' : '30') + '" cy="48.5" r="6.1" fill="' + (value ? '#d2fb8d' : '#9bb0d8') + '"/><text x="75" y="53" class="node-bit ' + signal + '">' + value + '</text></g>';
  } else if (isLed) {
    body = '<circle class="led-light ' + signal + '" cx="53" cy="49" r="9"/><text x="77" y="53" class="node-bit ' + signal + '">' + value + '</text>';
  } else {
    body = '<g class="gate-mark" transform="translate(36 36) scale(1.05)" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">' + gateFigure(type) + '</g><text x="85" y="53" class="node-bit ' + signal + '">' + value + '</text>';
  }
  return '<g class="node ' + kind + selected + trace + '" transform="translate(' + node.x + ' ' + node.y + ')" data-node="' + id + '" data-focus="' + id + '-node" tabindex="0" role="group" aria-label="' + safeLabel + '"><title>' + safeLabel + ' · ' + spec.name + '</title><rect class="node-outline" width="' + NODE_W + '" height="' + NODE_H + '" rx="8"/><path class="node-head" d="M8 1h96q7 0 7 7v14H1V8q0-7 7-7Z"/><text x="10" y="15" class="node-label">' + short + '</text><text x="101" y="15" text-anchor="end" class="node-kicker">' + (isSwitch ? 'IN' : isLed ? 'LED' : 'GATE') + '</text>' + body + pins + guideMark + '</g>';
}

export function renderBoard(svg, scene) {
  const { circuit, graph, result, view, size, selection, position, wireStart, pointer, trace, animate } = scene;
  const focused = svg.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
  const workingNodes = new Map(graph.nodes);
  if (position) workingNodes.set(position.id, { ...workingNodes.get(position.id), ...position.coordinates });
  const levels = new Map(trace.map(row => [row.id, row.level]));
  const grid = 24 * view.scale;
  const major = grid * 5;
  svg.setAttribute('viewBox', '0 0 ' + size.width + ' ' + size.height);
  const wires = circuit.wires.map(wire => {
    const from = workingNodes.get(wire.from.id);
    const to = workingNodes.get(wire.to.id);
    const path = pathBetween(pinPoint(from, wire.from.pin), pinPoint(to, wire.to.pin));
    const selected = selection?.kind === 'wire' && selection.id === wire.id ? ' selected' : '';
    const value = result.values.get(from.id);
    const label = escapeHTML(from.label + ' → ' + to.label + '.' + wire.to.pin + ' · ' + value);
    const pulse = animate && levels.has(from.id)
      ? '<path class="wire-pulse" d="' + path + '" pathLength="1" style="animation-delay:' + Math.min(2.4, levels.get(from.id) * .26) + 's"/>' : '';
    return '<path class="wire-hit" d="' + path + '" data-wire="' + wire.id + '" data-focus="' + wire.id + '-wire" tabindex="0" role="button" aria-label="' + label + '"><title>' + label + '</title></path><path class="wire ' + signalClass(value) + selected + '" d="' + path + '"/>' + pulse;
  }).join('');
  const preview = '<path class="wire preview" data-wire-preview d="' + previewPath(workingNodes, wireStart, pointer) + '"/>';
  let guides = '';
  if (circuit.task && workingNodes.has('a') && workingNodes.has('b')) {
    guides = [[52, '输入信号'], [294, '逻辑运算'], [526, '输出观测']].map(([x, text]) =>
      '<g transform="translate(' + x + ' 72)"><path d="M0 10h112" stroke="#34405c" stroke-dasharray="3 4"/><text class="board-label">' + text + '</text></g>').join('');
  }
  svg.innerHTML = '<defs><pattern id="minor" width="' + grid + '" height="' + grid + '" x="' + (view.x % grid) + '" y="' + (view.y % grid) + '" patternUnits="userSpaceOnUse"><path d="M ' + grid + ' 0 H 0 V ' + grid + '" fill="none" stroke="#29334f" stroke-opacity=".57"/></pattern><pattern id="major" width="' + major + '" height="' + major + '" x="' + (view.x % major) + '" y="' + (view.y % major) + '" patternUnits="userSpaceOnUse"><path d="M ' + major + ' 0 H 0 V ' + major + '" fill="none" stroke="#344467" stroke-opacity=".59"/><circle r="1.2" fill="#52618a"/></pattern><radialGradient id="board-glow"><stop stop-color="#18233a" stop-opacity=".55"/><stop offset="1" stop-color="#0c101d" stop-opacity="0"/></radialGradient></defs>' +
    '<rect width="100%" height="100%" fill="url(#board-glow)"/><rect width="100%" height="100%" fill="url(#minor)"/><rect width="100%" height="100%" fill="url(#major)"/>' +
    '<g transform="translate(' + view.x + ' ' + view.y + ') scale(' + view.scale + ')">' +
    guides + wires + preview + [...workingNodes.values()].map(node => nodeSVG(node, result, scene)).join('') + '</g>' +
    (!circuit.nodes.length ? '<text class="board-empty" x="50%" y="50%" text-anchor="middle">从元件库添加第一个元件</text>' : '');
  if (focused) svg.querySelector('[data-focus="' + focused + '"]')?.focus({ preventScroll: true });
}
