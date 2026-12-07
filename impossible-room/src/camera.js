import { MathUtils, OrthographicCamera, Vector3 } from 'three'
import { VIEW_ANGLE, VIEW_PITCH } from './level.js'

export const MAX_ZOOM = 3

export function makeCamera(reducedMotion) {
  const camera = new OrthographicCamera(-10, 10, 7, -7, 0.1, 145)
  const focus = new Vector3()
  let settings
  let yaw, pitch, desiredYaw, desiredPitch
  let width = 1, height = 1
  let zoom = 1, offsetX = 0, offsetY = 0

  function resize(w, h) {
    width = w
    height = h
    const ratio = Math.max(1, w) / Math.max(1, h)
    const portrait = ratio < 1
    const span = settings?.span ?? 5.9
    const halfH = Math.max(span + 0.2, (span + (portrait ? 0.65 : 1)) / ratio)
    const halfW = halfH * ratio
    const x = portrait ? 0 : -halfW * (ratio > 1.35 ? 0.15 : 0.08)
    const y = portrait ? 0.10 : -0.12
    const zoomW = halfW / zoom, zoomH = halfH / zoom
    offsetX = MathUtils.clamp(offsetX, zoomW - halfW, halfW - zoomW)
    offsetY = MathUtils.clamp(offsetY, zoomH - halfH, halfH - zoomH)
    Object.assign(camera, {
      left: x + offsetX - zoomW, right: x + offsetX + zoomW,
      top: y + offsetY + zoomH, bottom: y + offsetY - zoomH,
    })
    camera.updateProjectionMatrix()
  }

  function adjustZoom(factor, fromX = 0.5, fromY = 0.5, toX = fromX, toY = fromY) {
    const next = MathUtils.clamp(zoom * factor, 1, MAX_ZOOM)
    const scale = zoom / next
    // Hold the camera-plane point under the old centroid at the new centroid.
    offsetX += (camera.right - camera.left) * (fromX - 0.5 - (toX - 0.5) * scale)
    offsetY -= (camera.top - camera.bottom) * (fromY - 0.5 - (toY - 0.5) * scale)
    zoom = next
    resize(width, height)
  }

  function resetZoom() {
    zoom = 1
    resize(width, height)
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
    resetZoom()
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
    camera, resize, update, setLevel, turn, settle, adjustZoom, resetZoom,
    get zoom() { return zoom },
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
