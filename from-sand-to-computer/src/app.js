import { PARTS, LIMIT, decodeCircuit, emptyCircuit, part, pinKey, planConnection, samePin } from './model.js';
import { compile, evaluate, propagation, truthTable } from './simulator.js';
import { CHAPTERS, TASKS, checkTask, starter } from './tasks.js';
import { GUIDE_KEY, GUIDE_STEPS, nextGuideStep } from './guide.js';
import { listSaves, readDraft, removeSnapshot, saveSnapshot, writeDraft } from './storage.js';
import { NODE_H, NODE_W, escapeHTML, icon, nearestPin, partGlyph, renderBoard, renderWirePreview, signalClass } from './graphics.js';

const query = selector => document.querySelector(selector);
const byId = id => document.getElementById(id);
const board = byId('board');
const canvas = byId('board-shell');
const dialog = byId('dialog');
const palette = byId('palette');
const ghost = byId('drag-ghost');
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const actions = name => query('button[data-action="' + name + '"]');
const grid = n => clamp(Math.round(n / 8) * 8, -50000, 50000);
const button = (action, name, glyph = '', classes = '') => '<button class="button ' + classes + '" data-action="' + action + '">' + (glyph ? icon(glyph) : '') + name + '</button>';

let circuit = starter('and', true);
let storageProblem = false;
let storageMessage = '本地自动保存';
try {
  circuit = readDraft(localStorage) ?? circuit;
} catch {
  storageProblem = true;
  storageMessage = '本地草稿读取失败';
}
let graph;
let result;
let table;
let tool = 'select';
let panel = 'lesson';
let selection = null;
let wireStart = null;
let pointer = null;
let placement = null;
let interaction = null;
let paletteDrag = null;
let space = false;
let trace = [];
let traceLevel = null;
let verification = null;
let hintIndex = -1;
let toastTimer;
let guide = null;
let benchBeforeGuide = null;
let halfChoice = null;
let size = { width: 800, height: 550 };
let view = { x: 0, y: 0, scale: 1 };
const undo = [];
const redo = [];

for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
palette.innerHTML = [
  ['输入与输出', ['switch', 'led']],
  ['基础逻辑门', ['and', 'or', 'not', 'nand', 'nor', 'xor']],
].map(([heading, types]) => '<section class="palette-section"><h3>' + heading + '</h3>' + types.map(type => {
  const spec = PARTS[type];
  const title = spec.rule ?? (type === 'switch' ? '手动切换 0 和 1' : '观察接入的逻辑电平');
  return '<button class="part-button" data-part="' + type + '" aria-pressed="false" title="' + title + '">' + partGlyph(type) + '<strong>' + spec.name + '</strong><em>' + spec.inputs.length + '→' + Number(spec.output) + '</em></button>';
}).join('') + '</section>').join('');

function message(text) {
  const toast = byId('toast');
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
}

function measureBoard() {
  const rect = canvas.getBoundingClientRect();
  size = { width: Math.max(1, rect.width), height: Math.max(1, rect.height) };
}

function renderGuide(focus = false) {
  const banner = byId('guide');
  banner.hidden = !guide;
  if (!guide) {
    banner.replaceChildren();
    return;
  }
  const step = GUIDE_STEPS[guide.step];
  const progress = Array.from({ length: 4 }, (_, index) => '<i class="' +
    (index < step.section ? 'reached' : '') + '"></i>').join('');
  const intro = guide.step === 'observe' && guide.prediction === 'off' ? '实测 Y 亮了。' : '';
  const choices = step.choices?.map(([value, label]) => '<button class="button guide-choice" data-action="guide-choice" data-choice="' +
    value + '">' + label + '</button>').join('') ?? '';
  const pin = guidePin();
  const pinButton = pin ? button('guide-pin', pin.pin === 'OUT' ? '选中 AND 输出' : '连接到 Y 输入', 'wire', 'guide-choice') : '';
  banner.innerHTML = '<div class="guide-content"><div class="guide-top"><span class="guide-progress">' + icon('bulb') +
    '入门实验 ' + step.section + ' / 4 <span class="guide-progress-bars" aria-hidden="true">' + progress +
    '</span></span><button class="text-link guide-exit" data-action="guide-exit">' +
    (guide.step === 'done' ? '结束引导' : '跳过，进入工作台') + '</button></div>' +
    '<div><h2 id="guide-heading" tabindex="-1">' + step.title + '</h2><p>' + intro + step.text +
    '</p></div><div class="guide-choices">' + choices + pinButton + '</div></div>';
  if (focus) byId('guide-heading').focus({ preventScroll: true });
}

function startGuide() {
  if (guide) return;
  if (dialog.open) dialog.close();
  benchBeforeGuide = { circuit, undo: undo.splice(0), redo: redo.splice(0), view: { ...view }, panel, tool };
  guide = { step: 'predict', prediction: null };
  circuit = starter('and', true);
  panel = 'lesson';
  tool = 'select';
  clearTransient();
  document.body.classList.add('guide-active');
  markNav(false);
  renderGuide();
  measureBoard();
  refresh(false, true);
  window.scrollTo(0, 0);
}

function finishGuide(half = false) {
  if (!guide) return;
  const previous = benchBeforeGuide;
  guide = benchBeforeGuide = null;
  circuit = previous.circuit;
  view = previous.view;
  panel = previous.panel;
  tool = previous.tool;
  undo.splice(0, undo.length, ...previous.undo);
  redo.splice(0, redo.length, ...previous.redo);
  clearTransient();
  document.body.classList.remove('guide-active');
  renderGuide();
  markNav(false);
  measureBoard();
  try { localStorage.setItem(GUIDE_KEY, '1'); } catch { /* The lesson still works without local storage. */ }
  refresh();
  if (half) openCircuit(starter('half'));
  else actions('start-guide').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function advanceGuide(event, actual) {
  const next = nextGuideStep(guide.step, event, actual);
  if (next === guide.step) return false;
  guide.step = next;
  renderGuide(true);
  return true;
}

function actOnGuideChoice(choice) {
  if (!guide) return;
  if (guide.step === 'done') {
    finishGuide(choice === 'finish-half');
    return;
  }
  if (guide.step === 'predict') guide.prediction = choice;
  if (!advanceGuide(choice)) return;
  if (choice === 'practice') {
    swap({ ...circuit, wires: circuit.wires.filter(wire => wire.to.id !== 'y') });
  } else {
    renderScene();
  }
}

function guidePin() {
  const target = guide && GUIDE_STEPS[guide.step].targets.find(item => item.kind === 'pin');
  return target ? { id: target.id, pin: target.pin } : null;
}

function activateGuideTarget(target) {
  const toggle = target.closest('[data-toggle]')?.dataset.toggle;
  const pin = target.closest('[data-pin]');
  if (guide.step === 'predict' && toggle) {
    message('先在上面选一个猜测，再来拨开关。');
    return;
  }
  if (guide.step === 'toggle' || guide.step === 'compare') {
    if (toggle !== 'b') {
      if (toggle || pin) message('这一步只点 B 方框里的拨杆。');
      return;
    }
    setInputs(new Map([['b', 1 - graph.nodes.get('b').value]]));
    if (advanceGuide('b', result.values.get('y'))) renderScene(true);
    return;
  }
  if (guidePin() && (pin || toggle || target.closest('[data-node]'))) {
    message('点金色圆圈，或用上面的接线按钮。');
  }
}

function activatePin(pin) {
  if (!guide) {
    selectPin(pin);
    return;
  }
  if (!samePin(guidePin(), pin)) {
    message('点金色圆圈，或用上面的接线按钮。');
    return;
  }
  selectPin(pin);
  if (advanceGuide(pin.id + '-' + pin.pin, result.values.get('y'))) renderScene();
}

function persist() {
  if (guide) return;
  try {
    writeDraft(localStorage, circuit);
    storageProblem = false;
    storageMessage = '草稿已保存到此浏览器';
  } catch {
    storageProblem = true;
    storageMessage = '本地保存不可用 · 可导出 JSON';
  }
  byId('storage-status').textContent = storageMessage;
}

function clearTransient() {
  selection = wireStart = pointer = placement = null;
  trace = [];
  traceLevel = verification = null;
  hintIndex = -1;
  halfChoice = null;
}

function swap(next, options = {}) {
  undo.push(circuit);
  if (undo.length > 80) undo.shift();
  redo.length = 0;
  if (options.reset) clearTransient();
  circuit = next;
  refresh(options.signals ?? false, options.fit ?? false);
  persist();
}

function restore(from, to) {
  if (!from.length) return;
  to.push(circuit);
  const resetView = circuit.name !== from.at(-1).name || circuit.task !== from.at(-1).task;
  circuit = from.pop();
  clearTransient();
  refresh(false, resetView);
  persist();
}

function refresh(signals = false, fit = false) {
  const previous = result;
  graph = compile(circuit);
  result = evaluate(graph);
  table = truthTable(graph);
  trace = signals && previous ? propagation(graph, previous, result) : [];
  traceLevel = null;
  if (!signals) verification = null;
  if (fit) calculateFit();
  renderAll(signals);
}

function renderScene(animate = false) {
  const position = interaction?.kind === 'move' && interaction.coordinates
    ? { id: interaction.id, coordinates: interaction.coordinates } : null;
  board.classList.toggle('panning', tool === 'pan' || space);
  board.classList.toggle('grab', interaction?.kind === 'pan' && interaction.moved);
  board.classList.toggle('placing', Boolean(placement));
  renderBoard(board, { circuit, graph, result, view, size, selection, position, wireStart, pointer, trace, traceLevel, animate,
    guideTargets: guide ? GUIDE_STEPS[guide.step].targets : [] });
  byId('zoom-label').textContent = Math.round(view.scale * 100) + '%';
}

function renderTools() {
  byId('project-name').textContent = circuit.name;
  const status = byId('sim-status');
  status.classList.toggle('warning', graph.cycles.size > 0);
  status.innerHTML = '<span></span>' + (graph.cycles.size ? '发现组合回路' : '仿真运行中');
  for (const name of ['select', 'pan']) {
    actions(name).classList.toggle('selected', tool === name);
    actions(name).setAttribute('aria-pressed', String(tool === name));
  }
  actions('undo').disabled = !undo.length;
  actions('redo').disabled = !redo.length;
  actions('delete').disabled = !selection;
  actions('duplicate').disabled = selection?.kind !== 'node';
  actions('rename-node').disabled = selection?.kind !== 'node';
  actions('zoom-out').disabled = view.scale <= .36;
  actions('zoom-in').disabled = view.scale >= 2.6;
  for (const item of palette.querySelectorAll('[data-part]')) {
    item.classList.toggle('armed', item.dataset.part === placement);
    item.setAttribute('aria-pressed', String(item.dataset.part === placement));
  }
  const node = selection?.kind === 'node' ? graph.nodes.get(selection.id) : null;
  byId('selection-status').textContent = graph.cycles.size
    ? graph.cycles.size + ' 个回路元件 · ' + graph.blocked.size + ' 个结果为 X'
    : node ? node.label + ' · ' + PARTS[node.type].name : selection ? '选中导线' : '未选择元件';
  byId('counts').textContent = circuit.nodes.length + ' 元件 · ' + circuit.wires.length + ' 导线';
  byId('canvas-note').textContent = placement
    ? '点击空白处放置 ' + PARTS[placement].name
    : wireStart ? '已选 ' + describePin(wireStart) + '，再点' + (wireStart.pin === 'OUT' ? '输入端' : '输出端')
      : tool === 'pan' ? '拖动画布平移视图' : '先点输出端，再点输入端';
  actions('cancel-wire').hidden = !wireStart;
  byId('canvas-note').parentElement.classList.toggle('wiring', Boolean(wireStart));
  byId('tool-tip').textContent = node ? PARTS[node.type].rule ?? '' : '拖动空白区平移 · 滚轮缩放';
}

function setActivity(content) {
  const activity = byId('activity');
  const focused = activity.contains(document.activeElement) ? document.activeElement : null;
  const action = focused?.dataset.action;
  const key = focused?.dataset.level;
  activity.innerHTML = content;
  if (action) {
    const match = [...activity.querySelectorAll('[data-action]')].find(item => item.dataset.action === action && item.dataset.level === key);
    match?.focus({ preventScroll: true });
  }
}

function renderActivity() {
  for (const tab of ['lesson', 'trace']) {
    actions(tab + '-tab').classList.toggle('active', panel === tab);
    actions(tab + '-tab').setAttribute('aria-pressed', String(panel === tab));
  }
  if (panel === 'trace') {
    const rows = trace.map(row => '<li><button data-action="trace-level" data-level="' + row.level + '" class="' +
      (traceLevel === row.level ? 'current' : '') + '"><span>Δ' + row.level + '</span><span>' +
      escapeHTML(graph.nodes.get(row.id).label) + '</span><b>' + row.oldValue + '→' + row.newValue + '</b></button></li>');
    setActivity('<div class="trace-head"><h2>最近一次输入变化</h2>' +
      (trace.length ? '<button class="text-link" data-action="replay">' + icon('pulse') + '重放</button>' : '') + '</div>' +
      (trace.length ? '<p class="activity-help">Δ 表示变化传递的逻辑层。点一层可定位元件。</p><ul class="trace-list">' + rows.join('') + '</ul>'
        : '<p class="trace-empty">点击一个开关，观察哪些元件改变了电平。</p>'));
    return;
  }
  const task = TASKS[circuit.task];
  if (!task) {
    setActivity('<div class="lesson"><div class="lesson-meta">' + icon('target') + '自由实验</div><h2>搭一个电路</h2><p>先放置开关和 LED，再尝试让中间的元件改变输出。</p>' +
      '<div class="lesson-actions">' + button('start-and', 'AND 练习') + button('start-half', '半加器挑战', '', 'primary') + '</div></div>');
    return;
  }
  const feedback = verification ? '<div class="feedback' + (verification.passed ? ' pass' : '') +
    '" role="status"><p>' + escapeHTML(verification.message) + '</p>' +
    (verification.rows ? '<div class="checks">' + verification.rows.map(row => '<span class="' +
      (row.ok ? 'pass' : '') + '">' + row.bits.join('') + (row.ok ? ' ✓' : ' ×') + '</span>').join('') + '</div>' : '') + '</div>' : '';
  const hint = hintIndex >= 0 ? '<div class="feedback" role="status"><p>' + task.hints[hintIndex] + '</p></div>' : '';
  const halfPrompt = circuit.task !== 'half' ? '' : '<div class="half-prompt"><p>' +
    (halfChoice === '01'
      ? '二进制 10 的个位是 0，进位是 1。再想一组 A=0、B=1，然后为两个输出各找一个合适的逻辑门。'
      : '先只想这一组：A=1、B=1，相加得二进制 10。SUM 接个位，CARRY 接进位，该选哪组值？') +
    '</p>' + (halfChoice === '01' ? '' : '<div class="lesson-actions">' +
    '<button class="button" data-action="half-choice" data-choice="10">SUM 1 · CARRY 0</button>' +
    '<button class="button" data-action="half-choice" data-choice="01">SUM 0 · CARRY 1</button></div>') +
    (halfChoice === '10' ? '<p role="status">再看 10 的最右边：那一位是个位。</p>' : '') + '</div>';
  setActivity('<div class="lesson"><div class="lesson-meta">' + icon('target') + (circuit.task === 'and' ? '逻辑门实验' : '组合逻辑实验') +
    '</div><h2>' + task.title + '</h2><p>' + task.goal + '</p>' + halfPrompt + '<div class="lesson-actions">' +
    button('verify', '验证电路', 'check', 'primary') + button('hint', hintIndex < 0 ? '给我提示' : hintIndex < task.hints.length - 1 ? '下一条提示' : '第一条提示', 'bulb') +
    '</div>' + feedback + hint + '</div><div class="task-nav">' +
    (circuit.task === 'and'
      ? '<button class="text-link" data-action="start-and">从零接 AND</button><button class="text-link" data-action="start-half">半加器挑战' + icon('arrow') + '</button>'
      : '<button class="text-link" data-action="demo">打开 AND 示例</button><button class="text-link" data-action="start-half">重置挑战</button>') + '</div>');
}

function renderTable() {
  const target = byId('truth');
  if (!table) {
    target.innerHTML = '<p class="truth-note">' + (graph.inputs.length > 8
      ? '工作台依然仿真。自动枚举支持最多 8 个输入开关。'
      : '在画布放置至少一个开关和一个 LED 后生成。') + '</p>';
    return;
  }
  const focusedRow = target.contains(document.activeElement) ? document.activeElement.dataset.row : undefined;
  const inputs = graph.inputs.map(node => node.value);
  const headers = [...graph.inputs, ...graph.outputs].map(node => '<th scope="col">' + escapeHTML(node.label) + '</th>').join('');
  const rows = table.map((row, index) => {
    const current = row.bits.every((value, i) => value === inputs[i]);
    return '<tr data-row="' + index + '" tabindex="0" class="' + (current ? 'current' : '') + '"' + (current ? ' aria-current="true"' : '') +
      ' aria-label="应用输入 ' + row.bits.join(' ') + '"><td>' + row.bits.join('</td><td>') + '</td>' +
      row.values.map(value => '<td class="out ' + signalClass(value) + '">' + value + '</td>').join('') + '</tr>';
  }).join('');
  target.innerHTML = '<div class="table-wrap"><table aria-label="输入与输出真值表"><thead><tr>' + headers +
    '</tr></thead><tbody>' + rows + '</tbody></table></div><p class="truth-note">点击任意一行，把这一组值送入电路。</p>';
  if (focusedRow !== undefined) target.querySelector('[data-row="' + focusedRow + '"]')?.focus({ preventScroll: true });
}

function renderAll(animate = false) {
  renderScene(animate);
  renderTools();
  renderActivity();
  renderTable();
  renderGuide();
}

function localPoint(event) {
  const rect = board.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function worldPoint(point) {
  return { x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale };
}

function calculateFit() {
  if (!circuit.nodes.length) {
    view = { x: size.width / 2, y: size.height / 2, scale: 1 };
    return;
  }
  const left = Math.min(...circuit.nodes.map(node => node.x)) - 24;
  const top = Math.min(...circuit.nodes.map(node => node.y)) - 49;
  const right = Math.max(...circuit.nodes.map(node => node.x + NODE_W)) + 24;
  const bottom = Math.max(...circuit.nodes.map(node => node.y + NODE_H)) + 19;
  const scale = clamp(Math.min((size.width - 32) / (right - left), (size.height - 92) / (bottom - top)), .36, 1.26);
  view = { scale, x: size.width / 2 - (left + right) / 2 * scale, y: size.height / 2 - (top + bottom) / 2 * scale };
}

function zoom(factor, anchor = { x: size.width / 2, y: size.height / 2 }) {
  const old = worldPoint(anchor);
  view.scale = clamp(view.scale * factor, .36, 2.6);
  view.x = anchor.x - old.x * view.scale;
  view.y = anchor.y - old.y * view.scale;
  renderScene();
  renderTools();
}

function selectItem(kind, id) {
  selection = { kind, id };
  renderScene();
  renderTools();
}

function setTool(name) {
  tool = name;
  placement = wireStart = pointer = null;
  renderScene();
  renderTools();
}

function addPart(type, where, duplicate) {
  if (circuit.nodes.length >= LIMIT) return message('此工程最多放置 ' + LIMIT + ' 个元件。');
  const spec = PARTS[type];
  let label = spec.prefix;
  let suffix = 1;
  while (circuit.nodes.some(node => node.label === label)) label = spec.prefix + suffix++;
  const node = part(type, label, grid(where.x), grid(where.y), duplicate?.value ?? 0);
  placement = wireStart = pointer = null;
  selection = { kind: 'node', id: node.id };
  swap({ ...circuit, nodes: [...circuit.nodes, node] });
}

function describePin(endpoint) {
  const name = graph.nodes.get(endpoint.id).label;
  return endpoint.pin === 'OUT' ? name + ' 输出' : name + ' 输入' + (endpoint.pin === 'IN' ? '' : ' ' + endpoint.pin);
}

function cancelWire() {
  wireStart = pointer = null;
  renderScene();
  renderTools();
}

function attachWire(from, to) {
  const plan = planConnection(circuit, from, to);
  const feedback = error => {
    if (byId('wire-form-error')) byId('wire-form-error').textContent = error;
    else message(error);
  };
  if (plan.error) {
    feedback(plan.error);
    return;
  }
  if (plan.existing) {
    if (dialog.open) dialog.close();
    selection = { kind: 'wire', id: plan.existing.id };
    cancelWire();
    message('这两个端点已经接好了。');
    return;
  }
  const original = circuit;
  const apply = () => {
    if (dialog.open) dialog.close();
    if (original !== circuit) return message('电路已变化，请再选一次端点。');
    tool = 'select';
    wireStart = pointer = placement = null;
    selection = { kind: 'wire', id: plan.wire.id };
    swap({ ...circuit, wires: plan.wires });
    if (!guide) message('已接线：' + describePin(from) + ' → ' + describePin(to));
  };
  if (!plan.replaced) {
    apply();
    return;
  }
  showDialog('改接这个输入端？', '<p>' + escapeHTML(describePin(to)) + '已经接到 ' +
    escapeHTML(describePin(plan.replaced.from)) + '。要把它改接到 ' + escapeHTML(describePin(from)) +
    ' 吗？一个输入端只能接一根线。</p><div class="dialog-actions">' +
    button('close', '保留原线') + '<button class="button primary" id="apply-wire">确认改接</button></div>');
  byId('apply-wire').addEventListener('click', apply, { once: true });
}

function selectPin(current) {
  pointer = null;
  placement = null;
  if (!wireStart || (wireStart.pin === 'OUT') === (current.pin === 'OUT')) {
    wireStart = samePin(wireStart, current) ? null : current;
    renderScene();
    renderTools();
    return;
  }
  const [from, to] = wireStart.pin === 'OUT' ? [wireStart, current] : [current, wireStart];
  renderWirePreview(board, graph.nodes, wireStart, null);
  attachWire(from, to);
}

function setInputs(values) {
  if (!circuit.nodes.some(node => values.has(node.id) && node.value !== values.get(node.id))) return;
  const nodes = circuit.nodes.map(node => values.has(node.id) ? { ...node, value: values.get(node.id) } : node);
  swap({ ...circuit, nodes }, { signals: true });
}

function deleteSelected() {
  if (!selection) return;
  const { kind, id } = selection;
  const nodes = kind === 'node' ? circuit.nodes.filter(node => node.id !== id) : circuit.nodes;
  const wires = circuit.wires.filter(wire => kind === 'wire' ? wire.id !== id : wire.from.id !== id && wire.to.id !== id);
  selection = wireStart = null;
  swap({ ...circuit, nodes, wires });
}

function pinAt(point, pointerType, required = null) {
  if (point.x < 0 || point.y < 0 || point.x > size.width || point.y > size.height) return null;
  const radius = pointerType === 'touch' || size.width < 740 ? 22 : 14;
  return nearestPin(circuit.nodes, worldPoint(point), view.scale, radius, required);
}

board.addEventListener('pointerdown', event => {
  if ((event.button !== 0 && event.button !== 1) || interaction) return;
  const point = localPoint(event);
  const forcedPan = tool === 'pan' || space || event.button === 1;
  const expected = guidePin();
  const hitsSwitch = event.target.closest('[data-toggle]');
  const hitPin = !forcedPan && !placement && !hitsSwitch && (!guide || expected) &&
    pinAt(point, event.pointerType, expected);
  if (hitPin) {
    interaction = { kind: 'wire', endpoint: hitPin, point, pointerId: event.pointerId };
    board.setPointerCapture(event.pointerId);
    return;
  }
  if (guide) {
    if (expected && event.target.closest('[data-pin]')) message('点金色圆圈，或用上面的接线按钮。');
    return;
  }
  if (!forcedPan && event.target.closest('[data-pin], [data-toggle], [data-wire]')) return;
  const nodeId = !forcedPan && event.target.closest('[data-node]')?.dataset.node;
  if (nodeId) {
    const node = graph.nodes.get(nodeId);
    selection = { kind: 'node', id: nodeId };
    interaction = { kind: 'move', id: nodeId, x: node.x, y: node.y, point };
    renderScene();
    renderTools();
  } else {
    interaction = { kind: 'pan', x: view.x, y: view.y, point, forcedPan };
  }
  interaction.pointerId = event.pointerId;
  board.setPointerCapture(event.pointerId);
});

board.addEventListener('pointermove', event => {
  const point = localPoint(event);
  if (interaction && interaction.pointerId === event.pointerId) {
    const dx = point.x - interaction.point.x;
    const dy = point.y - interaction.point.y;
    const threshold = interaction.kind === 'wire' ? 9 : 4;
    interaction.moved ||= Math.hypot(dx, dy) > threshold;
    if (!interaction.moved) return;
    if (interaction.kind === 'wire') {
      renderWirePreview(board, graph.nodes, interaction.endpoint, worldPoint(point));
      return;
    } else if (interaction.kind === 'pan') {
      view.x = interaction.x + dx;
      view.y = interaction.y + dy;
    } else {
      interaction.coordinates = { x: grid(interaction.x + dx / view.scale), y: grid(interaction.y + dy / view.scale) };
    }
    renderScene();
  } else if (wireStart && event.pointerType === 'mouse') {
    pointer = worldPoint(point);
    renderWirePreview(board, graph.nodes, wireStart, pointer);
  }
});

function finishWireGesture(event, finished, cancelled) {
  const start = finished.endpoint;
  if (cancelled) {
    renderWirePreview(board, graph.nodes, wireStart, pointer);
    return;
  }
  if (!finished.moved) {
    activatePin(start);
    return;
  }
  const drop = pinAt(localPoint(event), event.pointerType, guide ? { id: 'y', pin: 'IN' } : null);
  if (guide) {
    const previous = guide.step;
    activatePin(start);
    if (previous === 'source' && drop && guide.step === 'sink') activatePin(drop);
    return;
  }
  wireStart = start;
  pointer = null;
  renderScene();
  renderTools();
  if (drop && (drop.pin === 'OUT') !== (start.pin === 'OUT')) selectPin(drop);
  else message('起点已选中，再点另一端。');
}

function finishPointer(event, cancelled = false) {
  if (!interaction || interaction.pointerId !== event.pointerId) return;
  const finished = interaction;
  interaction = null;
  if (board.hasPointerCapture(event.pointerId)) board.releasePointerCapture(event.pointerId);
  if (finished.kind === 'wire') {
    finishWireGesture(event, finished, cancelled);
    return;
  }
  if (!cancelled && finished.kind === 'move' && finished.coordinates &&
      (finished.x !== finished.coordinates.x || finished.y !== finished.coordinates.y)) {
    const nodes = circuit.nodes.map(node => node.id === finished.id ? { ...node, ...finished.coordinates } : node);
    swap({ ...circuit, nodes });
    return;
  }
  if (!cancelled && finished.kind === 'pan' && !finished.moved && !finished.forcedPan) {
    const point = worldPoint(localPoint(event));
    if (placement) {
      addPart(placement, { x: point.x - NODE_W / 2, y: point.y - NODE_H / 2 });
      return;
    }
    selection = null;
    pointer = null;
  }
  renderScene();
  renderTools();
}
board.addEventListener('pointerup', event => finishPointer(event));
board.addEventListener('pointercancel', event => finishPointer(event, true));
board.addEventListener('lostpointercapture', event => finishPointer(event, true));

function activateBoard(target) {
  if (tool === 'pan' || space) return;
  const pin = target.closest('[data-pin]');
  if (pin) return activatePin({ id: pin.dataset.owner, pin: pin.dataset.pin });
  if (guide) { activateGuideTarget(target); return; }
  const toggle = target.closest('[data-toggle]');
  const wire = target.closest('[data-wire]');
  if (toggle) {
    const id = toggle.dataset.toggle;
    setInputs(new Map([[id, 1 - graph.nodes.get(id).value]]));
  } else if (wire) selectItem('wire', wire.dataset.wire);
  else if (target.closest('[data-node]')) selectItem('node', target.closest('[data-node]').dataset.node);
}
board.addEventListener('click', event => {
  if (event.detail && event.target.closest('[data-pin]')) return;
  activateBoard(event.target);
});
board.addEventListener('keydown', event => {
  if (event.key === 'Enter' || (event.key === ' ' && event.target !== board)) {
    event.preventDefault();
    event.stopPropagation();
    activateBoard(event.target);
  }
});
board.addEventListener('wheel', event => {
  event.preventDefault();
  if (!event.deltaY) return;
  zoom(event.deltaY < 0 ? 1.12 : 1 / 1.12, localPoint(event));
}, { passive: false });

function arm(type) {
  tool = 'select';
  placement = placement === type ? null : type;
  wireStart = pointer = null;
  renderScene();
  renderTools();
}

palette.addEventListener('pointerdown', event => {
  const item = event.target.closest('[data-part]');
  if (!item || event.button !== 0 || event.pointerType === 'touch' && matchMedia('(max-width: 740px)').matches) return;
  paletteDrag = { item, id: event.pointerId, type: item.dataset.part, start: { x: event.clientX, y: event.clientY } };
  item.setPointerCapture(event.pointerId);
});
palette.addEventListener('pointerup', event => {
  if (!paletteDrag || paletteDrag.id !== event.pointerId) return;
  const drag = paletteDrag;
  paletteDrag = null;
  ghost.hidden = true;
  if (drag.item.hasPointerCapture(event.pointerId)) drag.item.releasePointerCapture(event.pointerId);
  const moved = Math.hypot(event.clientX - drag.start.x, event.clientY - drag.start.y) > 10;
  const p = localPoint(event);
  if (moved && p.x >= 0 && p.x <= size.width && p.y >= 0 && p.y <= size.height) {
    const point = worldPoint(p);
    tool = 'select';
    addPart(drag.type, { x: point.x - NODE_W / 2, y: point.y - NODE_H / 2 });
    drag.item.dataset.skipClick = 'true';
    setTimeout(() => { delete drag.item.dataset.skipClick; }, 50);
  }
});
palette.addEventListener('pointermove', event => {
  if (!paletteDrag || paletteDrag.id !== event.pointerId) return;
  const { start, type } = paletteDrag;
  const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
  if (ghost.hidden && distance < 10) return;
  if (ghost.hidden) ghost.innerHTML = partGlyph(type) + PARTS[type].name;
  ghost.hidden = false;
  ghost.style.left = (event.clientX + 14) + 'px';
  ghost.style.top = (event.clientY + 12) + 'px';
});
palette.addEventListener('pointercancel', () => {
  paletteDrag = null;
  ghost.hidden = true;
});
palette.addEventListener('click', event => {
  const item = event.target.closest('[data-part]');
  if (item && !item.dataset.skipClick) arm(item.dataset.part);
});

function showDialog(title, content) {
  byId('dialog-title').textContent = title;
  byId('dialog-body').innerHTML = content;
  if (!dialog.open) dialog.showModal();
}

function wireForm() {
  const outputs = [];
  const inputs = [];
  const option = (endpoint, occupied = false) => {
    const key = pinKey(endpoint.id, endpoint.pin);
    return '<option value="' + key + '"' + (samePin(endpoint, wireStart) ? ' selected' : '') + '>' +
      escapeHTML(describePin(endpoint)) + (occupied ? ' · 已接线' : '') + '</option>';
  };
  for (const node of circuit.nodes) {
    const spec = PARTS[node.type];
    if (spec.output) outputs.push(option({ id: node.id, pin: 'OUT' }));
    for (const pin of spec.inputs) inputs.push(option({ id: node.id, pin }, graph.incoming.has(pinKey(node.id, pin))));
  }
  if (!outputs.length || !inputs.length) {
    showDialog('按名称接线', '<p>先在画布上放置一个能送出信号的元件（如开关），和一个能接收信号的元件（如 LED）。</p>');
    return;
  }
  showDialog('按名称接线', '<form id="wire-form"><label for="wire-from">从哪个端点输出信号？</label>' +
    '<select id="wire-from" required><option value="">选择输出端</option>' + outputs.join('') + '</select>' +
    '<label for="wire-to">把信号送到哪个端点？</label><select id="wire-to" required><option value="">选择输入端</option>' +
    inputs.join('') + '</select><div id="wire-form-error" role="status"></div><button type="submit" class="button primary">连接</button></form>');
  byId('wire-form').addEventListener('submit', event => {
    event.preventDefault();
    const endpoint = field => {
      const [id, pin] = byId(field).value.split(':');
      return { id, pin };
    };
    attachWire(endpoint('wire-from'), endpoint('wire-to'));
  });
  byId(wireStart?.pin === 'OUT' ? 'wire-to' : 'wire-from').focus();
}

function askName(title, value, length, submit) {
  showDialog(title, '<form id="name-form"><label for="name-field">名称</label><input id="name-field" required maxlength="' +
    length + '" value="' + escapeHTML(value) + '"><button class="button primary" type="submit">确定</button></form>');
  const field = byId('name-field');
  byId('name-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!field.value.trim()) return message('名称至少需要一个字符。');
    submit(field.value.trim());
  });
  field.focus();
  field.select();
}

function filesDialog() {
  let content;
  try {
    const entries = listSaves(localStorage);
    content = entries.length ? '<ul class="saved-list">' + entries.map(({ id, date, circuit: saved }) =>
      '<li><div><strong>' + escapeHTML(saved.name) + '</strong><small>' +
      escapeHTML(new Date(date).toLocaleString('zh-CN')) + ' · ' + saved.nodes.length + ' 元件</small></div><div>' +
      '<button class="button" data-action="load-save" data-id="' + escapeHTML(id) + '">加载</button>' +
      '<button class="tool" data-action="remove-save" aria-label="删除存档" title="删除存档" data-id="' +
      escapeHTML(id) + '">' + icon('trash') + '</button></div></li>').join('') + '</ul>'
      : '<p>还没有手动存档。点击「保存」可为当前草稿留一份快照。</p>';
  } catch {
    content = '<p>无法读取此浏览器的本地存档。仍可导入或导出 JSON。</p>';
  }
  showDialog('电路工程', '<div class="dialog-actions">' +
    button('new', '空白电路', 'plus') + button('demo', 'AND 示例', 'circuit') + button('import', '导入 JSON', 'upload') +
    button('export', '导出 JSON', 'download') + button('help', '操作指南', 'help') + '</div>' + content);
}

function markNav(roadmap) {
  for (const name of ['bench', 'start-guide', 'roadmap']) {
    const active = name === (roadmap ? 'roadmap' : guide ? 'start-guide' : 'bench');
    actions(name).classList.toggle('active', active);
    if (active) actions(name).setAttribute('aria-current', 'page');
    else actions(name).removeAttribute('aria-current');
  }
}

function roadmapDialog() {
  markNav(true);
  showDialog('从沙子到计算机 · 学习路线', '<ol class="chapter-list">' + CHAPTERS.map(([title, principle, goal, check, task], index) =>
    '<li class="chapter"><details' + (task ? ' open' : '') + '><summary>' + (index + 1) + ' · ' + title + '<span>' +
    (task ? '有可玩实验' : '开发路线') + '</span></summary><p>原理 · ' + principle + '</p><p>搭建 · ' +
    goal + '</p><p>验证 · ' + check + '</p>' +
    (task ? button('start-' + task, '打开实验', 'arrow', 'primary') : '') + '</details></li>').join('') + '</ol>');
}

function openCircuit(next) {
  if (guide) finishGuide();
  if (dialog.open) dialog.close();
  panel = 'lesson';
  tool = 'select';
  swap(next, { reset: true, fit: true });
}

function exportCircuit() {
  const data = new Blob([JSON.stringify(circuit, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = circuit.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  message('已导出当前工程。');
}

const actionHandlers = {
  bench: () => { if (guide) finishGuide(); if (dialog.open) dialog.close(); },
  'start-guide': startGuide,
  'guide-exit': () => finishGuide(),
  'guide-choice': target => actOnGuideChoice(target.dataset.choice),
  'guide-pin': () => { const pin = guidePin(); if (pin) activatePin(pin); },
  'half-choice': target => { halfChoice = target.dataset.choice; renderActivity(); },
  roadmap: roadmapDialog,
  select: () => setTool('select'),
  pan: () => setTool('pan'),
  'wire-form': wireForm,
  'cancel-wire': cancelWire,
  undo: () => restore(undo, redo),
  redo: () => restore(redo, undo),
  delete: deleteSelected,
  duplicate: () => {
    if (selection?.kind !== 'node') return;
    const node = graph.nodes.get(selection.id);
    addPart(node.type, { x: node.x + 24, y: node.y + 88 }, node);
  },
  'zoom-in': () => zoom(1.2),
  'zoom-out': () => zoom(1 / 1.2),
  fit: () => { calculateFit(); renderScene(); renderTools(); },
  new: () => openCircuit(emptyCircuit()),
  demo: () => openCircuit(starter('and', true)),
  'start-and': () => openCircuit(starter('and')),
  'start-half': () => openCircuit(starter('half')),
  'lesson-tab': () => { panel = 'lesson'; renderActivity(); },
  'trace-tab': () => { panel = 'trace'; renderActivity(); },
  'trace-level': target => { traceLevel = Number(target.dataset.level); renderScene(); renderActivity(); },
  verify: () => { verification = checkTask(graph, TASKS[circuit.task]); renderActivity(); },
  hint: () => { hintIndex = (hintIndex + 1) % TASKS[circuit.task].hints.length; renderActivity(); },
  replay: () => { traceLevel = null; renderScene(true); renderActivity(); },
  'rename-project': () => askName('重命名工程', circuit.name, 72, name => {
    dialog.close();
    if (name !== circuit.name) swap({ ...circuit, name });
  }),
  'rename-node': () => {
    if (selection?.kind !== 'node') return;
    const node = graph.nodes.get(selection.id);
    askName('重命名元件', node.label, 24, label => {
      dialog.close();
      if (label !== node.label) swap({ ...circuit, nodes: circuit.nodes.map(item => item.id === node.id ? { ...item, label } : item) });
    });
  },
  close: () => dialog.close(),
  files: filesDialog,
  save: () => askName('保存本地快照', circuit.name, 72, name => {
    try {
      saveSnapshot(localStorage, circuit, name);
      dialog.close();
      message('已保存快照「' + name + '」。');
    } catch (error) {
      message(error.message || '无法保存到此浏览器。可在工程菜单导出 JSON。');
    }
  }),
  'load-save': target => {
    try {
      const snapshot = listSaves(localStorage).find(save => save.id === target.dataset.id);
      if (snapshot) openCircuit(snapshot.circuit);
      else message('未找到此存档。');
    } catch { message('无法加载此存档。'); }
  },
  'remove-save': target => {
    const id = target.dataset.id;
    showDialog('删除本地快照', '<p>删除这份快照后，仍可继续编辑当前草稿。</p><div class="dialog-actions">' +
      button('files', '取消') + '<button class="button primary" data-action="confirm-remove" data-id="' +
      escapeHTML(id) + '">删除快照</button></div>');
  },
  'confirm-remove': target => {
    try {
      removeSnapshot(localStorage, target.dataset.id);
      filesDialog();
    } catch { message('无法删除此存档。'); }
  },
  import: () => byId('import-file').click(),
  export: exportCircuit,
  help: () => showDialog('操作指南', '<p><strong>放置</strong> · 鼠标从元件库拖到画布。触屏上先点元件，再点画布。</p><p><strong>接线</strong> · 先点输出端，再点输入端，或从一个端点拖到另一个端点。小圆点难点时，使用工具栏「接线」按名称选择。一个输入端只接一根线，改接时会询问是否替换。</p><p><strong>操作</strong> · 拖元件外壳移动，点开关拨杆切换 0/1。选中后可用工具栏复制、删除或重命名。用真值表任意一行给电路送入一组值。</p><p><strong>视图</strong> · 拖动空白处平移，滚轮或 + / − 缩放。按 <kbd>Esc</kbd> 取消布线或放置。</p><p><strong>存档</strong> · 草稿自动保存在当前浏览器，手动存档在「工程」菜单加载。跨设备时使用 JSON 导入、导出。</p>'),
};

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]');
  if (target && !target.disabled) actionHandlers[target.dataset.action]?.(target);
  const row = event.target.closest('[data-row]');
  if (row) applyRow(row);
});
function applyRow(row) {
  const data = table?.[Number(row.dataset.row)];
  if (data) setInputs(new Map(graph.inputs.map((node, index) => [node.id, data.bits[index]])));
}
byId('truth').addEventListener('keydown', event => {
  const row = event.target.closest('[data-row]');
  if (row && ['Enter', ' '].includes(event.key)) {
    event.preventDefault();
    event.stopPropagation();
    applyRow(row);
  }
});
dialog.addEventListener('close', () => markNav(false));
byId('import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error('工程文件大小超过 2 MB。');
    const next = decodeCircuit(await file.text());
    openCircuit(next);
    message('已加载「' + next.name + '」。');
  } catch (error) {
    message(error instanceof SyntaxError ? '无法解析 JSON，当前电路仍可继续编辑。' : error.message);
  }
});

document.addEventListener('keydown', event => {
  if (dialog.open || event.target.closest('input, textarea, select, [contenteditable]')) return;
  if (guide) {
    if (event.key === 'Escape' && guide.step === 'sink') {
      guide.step = 'source';
      wireStart = pointer = null;
      renderScene();
      renderGuide();
    }
    return;
  }
  const key = event.key.toLowerCase();
  const command = event.ctrlKey || event.metaKey;
  if (command && ['z', 'y', 'd', 's'].includes(key)) {
    event.preventDefault();
    const action = key === 'z' ? (event.shiftKey ? 'redo' : 'undo') : { y: 'redo', d: 'duplicate', s: 'save' }[key];
    actionHandlers[action]();
  } else if (!command && !event.altKey) {
    if (key === 'escape') setTool('select');
    if (key === 'v') setTool('select');
    if (key === 'h') setTool('pan');
    if (key === 'delete' || key === 'backspace') { event.preventDefault(); deleteSelected(); }
    if (key === 'f2') { event.preventDefault(); actionHandlers['rename-node'](); }
    if (key === ' ' && !event.target.closest('button, [role=button], [role=switch]')) {
      event.preventDefault();
      space = true;
      board.classList.add('panning');
    }
  }
});
function releaseSpace() {
  space = false;
  board.classList.toggle('panning', tool === 'pan');
}
document.addEventListener('keyup', event => { if (event.key === ' ') releaseSpace(); });
window.addEventListener('blur', releaseSpace);

const initial = canvas.getBoundingClientRect();
size = { width: Math.max(1, initial.width), height: Math.max(1, initial.height) };
refresh(false, true);
byId('storage-status').textContent = storageMessage;
if (!storageProblem) persist();
try {
  if (!localStorage.getItem(GUIDE_KEY)) startGuide();
} catch {
  startGuide();
}

new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect;
  if (!width || !height || (width === size.width && height === size.height)) return;
  const mobileChange = (size.width < 500) !== (width < 500);
  view.x += (width - size.width) / 2;
  view.y += (height - size.height) / 2;
  size = { width, height };
  if (mobileChange) calculateFit();
  renderScene();
  renderTools();
}).observe(canvas);
