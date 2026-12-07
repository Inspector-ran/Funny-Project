import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { makeCamera } from '../src/camera.js'
import { activeSeams, findRoute, levels, pairedNode, projectionGap, surfaceUp, VIEW_ANGLE, VIEW_PITCH } from '../src/level.js'

function view(level, yaw = level.camera.yaw, pitch = level.camera.pitch) {
  const rig = makeCamera(false)
  rig.setLevel({ ...level.camera, yaw, pitch })
  return rig
}

test('the doors sit far apart in 3D but coincide in the actual orthographic projection', () => {
  const level = levels[0]
  const { point: a } = level.nodes.a, { point: b } = level.nodes.b
  assert.ok(a.distanceTo(b) > 4)
  const { camera } = view(level, VIEW_ANGLE)
  assert.ok(projectionGap(a, b, camera) < 1e-10)
  for (const height of [0, 0.85, 1.7]) {
    const before = a.clone().add(new Vector3(0, height, 0)).project(camera)
    const after = b.clone().add(new Vector3(0, height, 0)).project(camera)
    assert.ok(Math.hypot(before.x-after.x, before.y-after.y) < 1e-10)
    assert.notEqual(before.z, after.z)
  }
})

test('level one connects only at an aligned view, and turning away breaks the edge again', () => {
  const level = levels[0]
  const rig = view(level)
  assert.equal(findRoute(level, 'start', 'exit', activeSeams(level, rig.camera)), null)
  rig.turn(1)
  rig.turn(1)
  rig.update(1)
  assert.deepEqual(findRoute(level, 'start', 'exit', activeSeams(level, rig.camera)),
    ['stair', 'a', 'b', 'turn', 'exit'])
  rig.turn(-1)
  rig.update(1)
  assert.equal(findRoute(level, 'start', 'exit', activeSeams(level, rig.camera)), null)
  assert.equal(activeSeams(level, view(level, VIEW_ANGLE, VIEW_PITCH + 0.1).camera).length, 0)
})

test('one changes gravity only at the matching corner between physical surfaces', () => {
  const level = levels[1]
  assert.equal(pairedNode(level.hinges, 'start'), null)
  assert.equal(findRoute(level, 'start', 'wallMiddle'), null)
  assert.equal(findRoute(level, 'start', 'exit'), null)
  assert.deepEqual(findRoute(level, 'start', 'floorHinge'), ['floorHinge'])
  assert.deepEqual(findRoute(level, 'wallFoot', 'wallHinge'), ['wallMiddle', 'innerTurn', 'wallHinge'])
  assert.deepEqual(findRoute(level, 'ceilingFoot', 'exit'), ['exit'])
  for (const [a,b] of level.hinges) {
    assert.equal(pairedNode(level.hinges, a), b)
    assert.equal(pairedNode(level.hinges, b), a)
    assert.deepEqual(level.nodes[a].point, level.nodes[b].point)
    assert.equal(surfaceUp[level.nodes[a].surface].dot(surfaceUp[level.nodes[b].surface]), 0)
  }
})

test('the third level must be crossed in two separate views', () => {
  const level = levels[2]
  const blue = activeSeams(level, view(level, VIEW_ANGLE).camera)
  const pink = activeSeams(level, view(level, -VIEW_ANGLE).camera)
  assert.deepEqual(blue.map(({end})=>end), [['a','b']])
  assert.deepEqual(pink.map(({end})=>end), [['c','d']])
  assert.equal(findRoute(level, 'start', 'exit', blue), null)
  assert.equal(findRoute(level, 'start', 'exit', pink), null)
  assert.deepEqual(findRoute(level, 'start', 'c', blue), ['a','b','midTurn','c'])
  assert.deepEqual(findRoute(level, 'c', 'exit', pink), ['d','bend','exit'])
})

test('door connectivity is unchanged at mobile and desktop viewport aspect ratios', () => {
  const level = levels[2]
  const rig = view(level, -VIEW_ANGLE)
  for (const [w,h] of [[390,844],[844,390],[1366,936]]) {
    rig.resize(w,h)
    assert.deepEqual(activeSeams(level, rig.camera).map(({end})=>end), [['c','d']])
  }
})

test('the fourth level requires a wall crossing before the ceiling hinge', () => {
  const level = levels[3]
  assert.equal(findRoute(level, 'start','wallHinge'), null)
  assert.deepEqual(findRoute(level,'start','floorHinge'),['floorHinge'])
  assert.equal(pairedNode(level.hinges,'floorHinge'),'wallFoot')
  assert.equal(findRoute(level,'wallFoot','wallHinge'),null)
  const linked = activeSeams(level,view(level,-VIEW_ANGLE,VIEW_PITCH).camera)
  assert.deepEqual(findRoute(level,'wallFoot','wallHinge',linked),['lower','a','b','turn','wallHinge'])
  assert.equal(pairedNode(level.hinges,'wallHinge'),'ceilingFoot')
  assert.deepEqual(findRoute(level,'ceilingFoot','exit'),['exit'])
})

test('the last two levels activate exactly one distinct crossing at each intended view', () => {
  for (const level of levels.slice(4)) {
    for (const seam of level.seams) {
      const rig = view(level,seam.yaw,seam.pitch ?? VIEW_PITCH)
      assert.deepEqual(activeSeams(level,rig.camera),[seam])
      const [a,b] = seam.end
      assert.equal(level.nodes[a].surface,level.nodes[b].surface)
      assert.deepEqual(findRoute(level,a,b,[seam]),[b])
      assert.equal(findRoute(level,a,b),null)
    }
  }
  const observatory = levels[4]
  assert.deepEqual(findRoute(observatory,'start','c',[observatory.seams[0]]),['stairFoot','stairTop','a','b','mid','c'])
  assert.deepEqual(findRoute(observatory,'c','e',[observatory.seams[1]]),['d','upperTurn','e'])
  assert.deepEqual(findRoute(observatory,'e','exit',[observatory.seams[2]]),['f','highTurn','exit'])
  const dome = levels[5]
  assert.deepEqual(findRoute(dome,'ceilingFoot','c',[dome.seams[0]]),['a','b','turn','c'])
  assert.deepEqual(findRoute(dome,'c','exit',[dome.seams[1]]),['d','highTurn','exit'])
  assert.equal(activeSeams(dome,view(dome,VIEW_ANGLE,VIEW_PITCH).camera).length,0)
})
