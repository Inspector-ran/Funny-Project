export const PARTS = Object.freeze({
  switch: { name: '开关', inputs: [], output: true, prefix: 'IN' },
  led: { name: 'LED', inputs: ['IN'], output: false, prefix: 'OUT' },
  and: { name: 'AND', inputs: ['A', 'B'], output: true, prefix: 'AND', rule: '两路都是 1 时输出 1。' },
  or: { name: 'OR', inputs: ['A', 'B'], output: true, prefix: 'OR', rule: '至少一路是 1 时输出 1。' },
  not: { name: 'NOT', inputs: ['A'], output: true, prefix: 'NOT', rule: '将 0 变成 1，将 1 变成 0。' },
  nand: { name: 'NAND', inputs: ['A', 'B'], output: true, prefix: 'NAND', rule: '只有两路都是 1 时输出 0。' },
  nor: { name: 'NOR', inputs: ['A', 'B'], output: true, prefix: 'NOR', rule: '只有两路都是 0 时输出 1。' },
  xor: { name: 'XOR', inputs: ['A', 'B'], output: true, prefix: 'XOR', rule: '两路电平不同时输出 1。' },
});
export const TASK_IDS = ['and', 'half'];
export const LIMIT = 250;
export const pinKey = (id, pin) => id + ':' + pin;
export const samePin = (first, second) => Boolean(first && second && first.id === second.id && first.pin === second.pin);
export const newId = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

export function emptyCircuit(name = '未命名电路', task = null) {
  return { version: 1, name, task, nodes: [], wires: [] };
}

export function part(type, label, x, y, value = 0, id = newId()) {
  return { id, type, label, x, y, ...(type === 'switch' ? { value } : {}) };
}

export function endpoints(nodes, from, to) {
  return nodes.get(from.id) && nodes.get(to.id) &&
    PARTS[nodes.get(from.id).type].output && from.pin === 'OUT' &&
    PARTS[nodes.get(to.id).type].inputs.includes(to.pin);
}

export function decodeCircuit(value) {
  if (typeof value === 'string') value = JSON.parse(value);
  const name = value?.name;
  if (value?.version !== 1 || typeof name !== 'string' || !name.trim() || name.length > 72 ||
      !Array.isArray(value.nodes) || !Array.isArray(value.wires) ||
      value.nodes.length > LIMIT || value.wires.length > LIMIT * 2 ||
      (value.task != null && !TASK_IDS.includes(value.task))) {
    throw new Error('无法读取此工程。请选择由本实验室导出的 v1 JSON 文件。');
  }
  const circuit = emptyCircuit(name.trim(), value.task ?? null);
  const nodes = new Map();
  const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,72}$/.test(id);
  for (const n of value.nodes) {
    if (!n || !validId(n.id) || nodes.has(n.id) || !Object.hasOwn(PARTS, n.type) ||
        typeof n.label !== 'string' || !n.label.trim() || n.label.length > 24 ||
        ![n.x, n.y].every(point => Number.isFinite(point) && Math.abs(point) <= 50000) ||
        (n.type === 'switch' && ![0, 1].includes(n.value))) {
      throw new Error('工程中有不支持或重复的元件。');
    }
    const cleaned = part(n.type, n.label.trim(), n.x, n.y, n.value, n.id);
    nodes.set(n.id, cleaned);
    circuit.nodes.push(cleaned);
  }
  const wireIds = new Set();
  const driven = new Set();
  for (const wire of value.wires) {
    if (!wire || !validId(wire.id) || wireIds.has(wire.id) || !wire.from || !wire.to ||
        !endpoints(nodes, wire.from, wire.to) || driven.has(pinKey(wire.to.id, wire.to.pin))) {
      throw new Error('工程中有无效导线，或同一个输入接了多个输出。');
    }
    wireIds.add(wire.id);
    driven.add(pinKey(wire.to.id, wire.to.pin));
    circuit.wires.push({ id: wire.id, from: { id: wire.from.id, pin: 'OUT' }, to: { id: wire.to.id, pin: wire.to.pin } });
  }
  return circuit;
}

export function connect(circuit, from, to) {
  const nodes = new Map(circuit.nodes.map(node => [node.id, node]));
  if (!endpoints(nodes, from, to)) return { error: '请连接一个输出引脚和一个输入引脚。' };
  if (circuit.wires.some(w => w.to.id === to.id && w.to.pin === to.pin)) {
    return { error: '这个输入已有导线。先删除原来的导线，再连接。' };
  }
  const downstream = new Map();
  for (const wire of circuit.wires) {
    if (!downstream.has(wire.from.id)) downstream.set(wire.from.id, []);
    downstream.get(wire.from.id).push(wire.to.id);
  }
  const pending = [to.id];
  const seen = new Set();
  while (pending.length) {
    const next = pending.pop();
    if (next === from.id) return { error: '这根线会形成组合逻辑回路，连接已取消。' };
    if (seen.has(next)) continue;
    seen.add(next);
    pending.push(...(downstream.get(next) ?? []));
  }
  return { wire: { id: newId(), from, to } };
}

export function planConnection(circuit, from, to) {
  const existing = circuit.wires.find(wire => samePin(wire.to, to));
  if (existing && samePin(existing.from, from)) return { existing };
  const base = existing ? { ...circuit, wires: circuit.wires.filter(wire => wire !== existing) } : circuit;
  const planned = connect(base, from, to);
  return planned.error ? planned : { wires: [...base.wires, planned.wire], wire: planned.wire, replaced: existing };
}
