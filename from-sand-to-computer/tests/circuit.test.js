import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connect, decodeCircuit, emptyCircuit, part } from '../src/model.js';
import { compile, evaluate, propagation, truthTable } from '../src/simulator.js';
import { checkTask, starter, TASKS } from '../src/tasks.js';
import { listSaves, readDraft, removeSnapshot, saveSnapshot, writeDraft } from '../src/storage.js';

function edge(id, from, to, pin = 'A') {
  return { id, from: { id: from, pin: 'OUT' }, to: { id: to, pin } };
}

function gateCircuit(type) {
  const circuit = emptyCircuit(type);
  circuit.nodes.push(part('switch', 'A', 0, 0, 0, 'a'), part(type, type, 160, 0, 0, 'g'), part('led', 'Y', 360, 0, 0, 'y'));
  circuit.wires.push(edge('ag', 'a', 'g'), edge('gy', 'g', 'y', 'IN'));
  if (type !== 'not') {
    circuit.nodes.splice(1, 0, part('switch', 'B', 0, 140, 0, 'b'));
    circuit.wires.push(edge('bg', 'b', 'g', 'B'));
  }
  return circuit;
}

for (const [type, expected] of Object.entries({
  and: [0, 0, 0, 1], or: [0, 1, 1, 1], not: [1, 0],
  nand: [1, 1, 1, 0], nor: [1, 0, 0, 0], xor: [0, 1, 1, 0],
})) {
  test(type.toUpperCase() + ' simulates every input through a wired LED', () => {
    const compiled = compile(gateCircuit(type));
    assert.deepEqual(truthTable(compiled).map(row => row.values[0]), expected);
  });
}

test('a switch change updates the displayed LED and yields three propagation layers', () => {
  const circuit = starter('and', true);
  const compiled = compile(circuit);
  const before = evaluate(compiled);
  const after = evaluate(compiled, new Map([['b', 1]]));
  assert.equal(before.values.get('y'), 0);
  assert.equal(after.values.get('y'), 1);
  assert.deepEqual(propagation(compiled, before, after).map(step => [step.id, step.level]), [['b', 0], ['gate', 1], ['y', 2]]);
  assert.equal(evaluate(compiled).values.get('y'), 0);
});

test('unwired inputs remain unknown unless a controlling value determines the output', () => {
  const circuit = gateCircuit('and');
  circuit.wires.pop();
  const compiled = compile(circuit);
  const low = evaluate(compiled);
  assert.equal(low.readInput('g', 'B'), 'X');
  assert.equal(low.values.get('y'), 0);
  assert.equal(evaluate(compiled, new Map([['a', 1]])).values.get('y'), 'X');
  assert.equal(evaluate(compile(starter('half'))).values.get('sum'), 'X');
});

test('output fan-out works, one input cannot have two drivers, and pins are directional', () => {
  const circuit = gateCircuit('and');
  circuit.nodes.push(part('led', 'Y2', 360, 160, 0, 'y2'));
  const fanout = connect(circuit, { id: 'g', pin: 'OUT' }, { id: 'y2', pin: 'IN' });
  assert.ok(fanout.wire);
  circuit.wires.push(fanout.wire);
  assert.ok(connect(circuit, { id: 'a', pin: 'OUT' }, { id: 'y', pin: 'IN' }).error);
  assert.ok(connect(circuit, { id: 'y', pin: 'IN' }, { id: 'g', pin: 'A' }).error);
  const lastRow = truthTable(compile(circuit)).at(-1);
  assert.deepEqual(lastRow.values, [1, 1]);
});

test('loop creation is blocked and imported loop members are detected precisely', () => {
  const circuit = emptyCircuit();
  circuit.nodes.push(
    part('or', 'A', 0, 0, 0, 'a'), part('not', 'B', 100, 0, 0, 'b'),
    part('or', 'C', 200, 0, 0, 'c'), part('led', 'Y', 350, 0, 0, 'y'),
    part('switch', 'A2', 0, 140, 1, 'a2'), part('led', 'Y2', 180, 140, 0, 'y2'),
  );
  circuit.wires.push(edge('ac', 'a', 'c'), edge('ab', 'a', 'b'), edge('bc', 'b', 'c', 'B'), edge('cy', 'c', 'y', 'IN'), edge('a2y2', 'a2', 'y2', 'IN'));
  assert.match(connect(circuit, { id: 'c', pin: 'OUT' }, { id: 'a', pin: 'A' }).error, /回路/);
  circuit.wires.splice(1, 0, edge('ca', 'c', 'a'));
  const graph = compile(decodeCircuit(JSON.stringify(circuit)));
  assert.deepEqual([...graph.cycles].sort(), ['a', 'b', 'c']);
  assert.deepEqual([...graph.blocked].sort(), ['a', 'b', 'c', 'y']);
  assert.equal(evaluate(graph).values.get('y'), 'X');
  assert.equal(evaluate(graph).values.get('y2'), 1);
});

test('half-adder checks all four rows and reports the first incorrect output', () => {
  const circuit = starter('half');
  const incomplete = checkTask(compile(circuit), TASKS.half);
  assert.match(incomplete.message, /SUM 仍是 X/);
  assert.equal(incomplete.rows.length, 4);
  circuit.nodes.push(part('xor', 'XOR', 260, 100, 0, 'xor'), part('and', 'AND', 260, 260, 0, 'and'));
  circuit.wires.push(edge('ax', 'a', 'xor'), edge('bx', 'b', 'xor', 'B'), edge('aa', 'a', 'and'), edge('ba', 'b', 'and', 'B'),
    edge('xs', 'xor', 'sum', 'IN'), edge('ac', 'and', 'carry', 'IN'));
  assert.deepEqual(checkTask(compile(circuit), TASKS.half).rows.map(row => row.values), [[0, 0], [1, 0], [1, 0], [0, 1]]);
  assert.equal(checkTask(compile(circuit), TASKS.half).passed, true);
  circuit.wires.at(-1).from.id = 'xor';
  assert.equal(checkTask(compile(circuit), TASKS.half).passed, false);
});

test('truth-table enumeration stops beyond eight independent inputs without stopping simulation', () => {
  const circuit = starter('and', true);
  for (let i = 3; i <= 9; i++) circuit.nodes.push(part('switch', 'S' + i, 0, 0, 0, 's' + i));
  const graph = compile(circuit);
  assert.equal(truthTable(graph), null);
  assert.equal(evaluate(graph).values.get('y'), 0);
});

test('JSON preserves wire identities, coordinates, logic values and active challenge', () => {
  const circuit = starter('and', true);
  assert.deepEqual(decodeCircuit(JSON.stringify(circuit)), circuit);
  const invalid = structuredClone(circuit);
  invalid.wires.push(edge('duplicate-driver', 'b', 'gate'));
  assert.throws(() => decodeCircuit(invalid), /多个输出/);
  assert.throws(() => decodeCircuit({ ...circuit, version: 99 }), /v1 JSON/);
});

test('draft and named snapshot can be restored independently', () => {
  const items = new Map();
  const storage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
  const circuit = starter('and', true);
  assert.equal(readDraft(storage), null);
  writeDraft(storage, circuit);
  const entry = saveSnapshot(storage, circuit, '我的 AND');
  circuit.nodes[0].value = 0;
  writeDraft(storage, circuit);
  assert.equal(readDraft(storage).nodes[0].value, 0);
  assert.equal(listSaves(storage)[0].circuit.nodes[0].value, 1);
  assert.equal(listSaves(storage)[0].circuit.name, '我的 AND');
  removeSnapshot(storage, entry.id);
  assert.deepEqual(listSaves(storage), []);
});
