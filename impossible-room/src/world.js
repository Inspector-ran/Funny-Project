import * as T from 'three'
import { surfaceUp } from './level.js'

const ivory = [0xf4e4d6, 0xf1e0d2, 0xf2e0e6, 0xd8eae0, 0xf1e2c9, 0xe0def5]
const stone = [0xc9b1c4, 0xc2a9ca, 0xbda3c8, 0x89a5ae, 0xc3a2ac, 0x949ac7]
const trim = [0xd19cae, 0xb19ccf, 0xe4a5ba, 0xa6c1b8, 0xe3a78e, 0xa6b5e4]
const brass = 0xffc995
const front = new T.Vector3(0, 0, 1)
const upright = new T.Vector3(0, 1, 0)
const screenBright = new T.Color(0xffe0a2)

function random(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function archOutline(outer, spring, width) {
  const inner = outer - width
  const shape = new T.Shape()
  shape.moveTo(-outer, 0)
  shape.lineTo(outer, 0)
  shape.lineTo(outer, spring)
  shape.absarc(0, spring, outer, 0, Math.PI, false)
  shape.closePath()
  const inset = new T.Path()
  inset.moveTo(-inner, 0.045)
  inset.lineTo(inner, 0.045)
  inset.lineTo(inner, spring)
  inset.absarc(0, spring, inner, 0, Math.PI, false)
  inset.closePath()
  shape.holes.push(inset)
  return shape
}

function archFill(half, spring) {
  const shape = new T.Shape()
  shape.moveTo(-half, 0)
  shape.lineTo(half, 0)
  shape.lineTo(half, spring)
  shape.absarc(0, spring, half, 0, Math.PI, false)
  shape.closePath()
  return shape
}

export function makeWorld(scene, level, index) {
  const root = new T.Group()
  scene.add(root)
  const pickMeshes = []
  const boxGeometry = new T.BoxGeometry()
  const standard = (color) => new T.MeshStandardMaterial({ color, roughness: 0.82 })
  const materials = {
    cream: standard(ivory[index]), stone: standard(stone[index]), accent: standard(trim[index]),
    shade: standard(0x78668c), lilac: standard(0xb8a7d1), gold: standard(brass),
  }
  const tile = index < 3
    ? [materials.cream, standard(0xe6cfd4), standard(0xead6e0), standard(0xf1dccf)]
    : [materials.cream, ...[0.11, 0.27, 0.18].map(amount =>
      standard(new T.Color(ivory[index]).lerp(new T.Color(stone[index]), amount)))]
  const rng = random(39 + index)
  const gates = new Map()
  const hingeItems = []

  function mesh(geometry, material, p, parent = root, { shadow = true, pick = shadow, target } = {}) {
    const item = new T.Mesh(geometry, material)
    item.position.copy(p)
    item.castShadow = item.receiveShadow = shadow
    if (target) item.userData.target = target
    parent.add(item)
    if (pick) pickMeshes.push(item)
    return item
  }

  function box(p, w, h, d, mat, parent = root, options) {
    const item = mesh(boxGeometry, mat, p, parent, options)
    item.scale.set(w, h, d)
    return item
  }

  function beamFrame(start, end, normal) {
    const along = end.clone().sub(start).projectOnPlane(normal).normalize()
    const across = normal.clone().cross(along).normalize()
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(across, normal, along))
  }

  function span([a, b, stair]) {
    const start = level.nodes[a].point, end = level.nodes[b].point
    const normal = surfaceUp[level.nodes[a].surface]
    const delta = end.clone().sub(start)
    const planeLength = delta.clone().projectOnPlane(normal).length()
    const frame = beamFrame(start, end, normal)
    const units = Math.ceil(planeLength / (stair ? 0.22 : 0.63))
    const width = level.hinges ? 1.68 : 1.44
    const depth = planeLength / units
    const trimWidth = width + 0.065
    for (let i = 0; i < units; i++) {
      const point = start.clone().lerp(end, (i + 0.5) / units)
      const thickness = stair ? 0.57 + Math.max(0, point.y + 0.22)*0.12 : 0.43
      const stone = box(point.clone().addScaledVector(normal, -thickness/2 - 0.074), width, thickness, depth + 0.008,
        materials.stone, root, { target: [a,b] })
      const paving = box(point.clone().addScaledVector(normal, -0.041), trimWidth, 0.082, depth - 0.014,
        tile[i % tile.length], root, { target: [a,b] })
      stone.quaternion.copy(frame)
      paving.quaternion.copy(frame)
    }
    if (!stair) {
      const center = start.clone().lerp(end, 0.5).addScaledVector(normal, -0.40)
      box(center, width + 0.14, 0.09, planeLength, materials.accent, root, { target: [a,b] }).quaternion.copy(frame)
    }
  }

  function pad(id) {
    const { point, surface } = level.nodes[id]
    const normal = surfaceUp[surface]
    const direction = openArrival(id)
    const frame = direction ? beamFrame(point, point.clone().add(direction), normal)
      : new T.Quaternion().setFromUnitVectors(upright, normal)
    const center = direction ? point.clone().addScaledVector(direction,.43) : point
    const width = id === 'start' || id === 'exit' ? 1.66 : 1.40
    const depth = direction ? 1.32 : width
    const plinth = box(center.clone().addScaledVector(normal, -0.244), width, 0.50, depth,
      materials.stone, root, { target: id })
    plinth.quaternion.copy(frame)
    box(center.clone().addScaledVector(normal, -0.038), width + 0.045, 0.089, depth + 0.045,
      materials.cream, root, { target: id }).quaternion.copy(frame)
    box(center.clone().addScaledVector(normal, -0.46), width + 0.14, 0.075, depth + 0.14,
      materials.accent, root, { target: id }).quaternion.copy(frame)
  }

  function openArrival(id) {
    if (!level.openArrivals || !level.seams.some(({end}) => end[1] === id)) return null
    const [, next] = level.paths.find(([a]) => a === id)
    return level.nodes[next].point.clone().sub(level.nodes[id].point).normalize()
  }

  function column(x, y, z, bottom, width) {
    const height = y - bottom
    const p = new T.Vector3(x, y - height/2, z)
    box(p, width, height, width, materials.stone)
    for (const indent of [-0.31, 0.31]) {
      box(p.clone().add(new T.Vector3(indent*width, 0, width*0.501)), 0.045, height*0.85, 0.04, materials.lilac)
    }
    for (const [py, proportion] of [[y - 0.15, 1.14], [bottom + 0.17, 0.84]]) {
      box(new T.Vector3(x, py, z), width*proportion, 0.12, width*proportion, materials.accent)
    }
    box(new T.Vector3(x, bottom - 0.09, z), width*0.76, 0.19, width*0.76, materials.shade)
  }

  function gate(id, angle, tint, seam) {
    const { point, surface } = level.nodes[id]
    const group = new T.Group()
    group.position.copy(point)
    group.userData.door = id
    group.quaternion.setFromUnitVectors(upright, surfaceUp[surface])
    group.rotateY(angle)
    root.add(group)
    const color = new T.Color(tint)
    const outline = new T.MeshBasicMaterial({ color })
    const glow = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, depthWrite: false, side: T.DoubleSide })
    const panel = archFill(0.51, 1.00)
    mesh(new T.ShapeGeometry(panel, 24), glow, new T.Vector3(), group, { shadow: false, pick: true, target: id })
    const body = archOutline(0.69, 1.00, 0.17)
    mesh(new T.ExtrudeGeometry(body, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 1, curveSegments: 24 }),
      materials.cream, new T.Vector3(0,0,-0.14), group, { target: id })
    const fillet = new T.ShapeGeometry(archOutline(0.596, 1.0, 0.032), 20)
    outline.side = T.DoubleSide
    for (const side of [-1,1]) {
      mesh(fillet, outline, new T.Vector3(0, 0.01, side*0.17), group, { shadow: false })
    }
    for (const x of [-0.60, 0.60]) {
      box(new T.Vector3(x,0.16,0),0.22,0.24,0.38,materials.accent,group,{target:id})
      box(new T.Vector3(x,0.97,0),0.22,0.085,0.35,materials.gold,group,{target:id})
    }
    const jewel = mesh(new T.OctahedronGeometry(0.12), outline, new T.Vector3(0,1.86,0), group,
      { shadow: false, pick: true, target: id })
    const mark = mesh(new T.TorusGeometry(0.148, 0.014, 6, 25), outline, new T.Vector3(0,0.81,0.016), group, { shadow: false })
    const light = new T.PointLight(color, 0.85, 2.45)
    light.position.set(0,0.65,0)
    group.add(light)
    gates.set(id, { outline, glow, jewel, mark, color, seam, light })
  }

  level.paths.forEach(span)
  for (const [id, { point, surface }] of Object.entries(level.nodes)) {
    if (!level.unpadded?.includes(id)) pad(id)
    if (!level.hinges && (id === 'start' || id === 'exit' || id.length === 1 || /turn|mid|landing/i.test(id))) {
      const originalBottom = -3.2 + rng() * 1.18
      const bottom = level.pierDepth ? point.y - level.pierDepth
        : level.shallowPiers?.includes(id) ? point.y - 1.05
        : index === 4 ? Math.max(originalBottom, point.y - 3.0) : originalBottom
      const direction = openArrival(id)
      const base = direction ? point.clone().addScaledVector(direction, .53) : point
      column(base.x, point.y - 0.43, base.z, bottom, id === 'a' || id === 'd' ? 0.72 : 0.91)
    }
    if (level.hinges && surface === 'floor' && id === 'start') {
      column(point.x, point.y - 0.45, point.z, level.pierDepth ? point.y - 1.54 : -3.4, 0.96)
    }
  }

  for (const seam of level.seams) {
    for (const id of seam.end) gate(id, seam.turn, seam.color, seam)
  }
  gate('exit', level.exitTurn, brass, null)

  for (const [a,b] of level.hinges ?? []) {
    const { point, surface } = level.nodes[a]
    const p = point.clone().add(new T.Vector3(-0.35, a === 'floorHinge' ? 0.27 : -0.34, 0.55))
    const mat = new T.MeshBasicMaterial({ color: 0xffca9e })
    const gem = mesh(new T.OctahedronGeometry(0.24), mat, p, root, { shadow: false, pick: true, target: a })
    const ritual = mesh(new T.TorusGeometry(0.36, 0.023, 6, 36), mat, p, root,
      { shadow: false, pick: true, target: a })
    ritual.quaternion.setFromUnitVectors(front, surfaceUp[surface])
    hingeItems.push({ gem, ritual, ids: [a,b] })
  }

  const instrument = new T.Group()
  instrument.position.fromArray(level.instrument ?? [index === 1 ? -2.3 : -0.9, -1.57, index === 0 ? 1.45 : -0.3])
  root.add(instrument)
  const crystal = mesh(new T.OctahedronGeometry(0.56), standard(0xe7adcc), new T.Vector3(0,0.6,0), instrument, { shadow: false })
  crystal.scale.set(0.75,1.35,0.75)
  const rings = [0.86, 1.13].map((r, i) => {
    const m = mesh(new T.TorusGeometry(r, 0.020, 6, 64), materials.gold,
      new T.Vector3(0,0.60,0), instrument, { shadow: false })
    m.rotation.x = 0.45 + i*0.72
    return m
  })
  const plinth = new T.CylinderGeometry(1.05, 0.21, 0.65, 8)
  mesh(plinth,materials.lilac,new T.Vector3(0,-0.66,0),instrument,{shadow:false})

  for (let i = 0; i < 9; i++) {
    const angle = rng() * Math.PI * 2
    const rad = (index < 3 ? 5.9 : 7.3) + rng() * 3.1
    const p = new T.Vector3(Math.sin(angle)*rad, -3.75 + rng()*3.8, Math.cos(angle)*rad)
    const r = rng()*0.30 + 0.14
    mesh(new T.CylinderGeometry(r,r*0.21,r*1.73,5), materials.lilac, p, root, {shadow:false}).rotation.y = angle
    mesh(new T.OctahedronGeometry(r*0.54), materials.accent, p.clone().add(new T.Vector3(0,r*0.94,0)),root,{shadow:false})
  }

  const starGeometry = new T.BufferGeometry()
  const points = [], sizes = []
  for (let i = 0; i < 430; i++) {
    const radius = 13 + rng()*27
    const angle = rng()*Math.PI*2
    points.push(Math.sin(angle)*radius,(rng()-0.52)*28,Math.cos(angle)*radius)
    sizes.push(rng())
  }
  starGeometry.setAttribute('position', new T.Float32BufferAttribute(points,3))
  starGeometry.setAttribute('size', new T.Float32BufferAttribute(sizes,1))
  const stars = new T.Points(starGeometry,new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'attribute float size; varying float v; void main(){v=size; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=1.+size*3.;}',
    fragmentShader: 'varying float v; void main(){float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(0.88,0.78,0.93,(1.-smoothstep(0.,1.,d))*(.25+v*.57));}',
  }))
  root.add(stars)

  function update(time, active, current, won) {
    crystal.rotation.y = time*0.63
    rings.forEach((item,i) => { item.rotation.y = i*0.7 + time*(0.18 + i*0.13) })
    for (const {outline, glow, jewel, mark, color, seam, light} of gates.values()) {
      const joined = seam && active.includes(seam)
      outline.color.copy(joined ? screenBright : color)
      glow.color.copy(outline.color)
      glow.opacity = joined ? 0.39 : seam ? 0.14 : 0.30 + 0.10*Math.sin(time*1.72)
      jewel.rotation.y = time*0.87
      mark.scale.setScalar(joined ? 1.15 : 1)
      light.intensity = won ? 4.7 : joined ? 2.8 : 0.8
    }
    for (const { gem, ritual, ids } of hingeItems) {
      gem.rotation.y = time*1.1
      ritual.scale.setScalar(ids.includes(current) ? 1.15 + Math.sin(time*3.0)*0.11 : 1)
    }
  }

  function dispose() {
    scene.remove(root)
    const resources = new Set()
    root.traverse(object => {
      if (object.geometry) resources.add(object.geometry)
      if (object.material) resources.add(object.material)
    })
    for (const item of resources) item.dispose()
  }

  return { pickMeshes, update, dispose }
}
