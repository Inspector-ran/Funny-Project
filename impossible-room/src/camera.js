import { MathUtils, OrthographicCamera, Vector3 } from 'three'
import { VIEW_ANGLE, VIEW_PITCH } from './level.js'

export function makeCamera(reducedMotion) {
  const camera = new OrthographicCamera(-10, 10, 7, -7, 0.1, 145)
  const focus = new Vector3()
  let settings
  let yaw, pitch, desiredYaw, desiredPitch
  let width = 1, height = 1

  function resize(w, h) {
    width = w
    height = h
    const ratio = w / Math.max(1, h)
    const portrait = ratio < 1
    const span = settings?.span ?? 5.9
    const halfH = Math.max(span + 0.2, (span + (portrait ? 0.65 : 1)) / ratio)
    const halfW = halfH * ratio
    const x = portrait ? 0 : -halfW * (ratio > 1.35 ? 0.15 : 0.08)
    const y = portrait ? 0.10 : -0.12
    Object.assign(camera, { left: -halfW + x, right: halfW + x, top: halfH + y, bottom: -halfH + y })
    camera.updateProjectionMatrix()
  }

  function update(dt) {
    yaw = MathUtils.damp(yaw, desiredYaw, reducedMotion ? 110 : 13, dt)
    pitch = MathUtils.damp(pitch, desiredPitch, reducedMotion ? 110 : 13, dt)
    const distance = 24
    camera.position.set(
      focus.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      focus.y + Math.sin(pitch) * distance,
      focus.z + Math.cos(yaw) * Math.cos(pitch) * distance,
    )
    camera.lookAt(focus)
    camera.updateMatrixWorld()
  }

  function setLevel(options) {
    settings = options
    focus.fromArray(options.focus)
    yaw = desiredYaw = options.yaw
    pitch = desiredPitch = options.pitch
    resize(width, height)
    update(0)
  }

  function turn(direction) {
    // The three main viewing angles put all puzzle alignments within a few taps.
    const step = direction > 0 ? Math.floor(desiredYaw / VIEW_ANGLE + 0.045) + 1
      : Math.ceil(desiredYaw / VIEW_ANGLE - 0.045) - 1
    desiredYaw = step * VIEW_ANGLE
    desiredPitch = settings.stepPitch ?? VIEW_PITCH
  }

  function settle(seams) {
    for (const seam of seams) {
      const correction = Math.atan2(Math.sin(seam.yaw - desiredYaw), Math.cos(seam.yaw - desiredYaw))
      const pitch = seam.pitch ?? VIEW_PITCH
      if (Math.abs(correction) < 0.11 && Math.abs(desiredPitch - pitch) < 0.11) {
        desiredYaw += correction
        desiredPitch = pitch
        break
      }
    }
  }

  return {
    camera, resize, update, setLevel, turn, settle,
    drag(dx, dy) {
      desiredYaw -= dx * 0.009
      desiredPitch = MathUtils.clamp(desiredPitch + dy * 0.006, settings.minPitch ?? -0.67, 0.88)
    },
    reset() {
      desiredYaw += Math.atan2(Math.sin(settings.yaw - desiredYaw), Math.cos(settings.yaw - desiredYaw))
      desiredPitch = settings.pitch
    },
  }
}
