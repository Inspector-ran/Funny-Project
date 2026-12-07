import { Quaternion, Raycaster, Vector3 } from 'three'
import { surfaceUp } from './level.js'

const upright = new Vector3(0, 1, 0)
const normal = new Vector3()
const projected = new Vector3()
const displacement = new Vector3()
const samples = [[-.22,.36],[0,.36],[.22,.36],[-.22,.88],[0,.88],[.22,.88],[-.22,1.32],[0,1.47],[.22,1.32]]

export function makeSeamVisibility(level, world, { requireInFrame = true } = {}) {
  const raycaster = new Raycaster()
  const opaque = world.pickMeshes.filter(mesh => mesh.castShadow)
  const pairs = new Map(level.seams.map(seam => {
    const up = surfaceUp[level.nodes[seam.end[0]].surface]
    const across = new Vector3(Math.cos(seam.turn), 0, -Math.sin(seam.turn))
      .applyQuaternion(new Quaternion().setFromUnitVectors(upright, up))
    const openings = seam.end.map(id => samples.map(([offset,height]) => level.nodes[id].point.clone()
      .addScaledVector(up, height).addScaledVector(across, offset)))
    return [seam, {
      up, openings,
      stone: opaque.filter(mesh => !seam.end.includes(mesh.parent.userData.door)),
      separate: seam.end.map(id => opaque.filter(mesh => mesh.parent.userData.door !== id)),
    }]
  }))

  function visible(point, camera, meshes) {
    projected.copy(point).project(camera)
    if (requireInFrame && (Math.abs(projected.x) > .98 || Math.abs(projected.y) > .98)) return false
    raycaster.setFromCamera(projected, camera)
    raycaster.far = displacement.copy(point).sub(raycaster.ray.origin).dot(raycaster.ray.direction) - .014
    return raycaster.intersectObjects(meshes, false).length === 0
  }

  return (seam, camera, separate = false) => {
    const { up, openings, stone, separate: distinct } = pairs.get(seam)
    normal.setFromMatrixColumn(camera.matrixWorld, 2)
    if (normal.dot(up) < .15) return false
    if (separate) return openings.every((points,index) =>
      points.filter(p => visible(p, camera, distinct[index])).length >= 7)
    return openings.every(points => points.every(p => visible(p, camera, stone)))
  }
}
