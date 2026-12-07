import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Raycaster, Scene, Vector3 } from 'three'
import { makeCamera } from '../src/camera.js'
import { levels, VIEW_PITCH } from '../src/level.js'
import { makeWorld } from '../src/world.js'

const level = levels[4]

function observatory() {
  const scene = new Scene()
  const world = makeWorld(scene, level, 4)
  scene.updateMatrixWorld(true)
  return { world, architecture: scene.children[0] }
}

test('observatory stonework leaves all archways and ordinary walking routes clear', () => {
  const { world, architecture } = observatory()
  const masonry = world.pickMeshes
    .filter(mesh => mesh.parent === architecture)
    .map(mesh => new Box3().setFromObject(mesh))
  const assertClear = (point, halfWidth, halfDepth, foot, head, label) => {
    const area = new Box3(
      new Vector3(point.x - halfWidth, point.y + foot, point.z - halfDepth),
      new Vector3(point.x + halfWidth, point.y + head, point.z + halfDepth),
    )
    assert.ok(masonry.every(piece => !piece.intersectsBox(area)), label)
  }

  for (const { end, turn } of [...level.seams, { end: ['exit'], turn: level.exitTurn }]) {
    const facesX = Math.abs(Math.sin(turn)) > 0.5
    for (const id of end) {
      assertClear(level.nodes[id].point, facesX ? .23 : .72, facesX ? .72 : .23, .08, 1.98,
        `masonry obstructs gate ${id}`)
    }
  }

  for (const [a, b] of level.paths) {
    const from = level.nodes[a].point, to = level.nodes[b].point
    const samples = Math.ceil(from.distanceTo(to) * 20)
    for (let step = 0; step <= samples; step++) {
      assertClear(from.clone().lerp(to, step / samples), .25, .25, .24, .99,
        `masonry obstructs ${a}–${b} at sample ${step}`)
    }
  }
  world.dispose()
})

test('each puzzle view exposes its combined doorway and the next gate', () => {
  const { world } = observatory()
  const rig = makeCamera(true)
  const ray = new Raycaster()
  for (const [index, seam] of level.seams.entries()) {
    rig.setLevel({ ...level.camera, yaw: seam.yaw, pitch: VIEW_PITCH })
    rig.resize(1036, 982)
    const next = level.seams[index + 1] ?? { end: ['exit'], turn: level.exitTurn }
    for (const [id, angle] of [[seam.end[1], seam.turn], [next.end[0], next.turn]]) {
      const spot = level.nodes[id].point
      for (const height of [.30, .62, .93, 1.24, 1.40]) {
        for (const offset of [-.25, 0, .25]) {
          const projected = spot.clone().add(new Vector3(Math.cos(angle) * offset, height,
            -Math.sin(angle) * offset)).project(rig.camera)
          ray.setFromCamera(projected, rig.camera)
          assert.equal(ray.intersectObjects(world.pickMeshes)[0]?.object.userData.target, id,
            `doorway ${id} is occluded in view ${index + 1}`)
        }
      }
    }
  }
  world.dispose()
})
