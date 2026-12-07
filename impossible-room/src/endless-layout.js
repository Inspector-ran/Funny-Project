import { Box3, Raycaster, Scene, Vector3 } from 'three'
import { makeCamera } from './camera.js'
import { activeSeams, neighbors, surfaceUp, VIEW_ANGLE, VIEW_PITCH } from './level.js'
import { makeWorld } from './world.js'
import { makeSeamVisibility } from './seam-visibility.js'

const upright = new Vector3(0, 1, 0)
const viewCount = 8

function camerasFor(level) {
  const rig = makeCamera(true)
  return Array.from({ length: viewCount }, (_, index) => {
    const yaw = index * VIEW_ANGLE
    rig.setLevel({ ...level.camera, yaw, pitch: level.camera.stepPitch ?? VIEW_PITCH })
    rig.resize(960, 880)
    return rig.camera.clone()
  })
}

// Search the same discrete views exposed by the game's rotation buttons.
export function solveEndless(level, active = camerasFor(level).map(camera => activeSeams(level, camera))) {
  const links = new Map()
  for (const [a, b] of level.hinges ?? []) {
    links.set(a, b)
    links.set(b, a)
  }
  const queue = [{ node: 'start', view: 0, changes: 0 }]
  const costs = new Map([['start:0', 0]])
  let solution = Infinity
  for (let i = 0; i < queue.length; i++) {
    const { node, view, changes } = queue[i]
    if (changes !== costs.get(`${node}:${view}`)) continue
    if (node === 'exit') solution = Math.min(solution, changes)
    function tryState(next, angle, addedCost) {
      const key = `${next}:${angle}`
      const cost = changes + addedCost
      if (cost >= (costs.get(key) ?? Infinity)) return
      costs.set(key, cost)
      queue.push({ node: next, view: angle, changes: cost })
    }
    for (const next of neighbors(level, node)) tryState(next, view, 0)
    for (const { end: [a, b] } of active[view]) {
      if (node === a || node === b) tryState(node === a ? b : a, view, 1)
    }
    if (links.has(node)) tryState(links.get(node), view, 1)
    tryState(node, (view + 1) % viewCount, 0)
    tryState(node, (view + viewCount - 1) % viewCount, 0)
  }
  return solution
}

function clearance(point, normal, radius, bottom, top) {
  const start = point.clone().addScaledVector(normal, bottom)
  const end = point.clone().addScaledVector(normal, top)
  const cross = new Vector3(1 - Math.abs(normal.x), 1 - Math.abs(normal.y), 1 - Math.abs(normal.z)).multiplyScalar(radius)
  return new Box3(start.clone().min(end).sub(cross), start.clone().max(end).add(cross))
}

export function inspectEndless(level) {
  const cameras = camerasFor(level)

  const scene = new Scene()
  const world = makeWorld(scene, level, level.theme)
  scene.updateMatrixWorld(true)
  const structure = scene.children[0]
  const solid = world.pickMeshes
    .filter(mesh => mesh.parent === structure && mesh.castShadow)
    .map(mesh => new Box3().setFromObject(mesh))
  const blocked = region => solid.some(box => box.intersectsBox(region))
  const hingePoints = (level.hinges ?? []).map(([id]) => level.nodes[id].point)
  const ray = new Raycaster()
  const clear = makeSeamVisibility(level, world)
  const approach = makeCamera(true)

  function readableApproach(seam) {
    const pitch = seam.pitch ?? VIEW_PITCH
    return [-1,1].some(side => [.12,.23,.35].every((gap,index) => {
      approach.setLevel({ ...level.camera, yaw: seam.yaw + side*gap, pitch })
      approach.resize(960,880)
      return clear(seam, approach.camera, index === 2)
    }))
  }

  function clickVisible(point, targets, camera) {
    const p = point.clone().project(camera)
    if (Math.abs(p.x) > .98 || Math.abs(p.y) > .98) return false
    ray.setFromCamera(p, camera)
    const match = ray.intersectObjects(world.pickMeshes)[0]?.object.userData.target
    return typeof match === 'string' ? targets.includes(match) : match?.some(id => targets.includes(id))
  }

  function check() {
    for (const [a, b] of level.paths) {
      const from = level.nodes[a], to = level.nodes[b]
      const count = Math.ceil(from.point.distanceTo(to.point) * 10)
      const up = surfaceUp[from.surface]
      for (let i = 0; i <= count; i++) {
        const position = from.point.clone().lerp(to.point, i / count)
        // The avatar pivots around these already coincident floor–wall corners.
        if (hingePoints.some(p => p.distanceToSquared(position) < 0.18)) continue
        if (blocked(clearance(position, up, .23, .24, .99))) return 'path'
      }
    }

    const passable = cameras.map(camera => activeSeams(level, camera).filter(seam => clear(seam, camera)))
    if (solveEndless(level, passable) !== level.seams.length + (level.hinges?.length ?? 0)) return 'blocked sightline'
    if (!level.seams.every(readableApproach)) return 'hidden approach'

    const gates = [...level.seams.map(seam => ({ ...seam, cameras: cameras.filter((_,index) =>
      passable[index].includes(seam)) })), { end: ['exit'], turn: level.exitTurn, cameras }]
    for (const { end, turn, cameras: views } of gates) {
      for (const id of end) {
        const { point, surface } = level.nodes[id]
        const up = surfaceUp[surface]
        const across = new Vector3(Math.cos(turn), 0, -Math.sin(turn))
          .applyQuaternion(structure.quaternion.clone().setFromUnitVectors(upright, up))
        const forward = across.clone().cross(up)
        const archSpace = clearance(point, up, 0, .09, 1.99).expandByVector(
          across.set(Math.abs(across.x), Math.abs(across.y), Math.abs(across.z)).multiplyScalar(.72)
            .add(forward.set(Math.abs(forward.x), Math.abs(forward.y), Math.abs(forward.z)).multiplyScalar(.22)),
        )
        if (blocked(archSpace)) return 'arch'
        const center = point.clone().addScaledVector(up, .86)
        if (!cameras.some(camera => clickVisible(center, end, camera))) return 'hidden arch'
      }
      const { point, surface } = level.nodes[end.at(-1)]
      if (!views.some(camera => [.42, .85, 1.23].every(height =>
        clickVisible(point.clone().addScaledVector(surfaceUp[surface], height), end, camera)))) {
        return 'hidden crossing'
      }
    }
    for (const [a, b] of level.hinges ?? []) {
      const { point, surface } = level.nodes[a]
      if (!cameras.some(camera => clickVisible(point.clone().addScaledVector(surfaceUp[surface], .06), [a,b], camera))) {
        return 'hidden hinge'
      }
    }
    return null
  }

  try { return check() }
  finally { world.dispose() }
}
