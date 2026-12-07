import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector2, Vector3 } from 'three'
import { makeCamera } from '../src/camera.js'
import { levels } from '../src/level.js'

test('pinch zoom follows the midpoint and picking still hits that same world point', () => {
  const view = makeCamera(true)
  view.setLevel(levels[0].camera)
  view.resize(390, 844)
  const original = new Vector2(-0.2, 0.4)
  const shifted = new Vector2(-0.4, 0.2)
  const sample = new Vector3(original.x, original.y, 0).unproject(view.camera)
  const ray = new Raycaster()

  view.adjustZoom(2, 0.4, 0.3, 0.3, 0.4)
  assert.equal(view.zoom, 2)
  ray.setFromCamera(shifted, view.camera)
  assert.ok(ray.ray.distanceToPoint(sample) < 1e-9)

  view.adjustZoom(1, 0.3, 0.4, 0.4, 0.55)
  ray.setFromCamera(new Vector2(-0.2, -0.1), view.camera)
  assert.ok(ray.ray.distanceToPoint(sample) < 1e-9)
})

test('zoom is bounded and fitting restores the entire room', () => {
  const view = makeCamera(true)
  view.setLevel(levels[0].camera)
  view.resize(320, 650)
  const fit = view.camera.projectionMatrix.clone()
  view.adjustZoom(20, 0.1, 0.9)
  assert.equal(view.zoom, 3)
  view.adjustZoom(1, 0, 0, 10, 10)
  assert.equal(view.zoom, 3)
  view.resetZoom()
  assert.equal(view.zoom, 1)
  assert.ok(fit.equals(view.camera.projectionMatrix))
})
