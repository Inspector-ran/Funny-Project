import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Mesh, MeshStandardMaterial, Scene, Vector3 } from 'three'
import { makeCamera } from '../src/camera.js'
import { generateEndless } from '../src/endless.js'
import { activeSeams } from '../src/level.js'
import { makeSeamVisibility } from '../src/seam-visibility.js'
import { makeWorld } from '../src/world.js'

test('a slab between two aligned doors blocks the sightline even if the front door is visible', () => {
  const level = generateEndless(12345,2)
  const scene = new Scene()
  const world = makeWorld(scene,level,level.theme)
  const seam = level.seams[0]
  const rig = makeCamera(true)
  rig.setLevel({ ...level.camera, yaw: seam.yaw, pitch: seam.pitch })
  rig.resize(1032,982)
  scene.updateMatrixWorld(true)
  assert.ok(activeSeams(level,rig.camera).includes(seam))
  assert.equal(makeSeamVisibility(level,world)(seam,rig.camera), true)

  rig.adjustZoom(3, 0, 1, 1, 0)
  assert.ok(activeSeams(level,rig.camera).includes(seam))
  assert.equal(makeSeamVisibility(level,world)(seam,rig.camera), false)
  assert.equal(makeSeamVisibility(level,world, { requireInFrame: false })(seam,rig.camera), true)

  const [a,b] = seam.end.map(id => level.nodes[id].point)
  const slab = new Mesh(new BoxGeometry(2.4,.32,2.4),new MeshStandardMaterial())
  slab.position.copy(a).lerp(b, .52).add(new Vector3(0,.65,0))
  slab.castShadow = true
  scene.add(slab)
  world.pickMeshes.push(slab)
  scene.updateMatrixWorld(true)
  assert.ok(activeSeams(level,rig.camera).includes(seam))
  assert.equal(makeSeamVisibility(level,world, { requireInFrame: false })(seam,rig.camera), false)
  world.dispose()
  slab.geometry.dispose()
  slab.material.dispose()
})

test('endless floor rooms stay above their slabs, while inverted rooms still allow looking from below', () => {
  const rig = makeCamera(true)
  for (const [stage, below] of [[2,false],[3,true]]) {
    const level = generateEndless(12345,stage)
    rig.setLevel(level.camera)
    rig.drag(0,-600)
    rig.update(1)
    assert.equal(rig.camera.position.y < level.camera.focus[1],below)
  }
})
