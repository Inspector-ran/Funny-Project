import { Color, Matrix4, Vector3 } from 'three'

const viewProjection = new Matrix4()
const transform = new Matrix4()
const light = new Vector3(-0.43, 0.78, 0.45).normalize()
const warm = new Color(0xffdac5)
const cool = new Color(0x625078)
const pixel = new Color()
const normal = new Vector3()
const geometryCache = new WeakMap()

function prepare(geometry) {
  if (geometryCache.has(geometry)) return geometryCache.get(geometry)
  const position = geometry.attributes.position
  const index = geometry.index?.array
  const length = index?.length ?? position.count
  const faces = []
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (let i = 0; i < length; i += 3) {
    const ai = index ? index[i] : i
    const bi = index ? index[i + 1] : i + 1
    const ci = index ? index[i + 2] : i + 2
    a.fromBufferAttribute(position, ai)
    b.fromBufferAttribute(position, bi).sub(a)
    c.fromBufferAttribute(position, ci).sub(a)
    const n = b.cross(c).normalize()
    faces.push([ai * 3, bi * 3, ci * 3, n.x, n.y, n.z])
  }
  const prepared = { faces, positions: position.array }
  geometryCache.set(geometry, prepared)
  return prepared
}

// Both renderers use the same scene, orthographic camera and raycast targets.
export function makeCanvasRenderer() {
  const domElement = document.createElement('canvas')
  const context = domElement.getContext('2d')
  if (!context) throw new Error('Canvas 2D is unavailable')
  const cache = new WeakMap()
  let width = 1, height = 1, ratio = 1, frame
  let lastRender = 0
  let manualDraw = true
  let image, colors, depth

  function rasterTriangle(triangle) {
    const { ax, ay, az, bx, by, bz, cx, cy, cz, alpha, fill } = triangle
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5))
    const x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5))
    const y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
    const dx1 = bx - ax, dy1 = by - ay, dx2 = cx - ax, dy2 = cy - ay
    const invArea = 1 / (dx1 * dy2 - dy1 * dx2)
    const stepU = dy2 * invArea, stepV = -dy1 * invArea
    const dz1 = bz - az, dz2 = cz - az
    for (let y = y0; y <= y1; y++) {
      const row = y * width
      const px = x0 + 0.5 - ax, py = y + 0.5 - ay
      let u = (px * dy2 - py * dx2) * invArea
      let v = (dx1 * py - dy1 * px) * invArea
      for (let x = x0; x <= x1; x++, u += stepU, v += stepV) {
        if (u < -0.0001 || v < -0.0001 || u + v > 1.0001) continue
        const at = row + x
        const z = az + u * dz1 + v * dz2
        if (z > depth[at] + 0.000002) continue
        if (alpha >= 1) {
          depth[at] = z
          colors[at] = fill
        } else {
          const below = colors[at]
          const behindAlpha = (below >>> 24) / 255 * (1 - alpha)
          const opacity = alpha + behindAlpha
          const r = Math.round(((fill & 255) * alpha + (below & 255) * behindAlpha) / opacity)
          const g = Math.round(((fill >>> 8 & 255) * alpha + (below >>> 8 & 255) * behindAlpha) / opacity)
          const b = Math.round(((fill >>> 16 & 255) * alpha + (below >>> 16 & 255) * behindAlpha) / opacity)
          colors[at] = (Math.round(opacity * 255) << 24) | (b << 16) | (g << 8) | r
        }
      }
    }
  }

  function entryFor(object) {
    if (!cache.has(object)) {
      const { positions, faces } = prepare(object.geometry)
      cache.set(object, { positions, faces, projected: new Float32Array(positions.length) })
    }
    return cache.get(object)
  }

  function project(positions, dest, matrix) {
    const e = matrix.elements
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2]
      dest[i] = width * (0.5 + (e[0] * x + e[4] * y + e[8] * z + e[12]) * 0.5)
      dest[i + 1] = height * (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * 0.5)
      dest[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
    }
  }

  function render(scene, camera) {
    const now = performance.now()
    if (!manualDraw && now - lastRender < 39) return
    manualDraw = false
    lastRender = now
    scene.updateMatrixWorld()
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    depth.fill(Infinity)
    colors.fill(0)
    const translucent = []
    scene.traverseVisible((object) => {
      if (!object.isMesh && !object.isPoints) return
      transform.multiplyMatrices(viewProjection, object.matrixWorld)
      if (object.isPoints) {
        const position = object.geometry.attributes.position.array
        const size = object.geometry.attributes.size.array
        const projected = new Float32Array(position.length)
        project(position, projected, transform)
        for (let i = 0; i < size.length; i++) {
          const at = i * 3
          const x = Math.round(projected[at]), y = Math.round(projected[at + 1])
          if (projected[at + 2] < -1 || projected[at + 2] > 1 || x < 0 || x >= width || y < 0 || y >= height) continue
          const opacity = Math.floor(60 + size[i] * 110)
          colors[y * width + x] = opacity << 24 | 0xecd8f5
        }
        return
      }
      const material = object.material
      if (material.opacity < 0.08) return
      const { faces, positions, projected } = entryFor(object)
      project(positions, projected, transform)
      const tones = new Map()
      const base = material.color ?? material.uniforms.tint.value
      const alpha = material.isShaderMaterial ? 0.87 : material.opacity
      for (const [a, b, c, nx, ny, nz] of faces) {
        const ax = projected[a], ay = projected[a + 1]
        const bx = projected[b], by = projected[b + 1]
        const cx = projected[c], cy = projected[c + 1]
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if ((material.side !== 2 && area >= 0) || Math.abs(area) < 0.11) continue
        if (Math.max(ax, bx, cx) < 0 || Math.min(ax, bx, cx) > width ||
            Math.max(ay, by, cy) < 0 || Math.min(ay, by, cy) > height) continue
        const az = projected[a + 2], bz = projected[b + 2], cz = projected[c + 2]
        normal.set(nx, ny, nz).transformDirection(object.matrixWorld)
        const shade = material.isMeshStandardMaterial ? Math.round(10 * Math.max(0, light.dot(normal))) : 7
        if (!tones.has(shade)) {
          pixel.copy(base)
          if (material.isMeshStandardMaterial) {
            pixel.multiplyScalar(0.45 + shade * 0.075).lerp(shade > 3 ? warm : cool, 0.15)
          } else if (material.isShaderMaterial) {
            pixel.multiplyScalar(0.47 * material.uniforms.power.value + 0.20).lerp(cool, 0.27)
          }
          const rgb = pixel.getHex()
          tones.set(shade, 0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16))
        }
        const triangle = { ax, ay, az, bx, by, bz, cx, cy, cz, alpha, fill: tones.get(shade) }
        if (alpha >= 1) rasterTriangle(triangle)
        else translucent.push(triangle)
      }
    })

    translucent.sort((a, b) => (b.az + b.bz + b.cz) - (a.az + a.bz + a.cz))
    translucent.forEach(rasterTriangle)
    context.putImageData(image, 0, 0)
  }

  return {
    domElement, render,
    setPixelRatio(value) { ratio = Math.min(value, 1.2) },
    setSize(w, h) {
      const scale = Math.min(ratio, 1060 / Math.max(w, h))
      width = Math.max(1, Math.round(w * scale))
      height = Math.max(1, Math.round(h * scale))
      domElement.width = width
      domElement.height = height
      image = context.createImageData(width, height)
      colors = new Uint32Array(image.data.buffer)
      depth = new Float32Array(width * height)
      manualDraw = true
    },
    setAnimationLoop(callback) {
      function loop(now) {
        callback(now)
        frame = requestAnimationFrame(loop)
      }
      cancelAnimationFrame(frame)
      if (callback) frame = requestAnimationFrame(loop)
    },
  }
}
