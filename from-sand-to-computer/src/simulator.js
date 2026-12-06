import { PARTS, pinKey } from './model.js';

export const UNKNOWN = 'X';

const invert = value => value === UNKNOWN ? UNKNOWN : 1 - value;
const both = (a, b) => a === 0 || b === 0 ? 0 : a === 1 && b === 1 ? 1 : UNKNOWN;
const either = (a, b) => a === 1 || b === 1 ? 1 : a === 0 && b === 0 ? 0 : UNKNOWN;

export const GATES = {
  and: both,
  or: either,
  not: invert,
  nand: (a, b) => invert(both(a, b)),
  nor: (a, b) => invert(either(a, b)),
  xor: (a, b) => a === UNKNOWN || b === UNKNOWN ? UNKNOWN : a ^ b,
};

function cycleMembers(blocked, outgoing) {
  const members = new Set();
  for (const start of blocked) {
    const queue = outgoing.get(start).map(wire => wire.to.id);
    const seen = new Set();
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      if (id === start) {
        members.add(start);
        break;
      }
      if (seen.has(id) || !blocked.has(id)) continue;
      seen.add(id);
      queue.push(...outgoing.get(id).map(wire => wire.to.id));
    }
  }
  return members;
}

export function compile(circuit) {
  const nodes = new Map(circuit.nodes.map(node => [node.id, node]));
  const incoming = new Map();
  const outgoing = new Map(circuit.nodes.map(node => [node.id, []]));
  const indegree = new Map(circuit.nodes.map(node => [node.id, 0]));
  for (const wire of circuit.wires) {
    incoming.set(pinKey(wire.to.id, wire.to.pin), wire);
    outgoing.get(wire.from.id).push(wire);
    indegree.set(wire.to.id, indegree.get(wire.to.id) + 1);
  }
  const order = [...indegree].filter(([, count]) => count === 0).map(([id]) => id);
  for (let i = 0; i < order.length; i++) {
    for (const wire of outgoing.get(order[i])) {
      const to = wire.to.id;
      const count = indegree.get(to) - 1;
      indegree.set(to, count);
      if (!count) order.push(to);
    }
  }
  const blocked = new Set([...indegree].filter(([, count]) => count > 0).map(([id]) => id));
  return {
    nodes, incoming, outgoing, order, blocked, cycles: cycleMembers(blocked, outgoing),
    inputs: circuit.nodes.filter(node => node.type === 'switch'),
    outputs: circuit.nodes.filter(node => node.type === 'led'),
  };
}

export function evaluate(graph, overrides = new Map()) {
  const values = new Map();
  const readInput = (id, pin) => {
    const wire = graph.incoming.get(pinKey(id, pin));
    return wire ? values.get(wire.from.id) ?? UNKNOWN : UNKNOWN;
  };
  for (const id of graph.order) {
    const node = graph.nodes.get(id);
    const args = PARTS[node.type].inputs.map(pin => readInput(id, pin));
    const value = node.type === 'switch' ? overrides.get(id) ?? node.value
      : node.type === 'led' ? args[0] : GATES[node.type](...args);
    values.set(id, value);
  }
  for (const id of graph.blocked) values.set(id, UNKNOWN);
  return { values, readInput };
}

export function truthTable(graph, inputs = graph.inputs, outputs = graph.outputs, maxInputs = 8) {
  if (!inputs.length || !outputs.length || inputs.length > maxInputs) return null;
  return Array.from({ length: 2 ** inputs.length }, (_, index) => {
    const bits = inputs.map((_, i) => (index >> (inputs.length - i - 1)) & 1);
    const result = evaluate(graph, new Map(inputs.map((node, i) => [node.id, bits[i]])));
    return { bits, values: outputs.map(node => result.values.get(node.id)) };
  });
}

export function propagation(graph, before, after) {
  const levels = new Map();
  const waves = [];
  for (const id of graph.order) {
    const oldValue = before.values.get(id);
    const newValue = after.values.get(id);
    if (oldValue === newValue) continue;
    const sources = PARTS[graph.nodes.get(id).type].inputs
      .map(pin => graph.incoming.get(pinKey(id, pin))?.from.id)
      .filter(source => levels.has(source));
    const level = sources.length ? Math.max(...sources.map(source => levels.get(source))) + 1 : 0;
    levels.set(id, level);
    waves.push({ id, level, oldValue, newValue });
  }
  return waves.sort((first, second) => first.level - second.level);
}
