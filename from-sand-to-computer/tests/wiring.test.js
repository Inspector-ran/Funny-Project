import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestPin, pinPoint } from '../src/graphics.js';
import { planConnection } from '../src/model.js';
import { starter } from '../src/tasks.js';
import { compile, evaluate } from '../src/simulator.js';

test('pin hit testing keeps the same screen radius at phone zoom', () => {
  const { nodes } = starter('and', true);
  const y = nodes.find(node => node.id === 'y');
  const anchor = pinPoint(y, 'IN');
  for (const scale of [.54, 1.26]) {
    assert.deepEqual(nearestPin(nodes, { ...anchor, x: anchor.x - 19 / scale }, scale, 22), { id: 'y', pin: 'IN' });
    assert.equal(nearestPin([y], { ...anchor, x: anchor.x - 23 / scale }, scale, 22), null);
  }
});

test('close input pins are selected by distance and guided taps can restrict the candidate', () => {
  const { nodes } = starter('and', true);
  const gate = nodes.find(node => node.id === 'gate');
  const anchor = pinPoint(gate, 'B');
  assert.deepEqual(nearestPin(nodes, anchor, .54, 22), { id: 'gate', pin: 'B' });
  assert.deepEqual(nearestPin(nodes, anchor, .54, 22, { id: 'gate', pin: 'A' }), { id: 'gate', pin: 'A' });
});

test('rewiring plans a single atomic change and recognizes an existing connection', () => {
  const circuit = starter('and', true);
  const from = { id: 'a', pin: 'OUT' };
  const to = { id: 'y', pin: 'IN' };
  const plan = planConnection(circuit, from, to);
  assert.equal(plan.replaced.id, 'wire-y');
  assert.equal(circuit.wires.find(wire => wire.to.id === 'y').from.id, 'gate');
  assert.equal(plan.wires.length, circuit.wires.length);
  assert.equal(evaluate(compile({ ...circuit, wires: plan.wires })).values.get('y'), 1);
  assert.equal(planConnection(circuit, { id: 'gate', pin: 'OUT' }, to).existing.id, 'wire-y');
});

test('a replacement that introduces feedback is rejected and the existing wire survives', () => {
  const circuit = starter('and', true);
  const planned = planConnection(circuit, { id: 'gate', pin: 'OUT' }, { id: 'gate', pin: 'A' });
  assert.match(planned.error, /回路/);
  assert.equal(circuit.wires.find(wire => wire.to.pin === 'A').from.id, 'a');
});
