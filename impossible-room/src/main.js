import * as T from 'three'
import { makeAudio } from './audio.js'
import { makeCamera, MAX_ZOOM } from './camera.js'
import { generateEndless } from './endless.js'
import { makeCanvasRenderer } from './canvas-renderer.js'
import { activeSeams, findRoute, levels, neighbors, pairedNode, surfaceUp } from './level.js'
import { makeTraveler } from './traveler.js'
import { advanceDistance, screenScore } from './motion.js'
import { makeWorld } from './world.js'
import { makeSeamVisibility } from './seam-visibility.js'
import './style.css'

const $ = id => document.getElementById(id)
const stage = $('game')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const endlessKey = 'impossible-room.endless.v1'

function readEndless() {
  try {
    const stored = JSON.parse(localStorage.getItem(endlessKey))
    if (Number.isInteger(stored?.seed) && Number.isSafeInteger(stored.room) && stored.room >= 1) {
      return { seed: stored.seed >>> 0, room: stored.room, resume: stored.resume === true }
    }
  } catch {
    // Continue the run in memory if browser storage is unavailable.
  }
  return { seed: Math.floor(Math.random() * 0x100000000), room: 1, resume: false }
}

try {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' })
  const renderer = context ? new T.WebGLRenderer({ canvas, context, antialias: true, alpha: true }) : makeCanvasRenderer()
  runGame(renderer)
} catch (error) {
  $('fallback').hidden = false
  console.error(error)
}

function runGame(renderer) {
  const scene = new T.Scene()
  const view = makeCamera(reduced)
  const audio = makeAudio()
  const gl = renderer.domElement
  stage.append(gl)
  stage.dataset.renderer = renderer.isWebGLRenderer ? 'webgl' : 'canvas'
  if (renderer.isWebGLRenderer) {
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.24
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
  }

  scene.add(new T.HemisphereLight(0xf5dfff, 0x754c7e, 2.0))
  const sun = new T.DirectionalLight(0xffdfc8, 2.35)
  sun.position.set(-5.5, 11.5, 7.5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, far: 35 })
  sun.shadow.bias = -0.00036
  sun.shadow.normalBias = 0.015
  scene.add(sun)
  const rim = new T.DirectionalLight(0xbbc3ff, 1.7)
  rim.position.set(5, 3.8, -6.2)
  scene.add(rim)

  const traveler = makeTraveler(scene)
  const model = traveler.object
  const ray = new T.Raycaster()
  const pointer = new T.Vector2()
  const goalRotation = new T.Quaternion()
  const marker = new T.Mesh(new T.TorusGeometry(0.31, 0.023, 6, 40),
    new T.MeshBasicMaterial({ color: 0xffcb98, transparent: true, opacity: 0.8, depthWrite: false }))
  marker.visible = false
  scene.add(marker)
  const keys = new Set()
  const directions = {
    w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1],
    a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
  }
  const help = $('instructions'), ending = $('ending'), prompt = $('prompt'), gravity = $('gravity')
  const connection = $('connection')
  const zoomOut = $('zoom-out'), zoomIn = $('zoom-in'), zoomFit = $('zoom-fit')
  const pointers = new Map()
  let multiTouch = false
  const chapterNumbers = ['一','二','三','四','五','六']
  const chapterButtons = levels.map(({title}, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = String(index + 1)
    button.setAttribute('aria-label', `第${chapterNumbers[index]}关 ${title}`)
    button.onclick = () => start(index)
    $('chapters').append(button)
    return button
  })
  const endlessButton = $('endless')
  const endless = readEndless()
  const completed = new Set()
  let endlessRoom = 0
  let lastGenerated

  function saveEndless(resume) {
    endless.resume = resume
    try { localStorage.setItem(endlessKey, JSON.stringify(endless)) }
    catch { /* The active game remains playable without storage. */ }
  }

  let level, levelIndex, world, current, path, movement, autoTo, transition
  let markerTime, recovering = false, won, seamVisible
  let active = [], revision = ''
  let previousTime = performance.now(), worldTime = 0

  function destinationVector(id) { return level.nodes[id].point }

  function face(tangent, up) {
    const forward = tangent.clone().projectOnPlane(up).normalize()
    goalRotation.setFromRotationMatrix(new T.Matrix4().makeBasis(up.clone().cross(forward), up, forward))
  }

  function facePath(id) {
    const next = neighbors(level, id)[0]
    face(destinationVector(next).clone().sub(destinationVector(id)), surfaceUp[level.nodes[id].surface])
  }

  function start(index, room = endlessRoom || endless.room) {
    levelIndex = index
    const inEndless = index === null
    if (inEndless) {
      if (lastGenerated?.room !== room) lastGenerated = { room, level: generateEndless(endless.seed, room) }
      endlessRoom = room
      level = lastGenerated.level
    } else {
      level = levels[index]
    }
    saveEndless(inEndless)
    world?.dispose()
    world = makeWorld(scene, level, inEndless ? level.theme : index)
    seamVisible = inEndless ? makeSeamVisibility(level, world, { requireInFrame: false }) : null
    current = 'start'
    active = []
    revision = ''
    path = []
    movement = autoTo = transition = null
    won = false
    marker.visible = false
    markerTime = 0
    keys.clear()
    pointers.clear()
    multiTouch = false
    stage.classList.remove('dragging')
    model.visible = true
    model.scale.setScalar(1)
    model.position.copy(destinationVector(current))
    facePath(current)
    model.quaternion.copy(goalRotation)
    view.setLevel(level.camera)
    renderZoom()
    scene.updateMatrixWorld(true)
    ending.close()
    help.close()
    prompt.textContent = level.direction
    $('chapter-number').textContent = inEndless ? `无尽 · 第 ${endlessRoom} 层` : `第${chapterNumbers[index]}关`
    $('chapter-title').textContent = level.title
    endlessButton.textContent = endless.room > 1 && !inEndless ? '继续无尽' : '无尽模式'
    if (inEndless) endlessButton.setAttribute('aria-current', 'page')
    else endlessButton.removeAttribute('aria-current')
    chapterButtons.forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current','step')
      else button.removeAttribute('aria-current')
      button.classList.toggle('passed', completed.has(i))
    })
    gravity.hidden = !level.hinges
    connection.hidden = true
    stage.dataset.level = inEndless ? 'endless' : String(index + 1)
    stage.dataset.room = inEndless ? String(endlessRoom) : ''
    stage.dataset.node = current
    stage.dataset.links = '0'
    stage.dataset.seam = ''
    $('veil').style.opacity = '0'
    stage.dataset.surface = level.nodes[current].surface
  }

  function chooseTarget(target) {
    if (won || transition) return
    const anchors = movement ? [movement.a, movement.b] : [current]
    const joined = pairedNode(active.map(({end}) => end), target)
    if (joined && anchors.some(origin => findRoute(level, origin, target) !== null)) target = joined
    let shortest = Infinity
    let choice
    for (const anchor of anchors) {
      const route = findRoute(level, anchor, target, active)
      if (route === null) continue
      const nodes = [anchor, ...route]
      const distance = nodes.slice(1).reduce((sum, id, i) =>
        sum + destinationVector(nodes[i]).distanceTo(destinationVector(id)),
        model.position.distanceTo(destinationVector(anchor)))
      if (distance < shortest) {
        shortest = distance
        choice = { anchor, route }
      }
    }
    if (!choice) {
      prompt.textContent = level.hint
      return
    }
    keys.clear()
    autoTo = movement ? choice.anchor : null
    path = choice.route
    marker.position.copy(destinationVector(target))
    const up = surfaceUp[level.nodes[target].surface]
    marker.position.addScaledVector(up, 0.035)
    marker.quaternion.setFromUnitVectors(new T.Vector3(0,0,1), up)
    markerTime = 0.8
  }

  function pick(x, y) {
    const bounds = gl.getBoundingClientRect()
    pointer.set((x - bounds.left) / bounds.width * 2 - 1, -(y - bounds.top) / bounds.height * 2 + 1)
    ray.setFromCamera(pointer, view.camera)
    const hits = ray.intersectObjects(world.pickMeshes, false)
    const first = hits[0]
    const target = first?.object.userData.target
    if (!target || typeof target === 'string') return target ?? null
    const [a,b] = target
    return destinationVector(a).distanceToSquared(first.point) < destinationVector(b).distanceToSquared(first.point) ? a : b
  }

  function clicked(target) {
    if (!target) return
    const hinge = level.hinges?.find(pair => pair.includes(current) && pair.includes(target))
    if (hinge && !movement && !transition) changeGravity()
    else chooseTarget(target)
  }

  function directionScore(from, to, input) {
    return screenScore(destinationVector(from), destinationVector(to), view.camera,
      stage.clientWidth, stage.clientHeight, input)
  }

  function keyboardTarget(input) {
    let best = 0.23
    let target = null
    for (const neighbor of neighbors(level, current)) {
      const score = directionScore(current, neighbor, input)
      if (score > best) {
        best = score
        target = neighbor
      }
    }
    const other = pairedNode(active.map(({end}) => end), current)
    for (const neighbor of other ? neighbors(level, other) : []) {
      const score = directionScore(other, neighbor, input)
      if (score > best) {
        best = score
        target = other
      }
    }
    return target
  }

  function arrive(to) {
    current = to
    stage.dataset.node = current
    if (to !== 'exit') return
    path = []
    keys.clear()
    transition = { kind: 'win', time: 0, duration: reduced ? 0.22 : 1.27 }
    won = true
    audio.chime('win')
  }

  function changeGravity() {
    if (won || movement || transition) return
    const to = pairedNode(level.hinges, current)
    if (!to) {
      prompt.textContent = level.hint
      return
    }
    path = []
    keys.clear()
    transition = { kind: 'gravity', to, time: 0, duration: reduced ? 0.1 : 0.62 }
    facePath(to)
    audio.chime('gallery')
  }

  function startMove(to) {
    const folded = level.seams.some(({end}) => end.includes(current) && end.includes(to))
    if (folded) {
      if (!active.some(({end}) => end.includes(current) && end.includes(to))) {
        path = []
        prompt.textContent = '门框错开了。重新对齐后再走。'
        return
      }
      transition = { kind: 'seam', to, time: 0, duration: reduced ? 0.1 : 0.29 }
      audio.chime('fold')
      return
    }
    const from = destinationVector(current)
    const destination = destinationVector(to)
    movement = { a: current, b: to, progress: 0, distance: destination.distanceTo(from), direction: 0 }
  }

  function updateTransition(dt) {
    const item = transition
    item.time += dt
    const ratio = Math.min(1, item.time/item.duration)
    if (item.kind === 'seam') {
      // The endpoints have the same screen projection, so this depth move stays in the doorway.
      if (levelIndex === null) model.position.copy(destinationVector(ratio < .5 ? current : item.to))
      else model.position.lerpVectors(destinationVector(current), destinationVector(item.to), ratio)
    }
    if (item.kind === 'win') {
      model.scale.setScalar(Math.max(0.05, 1 - ratio))
      model.position.copy(destinationVector('exit')).addScaledVector(surfaceUp[level.nodes.exit.surface], ratio*0.5)
      $('veil').style.opacity = reduced ? '0' : String(Math.sin(ratio*Math.PI)*0.26)
    }
    if (ratio < 1) return
    transition = null
    if (item.kind !== 'win') {
      arrive(item.to)
      stage.dataset.surface = level.nodes[current].surface
      if (item.kind === 'gravity') {
        const surface = level.nodes[current].surface
        prompt.textContent = surface === 'wall' ? '墙壁现在可以走了。沿着石路继续。'
          : surface === 'ceiling' ? (levelIndex === 5 || levelIndex === null ? level.hint : '现在可以沿着天花板走。') : level.direction
      } else prompt.textContent = level.seams.length > 1 || level.hinges ? level.hint : '断路已经接通。继续前往出口。'
      return
    }
    model.visible = false
    $('veil').style.opacity = '0'
    if (levelIndex === null) {
      endless.room = Math.max(endless.room, endlessRoom + 1)
      saveEndless(true)
      $('ending-title').textContent = `第 ${endlessRoom} 层通过`
      $('ending-note').textContent = '下一层会生成新的路线。'
      $('next').textContent = '进入下一层'
    } else {
      completed.add(levelIndex)
      chapterButtons[levelIndex].classList.add('passed')
      const finalChapter = levelIndex === levels.length - 1
      $('ending-title').textContent = finalChapter ? '走廊之外' : '关卡完成'
      $('ending-note').textContent = completed.size === levels.length
        ? '你走完了全部六关。'
        : `你完成了「${level.title}」。`
      $('next').textContent = finalChapter ? '进入无尽模式' : '下一关'
    }
    ending.showModal()
  }

  function step(dt) {
    if (help.open || ending.open) return false
    if (transition) {
      updateTransition(dt)
      return false
    }
    if (won) return false
    const input = directions[[...keys].at(-1)]
    if (!movement) {
      const queued = path.shift()
      const next = queued ?? (input && keyboardTarget(input))
      if (!next) return false
      startMove(next)
      if (!movement) return false
      autoTo = queued ?? null
    }
    const {a, b} = movement
    const score = input ? directionScore(a, b, input) : 0
    const direction = input ? (Math.abs(score) > 0.23 ? Math.sign(score) : 0)
      : autoTo === b ? 1 : autoTo === a ? -1 : 0
    if (!direction) {
      if (movement.progress === 0) movement = null
      return false
    }
    if (direction !== movement.direction) {
      movement.direction = direction
      const tangent = destinationVector(b).clone().sub(destinationVector(a)).multiplyScalar(direction)
      face(tangent, surfaceUp[level.nodes[a].surface])
    }
    movement.progress = advanceDistance(movement.progress, movement.distance, direction, dt)
    model.position.lerpVectors(destinationVector(a), destinationVector(b), movement.progress)
    if (movement.progress === 0 || movement.progress === 1) {
      const to = movement.progress === 1 ? b : a
      movement = autoTo = null
      arrive(to)
    }
    return true
  }

  function resize() {
    const {clientWidth:w,clientHeight:h} = stage
    renderer.setPixelRatio(Math.min(devicePixelRatio,w <= 720 ? 1.5 : 1.75))
    renderer.setSize(w,h,false)
    view.resize(w,h)
  }

  function renderZoom() {
    const percent = Math.round(view.zoom * 100)
    zoomFit.textContent = percent + '%'
    zoomFit.setAttribute('aria-label', '当前 ' + percent + '%，恢复全景')
    zoomOut.disabled = view.zoom <= 1
    zoomIn.disabled = view.zoom >= MAX_ZOOM
  }

  function changeZoom(factor) {
    view.adjustZoom(factor)
    renderZoom()
  }

  function touchPair() {
    const [a, b] = pointers.values()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      distance: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)) }
  }

  function moveView(factor, from, to) {
    const bounds = gl.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    view.adjustZoom(factor,
      (from.x - bounds.left) / bounds.width, (from.y - bounds.top) / bounds.height,
      (to.x - bounds.left) / bounds.width, (to.y - bounds.top) / bounds.height)
    renderZoom()
  }

  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size === 2) return
    if (pointers.size && (event.pointerType !== 'touch' || pointers.values().next().value.type !== 'touch')) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType,
      mode: event.shiftKey ? 'pan' : 'orbit', dragging: false })
    if (pointers.size === 2) {
      multiTouch = true
      stage.classList.add('dragging')
      view.settle(level.seams)
    }
    gl.setPointerCapture(event.pointerId)
  })
  stage.addEventListener('pointermove', event => {
    const contact = pointers.get(event.pointerId)
    if (!contact) {
      if (event.pointerType === 'mouse' && !pointers.size) stage.classList.toggle('target',!!pick(event.clientX,event.clientY))
      return
    }
    const next = { x: event.clientX, y: event.clientY }
    if (multiTouch) {
      if (pointers.size === 2) {
        const from = touchPair()
        Object.assign(contact, next)
        const to = touchPair()
        moveView(to.distance / from.distance, from, to)
      }
      return
    }
    if (transition?.kind === 'seam' && contact.mode === 'orbit') return
    const dx = next.x - contact.x, dy = next.y - contact.y
    if (!contact.dragging && Math.hypot(dx,dy)<6) return
    if (contact.mode === 'pan') moveView(1, contact, next)
    else view.drag(dx,dy)
    Object.assign(contact, next, { dragging: true })
    stage.classList.remove('target')
    stage.classList.add('dragging')
  })
  function release(event, click) {
    const contact = pointers.get(event.pointerId)
    if (!contact) return
    pointers.delete(event.pointerId)
    if (!multiTouch) {
      if (click && !contact.dragging && !transition) clicked(pick(event.clientX,event.clientY))
      if (contact.dragging && contact.mode === 'orbit') view.settle(level.seams)
    }
    if (!pointers.size) {
      multiTouch = false
      stage.classList.remove('dragging')
    }
  }
  stage.addEventListener('pointerup', event => release(event,true))
  stage.addEventListener('pointercancel', event => release(event,false))
  stage.addEventListener('lostpointercapture', event => release(event,false))

  function turn(direction) {
    if (transition?.kind !== 'seam') view.turn(direction)
  }
  document.addEventListener('keydown', event => {
    const key = event.key.toLowerCase()
    if (help.open || event.altKey || event.ctrlKey || event.metaKey) return
    if (!event.repeat && key === 'r') {
      start(levelIndex)
      return
    }
    if (ending.open) return
    if (Object.hasOwn(directions, key)) {
      event.preventDefault()
      path = []
      autoTo = null
      if (!event.repeat) keys.add(key)
    }
    if (!event.repeat && key === 'q') turn(-1)
    if (!event.repeat && key === 'e') turn(1)
    if (!event.repeat && key === 'g' && level.hinges) changeGravity()
  })
  document.addEventListener('keyup',event => keys.delete(event.key.toLowerCase()))
  window.addEventListener('blur', () => keys.clear())
  document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear() })
  window.addEventListener('resize',resize)
  gl.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    recovering = true
    $('fallback').hidden = false
  })
  gl.addEventListener('webglcontextrestored', () => {
    recovering = false
    $('fallback').hidden = true
  })
  $('left').onclick = () => turn(-1)
  $('right').onclick = () => turn(1)
  $('home-view').onclick = () => { if (transition?.kind !== 'seam') view.reset() }
  zoomOut.onclick = () => changeZoom(1 / 1.25)
  zoomIn.onclick = () => changeZoom(1.25)
  zoomFit.onclick = () => { view.resetZoom(); renderZoom() }
  $('reset').onclick = $('again').onclick = () => start(levelIndex)
  endlessButton.onclick = () => { if (levelIndex !== null) start(null, endless.room) }
  $('next').onclick = () => {
    if (levelIndex === null) start(null, endlessRoom + 1)
    else if (levelIndex === levels.length - 1) start(null, endless.room)
    else start(levelIndex + 1)
  }
  gravity.onclick = changeGravity
  $('help').onclick = () => { keys.clear(); help.showModal() }
  $('close-help').onclick = () => help.close()
  $('sound').onclick = async () => {
    const enabled = await audio.toggle()
    $('sound').setAttribute('aria-pressed',String(enabled))
    $('sound').setAttribute('aria-label',enabled ? '关闭声音' : '开启声音')
  }
  ending.addEventListener('cancel', event => { event.preventDefault(); start(levelIndex) })

  function frame(now) {
    const dt = Math.min(0.18,(now-previousTime)/1000)
    previousTime = now
    if (recovering) return
    worldTime += dt
    if (transition?.kind !== 'seam') view.update(dt)
    const aligned = activeSeams(level,view.camera)
    active = seamVisible ? aligned.filter(seam => seamVisible(seam,view.camera)) : aligned
    const covered = aligned.length > 0 && active.length === 0
    const status = covered ? 'covered' : active.map(({end}) => end[0]).join(',')
    if (revision !== status) {
      revision = status
      stage.dataset.links = String(active.length)
      stage.dataset.seam = covered ? '' : status
      connection.hidden = !active.length && !covered
      connection.textContent = covered ? '门框有遮挡，再换个角度。' : active.length ? '门框对齐 · 石路已接通' : ''
    }
    const walking = step(dt)
    const hinge = pairedNode(level.hinges,current)
    if (!gravity.hidden) gravity.classList.toggle('ready',!!hinge && !movement && !transition)
    model.quaternion.slerp(goalRotation,reduced ? 1 : 1-Math.exp(-10*dt))
    traveler.animate(reduced ? 0 : worldTime,!reduced && walking)
    markerTime = Math.max(0,markerTime-dt)
    marker.visible = markerTime > 0
    marker.material.opacity = Math.min(0.85,markerTime*2)
    world.update(reduced ? 0 : worldTime,active,current,won)
    audio.ambient()
    renderer.render(scene,view.camera)
  }

  if (endless.resume) start(null, endless.room)
  else start(0)
  resize()
  renderer.setAnimationLoop(frame)
}
