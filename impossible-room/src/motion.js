import { Vector3 } from 'three'

const origin = new Vector3()
const end = new Vector3()

export function screenScore(from, to, camera, width, height, input) {
  origin.copy(from).project(camera)
  end.copy(to).project(camera).sub(origin)
  const x = end.x * width, y = end.y * height
  const length = Math.hypot(x, y)
  return length < 0.0001 ? 0 : (x * input[0] + y * input[1]) / length
}

export function advanceDistance(progress, distance, direction, elapsed) {
  if (direction === 0) return progress
  const travel = elapsed * 3.55 / distance
  return Math.min(1, Math.max(0, progress + Math.sign(direction) * travel))
}
