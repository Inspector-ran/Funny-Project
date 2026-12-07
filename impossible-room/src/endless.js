import { Box3, Vector3 } from 'three'
import { inspectEndless } from './endless-layout.js'
import { VIEW_ANGLE, VIEW_PITCH } from './level.js'

const axis = [
  new Vector3(1,0,0), new Vector3(0,0,1), new Vector3(-1,0,0), new Vector3(0,0,-1),
]
const colors = [0x81dcf3, 0xe7a8fb, 0xabeca9, 0xffc28e, 0xf59db6]
const solvePitches = { floor: VIEW_PITCH, ceiling: -0.53 }

function random(seed, stage, attempt) {
  let state = (seed ^ Math.imul(stage, 0x9e3779b9) ^
    Math.imul(Math.floor(stage / 0x100000000), 0xa511e9b3) ^ Math.imul(attempt + 1, 0x85ebca6b)) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000
  }
}

function roomShape(stage) {
  const ceiling = stage % 3 === 0 || stage >= 6 && stage % 4 === 2
  const joins = ceiling ? Math.min(4, 2 + Math.floor(stage/7)) : Math.min(5, 2 + Math.floor(stage/4))
  return { ceiling, joins }
}

function makeRoom(stage, rand) {
  const { ceiling, joins } = roomShape(stage)
  const surface = ceiling ? 'ceiling' : 'floor'
  const pitch = solvePitches[surface]
  const level = {
    title: ceiling ? '倒悬回廊' : ['星台回廊','浮桥之庭','三棱天阶'][Math.floor(rand() * 3)],
    direction: ceiling ? '在菱形机关切换重力，再从下方对齐门框。' : '沿石路找到下一对门，转动视角把断路接上。',
    hint: ceiling ? '抵达菱形机关后切换重力。左右旋转按钮可切到仰视。' : '先走到附近的门框，再旋转，让同色门框重合。',
    theme: Math.floor(rand() * 6),
    pierDepth: .84,
    openArrivals: true,
    nodes: {},
    paths: [],
    seams: [],
  }
  const { nodes, paths, seams } = level
  let current
  let heading = ceiling ? 2 : Math.floor(rand() * 4)
  function add(id, point, surface) {
    nodes[id] = { point: point.clone(), surface }
    return id
  }
  function extend(id, direction, distance) {
    paths.push([current, id])
    current = add(id, nodes[current].point.clone().addScaledVector(axis[direction], distance), surface)
  }
  if (ceiling) {
    const shaft = 3.35 + rand() * .65
    const depth = 2.2 + rand() * 1.5
    add('start', new Vector3(-4.40 - rand()*1.2, -shaft, -depth), 'floor')
    add('floorHinge', new Vector3(0, -shaft, -depth), 'floor')
    add('wallFoot', nodes.floorHinge.point, 'wall')
    add('wallMiddle', new Vector3(0, -shaft + 1.36, -depth), 'wall')
    add('wallTurn', new Vector3(0, -shaft + 1.36, 0), 'wall')
    add('wallHinge', new Vector3(0, 0, 0), 'wall')
    add('ceilingFoot', nodes.wallHinge.point, 'ceiling')
    paths.push(['start','floorHinge'],['wallFoot','wallMiddle'],['wallMiddle','wallTurn'],['wallTurn','wallHinge'])
    level.hinges = [['floorHinge','wallFoot'],['wallHinge','ceilingFoot']]
    current = 'ceilingFoot'
  } else {
    current = add('start', new Vector3(), 'floor')
  }

  let lastAngle = -1
  const anglesTaken = new Set()
  const center = ceiling ? new Vector3(-4.65, 0, 3.40) : new Vector3(-.65, 0, 0)
  const colorsOffset = Math.floor(rand() * colors.length)
  for (let i = 0; i < joins; i++) {
    const a = `approach${i}`, b = `landing${i}`
    if (i > 0 || !ceiling && rand() < .42) {
      extend(`turn${i}`, heading, 1.8 + rand() * 1.9)
      heading = (heading + (rand() < .5 ? 1 : 3)) % 4
    }
    extend(a, heading, 2.3 + rand() * 1.9)
    const point = nodes[a].point
    const extent = 5.30 + rand() * .75
    const candidates = Array.from({length:8}, (_, angle) => {
      const yaw = angle * VIEW_ANGLE
      const direction = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      const landing = point.clone().addScaledVector(direction, extent)
      const offset = landing.clone().addScaledVector(axis[heading], 2.45).sub(center)
      const shaftPenalty = ceiling && landing.x > -.80 && landing.z < 1.55 ? 9 : 0
      const cost = Math.hypot(offset.x, offset.z) + rand()*3.6 + (anglesTaken.has(angle) ? 3.5 : 0) + shaftPenalty
      return { angle, yaw, landing, cost, front: axis[heading].dot(direction) }
    }).filter(item => item.angle !== lastAngle && item.front > .55)
    const { angle, yaw, landing } = candidates.sort((a,b) => a.cost-b.cost)[0]
    const turn = heading % 2 === 0 ? Math.PI / 2 : 0
    current = add(b, landing, surface)
    seams.push({ end: [a,b], yaw, pitch, turn, color: colors[(i + colorsOffset) % colors.length] })
    lastAngle = angle
    anglesTaken.add(angle)
  }
  extend('finalTurn', heading, 2.15 + rand()*1.45)
  heading = (heading + (rand() < .5 ? 1 : 3)) % 4
  extend('exit', heading, 2.25 + rand()*1.8)
  level.exitTurn = heading % 2 === 0 ? Math.PI/2 : 0

  const bounds = new Box3().setFromPoints(Object.values(nodes).map(({point})=>point))
  const focus = bounds.getCenter(new Vector3())
  focus.y += ceiling ? -.6 : .30
  // Reserve a safe view for every snapped angle, including short screens.
  const width = bounds.max.x - bounds.min.x, depth = bounds.max.z - bounds.min.z
  const height = bounds.max.y - bounds.min.y
  const radius = Math.hypot(width, depth) * .50
  const span = Math.max(6.1, radius * .89 + .8, height * .42 + radius * .47 + 1.15)
  level.camera = { focus: focus.toArray(), span,
    yaw: (ceiling ? -0.57 : 0.25) + rand() * (ceiling ? .48 : .23),
    pitch: ceiling ? .27 : VIEW_PITCH, stepPitch: pitch, minPitch: ceiling ? -.67 : .18 }
  level.instrument = [focus.x, bounds.min.y - 2.65, focus.z]
  return level
}

function reserveRoom(stage, rand) {
  // These generator inputs produce audited layouts for each mix of joins and hinges.
  const { ceiling, joins } = roomShape(stage)
  const recipes = ceiling ? [[3,0],[9,1],[15,0]] : [[1,0],[4,2],[8,1],[13,2]]
  const [example, attempt] = recipes[joins-2]
  const room = makeRoom(example, random(12345, example, attempt))
  const colorOffset = Math.floor(rand() * colors.length)
  // Coloring doesn't change the tested silhouette or its solution angles.
  return { ...room, theme: Math.floor(rand() * 6),
    seams: room.seams.map((seam,i) => ({ ...seam, color: colors[(i+colorOffset)%colors.length] })),
  }
}

export function generateEndless(seed, stage) {
  for (let attempt = 0; attempt < 22; attempt++) {
    const room = makeRoom(stage, random(seed,stage,attempt))
    if (inspectEndless(room) === null) return room
  }
  return reserveRoom(stage, random(seed,stage,22))
}
