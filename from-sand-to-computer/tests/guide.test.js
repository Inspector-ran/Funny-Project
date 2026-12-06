import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE_STEPS, nextGuideStep } from '../src/guide.js';
import { connect } from '../src/model.js';
import { compile, evaluate } from '../src/simulator.js';
import { starter } from '../src/tasks.js';

test('beginner lesson advances from prediction to a verified real circuit', () => {
  const circuit = starter('and', true);
  let step = nextGuideStep('predict', 'unsure');
  assert.equal(step, 'toggle');
  circuit.nodes.find(node => node.id === 'b').value = 1;
  step = nextGuideStep(step, 'b', evaluate(compile(circuit)).values.get('y'));
  assert.equal(step, 'observe');
  step = nextGuideStep(step, 'practice');
  circuit.wires = circuit.wires.filter(wire => wire.to.id !== 'y');
  assert.equal(evaluate(compile(circuit)).values.get('y'), 'X');
  step = nextGuideStep(step, 'gate-OUT');
  assert.equal(step, 'sink');
  assert.equal(nextGuideStep(step, 'y-IN', 'X'), 'sink');
  circuit.wires.push(connect(circuit, { id: 'gate', pin: 'OUT' }, { id: 'y', pin: 'IN' }).wire);
  step = nextGuideStep(step, 'y-IN', evaluate(compile(circuit)).values.get('y'));
  assert.equal(step, 'connected');
  step = nextGuideStep(step, 'compare');
  circuit.nodes.find(node => node.id === 'b').value = 0;
  step = nextGuideStep(step, 'b', evaluate(compile(circuit)).values.get('y'));
  assert.equal(step, 'done');
});

test('wrong controls cannot skip guide steps', () => {
  assert.equal(nextGuideStep('predict', 'finish'), 'predict');
  assert.equal(nextGuideStep('toggle', 'a', 1), 'toggle');
  assert.equal(nextGuideStep('source', 'y-IN', 1), 'source');
  assert.equal(nextGuideStep('compare', 'b', 1), 'compare');
  assert.equal(GUIDE_STEPS.done.section, 4);
});
