import { Vector3 } from 'three'

export const VIEW_ANGLE = Math.PI / 4
export const VIEW_PITCH = 0.52
export const surfaceUp = {
  floor: new Vector3(0, 1, 0),
  wall: new Vector3(-1, 0, 0),
  ceiling: new Vector3(0, -1, 0),
}
const position = (x, y, z, surface = 'floor') => ({ point: new Vector3(x, y, z), surface })
const offsetThreshold = ({ point, surface }, yaw, distance, pitch = VIEW_PITCH) => position(
  point.x + Math.sin(yaw) * Math.cos(pitch) * distance,
  point.y + Math.sin(pitch) * distance,
  point.z + Math.cos(yaw) * Math.cos(pitch) * distance,
  surface,
)
const opening = position(-0.25, 0.56, 0)
const arrival = offsetThreshold(opening, VIEW_ANGLE, 4.45)
const firstStep = position(-1.8, 0.50, 0.35)
const middle = offsetThreshold(firstStep, VIEW_ANGLE, 4.40)
const secondStep = position(middle.point.x + 2.3, middle.point.y, -1.1)
const upper = offsetThreshold(secondStep, -VIEW_ANGLE, 3.70)

const wallA = position(1.75, 1.16, 0.30, 'wall')
const wallB = offsetThreshold(wallA, -VIEW_ANGLE, 3.60)
const relayA = position(-2.75, -0.70, -1.08)
const relayB = offsetThreshold(relayA, VIEW_ANGLE, 3.75)
const relayC = position(3.05, relayB.point.y, -2.05)
const relayD = offsetThreshold(relayC, -VIEW_ANGLE, 3.45)
const relayE = position(-1.42, relayD.point.y, -3.32)
const relayF = offsetThreshold(relayE, 2 * VIEW_ANGLE, 5.15)
const underneath = -0.35
const roofA = position(0.38, 3.65, 1.30, 'ceiling')
const roofB = offsetThreshold(roofA, -VIEW_ANGLE, 3.90, underneath)
const roofC = position(-4.25, roofB.point.y, 0.60, 'ceiling')
const roofD = offsetThreshold(roofC, VIEW_ANGLE, 3.55, underneath)

export const levels = [
  {
    title: '永远走不出去的走廊',
    direction: '拖动场景，让两扇蓝色门的轮廓重合。',
    hint: '门重合后，点另一段石路，试着走过去。',
    camera: { yaw: -0.29, pitch: VIEW_PITCH, focus: [0.2, 0.94, 1.25], span: 5.9 },
    nodes: {
      start: position(-4.15, -0.48, 0), stair: position(-2.9, -0.48, 0), a: opening,
      b: arrival, turn: position(4.6, arrival.point.y, arrival.point.z), exit: position(4.6, arrival.point.y, -1.3),
    },
    paths: [['start','stair'], ['stair','a','stair'], ['b','turn'], ['turn','exit']],
    seams: [{ end: ['a','b'], yaw: VIEW_ANGLE, turn: Math.PI/2, color: 0x83e3ed }],
    exitTurn: 0,
  },
  {
    title: '天空就是地面',
    direction: '点向路尽头的菱形机关，再切换重力。',
    hint: '先走到表面相接的机关，再按 G 或点重力按钮。',
    camera: { yaw: -0.63, pitch: 0.40, focus: [-1.14, 1.47, 0.3], span: 5.15 },
    nodes: {
      start: position(-4.25, -0.48, 1.67), floorHinge: position(0.85, -0.48, 1.67),
      wallFoot: position(0.85, -0.48, 1.67, 'wall'), wallMiddle: position(0.85, 1.45, 1.67, 'wall'),
      innerTurn: position(0.85, 1.45, -1.18, 'wall'),
      wallHinge: position(0.85, 3.94, -1.18, 'wall'), ceilingFoot: position(0.85, 3.94, -1.18, 'ceiling'),
      exit: position(-4.0, 3.94, -1.18, 'ceiling'),
    },
    paths: [['start','floorHinge'], ['wallFoot','wallMiddle'], ['wallMiddle','innerTurn'], ['innerTurn','wallHinge'], ['ceilingFoot','exit']],
    seams: [],
    hinges: [['floorHinge','wallFoot'], ['wallHinge','ceilingFoot']],
    exitTurn: Math.PI/2,
  },
  {
    title: '错位的楼梯',
    direction: '两对门需要不同的视角。先从蓝色的那对开始。',
    hint: '跨过去以后再换视角，把另一对门接起来。',
    camera: { yaw: 0.16, pitch: VIEW_PITCH, focus: [-0.62, 1.91, 0.78], span: 6.75 },
    nodes: {
      start: position(-5.1, -0.75, 0.35), a: firstStep, b: middle,
      midTurn: position(secondStep.point.x, middle.point.y, middle.point.z), c: secondStep,
      d: upper, bend: position(upper.point.x, upper.point.y, -2.75),
      exit: position(-2.92, upper.point.y + 0.78, -2.75),
    },
    paths: [['start','a','stair'], ['b','midTurn'], ['midTurn','c'], ['d','bend'], ['bend','exit','stair']],
    seams: [
      { end: ['a','b'], yaw: VIEW_ANGLE, turn: Math.PI/2, color: 0x83e3ed },
      { end: ['c','d'], yaw: -VIEW_ANGLE, turn: 0, color: 0xeaa7f2 },
    ],
    exitTurn: Math.PI/2,
  },
  {
    title: '悬墙回廊',
    direction: '从地板换到墙上，再接通墙上的青色门。',
    hint: '青门接通后，沿墙走到第二个菱形机关。',
    camera: { yaw: -0.33, pitch: 0.36, focus: [-0.35, 1.50, 2.00], span: 6.75 },
    nodes: {
      start: position(-3.65,-0.95,-1.65), floorHinge: position(1.75,-0.95,-1.65),
      wallFoot: position(1.75,-0.95,-1.65,'wall'), lower: position(1.75,wallA.point.y,-1.65,'wall'),
      a: wallA, b: wallB, turn: position(wallB.point.x,wallB.point.y,6.65,'wall'),
      wallHinge: position(wallB.point.x,4.33,6.65,'wall'), ceilingFoot: position(wallB.point.x,4.33,6.65,'ceiling'),
      exit: position(-3.10,4.33,6.65,'ceiling'),
    },
    paths: [['start','floorHinge'], ['wallFoot','lower'], ['lower','a'], ['b','turn'], ['turn','wallHinge'], ['ceilingFoot','exit']],
    seams: [{ end: ['a','b'], yaw: -VIEW_ANGLE, turn: 0, color: 0x80e6dd }],
    hinges: [['floorHinge','wallFoot'], ['wallHinge','ceilingFoot']],
    exitTurn: Math.PI/2,
  },
  {
    title: '三向观测台',
    direction: '蓝门、紫门、绿门分别从三个方向接通。',
    hint: '先走到下一扇门所在的露台，再转向。',
    camera: { yaw: 0.21, pitch: VIEW_PITCH, focus: [-0.33, 1.78, -0.64], span: 7.3 },
    nodes: {
      start: position(-5.88,-1.60,-1.08), stairFoot: position(-5.02,-1.60,-1.08),
      stairTop: position(-3.48,relayA.point.y,-1.08), a: relayA, b: relayB,
      mid: position(relayC.point.x,relayB.point.y,relayB.point.z), c: relayC, d: relayD,
      upperTurn: position(relayD.point.x,relayD.point.y,-3.32), e: relayE, f: relayF,
      highTurn: position(1.28,relayF.point.y,-3.32), exit: position(1.28,relayF.point.y,-5.62),
    },
    paths: [['start','stairFoot'], ['stairFoot','stairTop','stair'], ['stairTop','a'], ['b','mid'], ['mid','c'], ['d','upperTurn'], ['upperTurn','e'], ['f','highTurn'], ['highTurn','exit']],
    seams: [
      { end: ['a','b'], yaw: VIEW_ANGLE, turn: Math.PI/2, color: 0x84cbfb },
      { end: ['c','d'], yaw: -VIEW_ANGLE, turn: 0, color: 0xeaa7f2 },
      { end: ['e','f'], yaw: 2 * VIEW_ANGLE, turn: Math.PI/2, color: 0xbde9a4 },
    ],
    exitTurn: 0,
    shallowPiers: ['f','highTurn','exit'],
    unpadded: ['stairFoot','stairTop'],
  },
  {
    title: '倒悬星图',
    direction: '走上天花板后，从建筑下方观察门框。',
    hint: '可以向上拖，把视角移到建筑下方。左右旋转按钮也会切换到仰视。',
    camera: { yaw: -0.34, pitch: 0.30, stepPitch: underneath, focus: [-0.54, 1.00, 0.83], span: 6.85 },
    nodes: {
      start: position(-1.90,-1.40,-0.94), floorHinge: position(3.55,-1.40,-0.94),
      wallFoot: position(3.55,-1.40,-0.94,'wall'), wallTop: position(3.55,3.65,-0.94,'wall'),
      wallHinge: position(3.55,3.65,1.30,'wall'), ceilingFoot: position(3.55,3.65,1.30,'ceiling'),
      a: roofA, b: roofB, turn: position(roofC.point.x,roofB.point.y,roofB.point.z,'ceiling'),
      c: roofC, d: roofD, highTurn: position(roofD.point.x,roofD.point.y,-2.52,'ceiling'),
      exit: position(-0.25,roofD.point.y,-2.52,'ceiling'),
    },
    paths: [['start','floorHinge'], ['wallFoot','wallTop'], ['wallTop','wallHinge'], ['ceilingFoot','a'],
      ['b','turn'], ['turn','c'], ['d','highTurn'], ['highTurn','exit']],
    seams: [
      { end: ['a','b'], yaw: -VIEW_ANGLE, pitch: underneath, turn: Math.PI/2, color: 0x8be3ef },
      { end: ['c','d'], yaw: VIEW_ANGLE, pitch: underneath, turn: 0, color: 0xf7add2 },
    ],
    hinges: [['floorHinge','wallFoot'], ['wallHinge','ceilingFoot']],
    exitTurn: Math.PI/2,
  },
]

export function projectionGap(a, b, camera) {
  const separation = b.clone().sub(a)
  const basis = camera.matrixWorld.elements
  const x = separation.x * basis[0] + separation.y * basis[1] + separation.z * basis[2]
  const y = separation.x * basis[4] + separation.y * basis[5] + separation.z * basis[6]
  return Math.hypot(x, y)
}

export function activeSeams(level, camera) {
  return level.seams.filter(({ end: [a, b] }) =>
    projectionGap(level.nodes[a].point, level.nodes[b].point, camera) <= 0.082
  )
}

export function neighbors(level, node, seams = []) {
  return [...level.paths, ...seams.map(({ end }) => end)]
    .flatMap(([a, b]) => a === node ? [b] : b === node ? [a] : [])
}

export function findRoute(level, from, to, seams = []) {
  if (from === to) return []
  const visited = new Set([from])
  const paths = [[from]]
  for (const path of paths) {
    for (const next of neighbors(level, path.at(-1), seams)) {
      if (visited.has(next)) continue
      const nextPath = [...path, next]
      if (next === to) return nextPath.slice(1)
      visited.add(next)
      paths.push(nextPath)
    }
  }
  return null
}

export function pairedNode(pairs, node) {
  for (const [a, b] of pairs ?? []) {
    if (a === node) return b
    if (b === node) return a
  }
  return null
}
