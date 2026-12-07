import * as T from 'three'

export function makeTraveler(scene) {
  const body = new T.Group()
  body.scale.setScalar(1.18)
  const at = new T.Group()
  at.add(body)
  scene.add(at)
  const cloth = new T.MeshStandardMaterial({ color: 0x263454, roughness: 0.87 })
  const coat = new T.MeshStandardMaterial({ color: 0x544b87, roughness: 0.71 })
  const face = new T.MeshStandardMaterial({ color: 0xffdbc7, roughness: 0.64 })
  const light = new T.MeshBasicMaterial({ color: 0xffd1a1 })
  const scarf = new T.MeshStandardMaterial({ color: 0xfba997, emissive: 0x6a2d43, roughness: 0.9 })
  function part(geometry, material, x, y, z, parent = body) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }

  part(new T.CylinderGeometry(0.119, 0.21, 0.31, 12), coat, 0, 0.34, 0)
  const skull = part(new T.SphereGeometry(0.169, 20, 14), cloth, 0, 0.60, -0.025)
  skull.scale.set(1, 1.05, 0.91)
  const visor = part(new T.SphereGeometry(0.114, 18, 12), face, 0, 0.596, 0.087)
  visor.scale.set(1.13, 0.72, 0.43)
  for (const x of [-0.036, 0.036]) part(new T.SphereGeometry(0.013, 8, 6), cloth, x, 0.600, 0.131)
  part(new T.TorusGeometry(0.126, 0.033, 10, 24), scarf, 0, 0.471, 0.012).rotation.x = Math.PI / 2
  const tail = part(new T.BoxGeometry(0.072, 0.221, 0.024), scarf, -0.114, 0.374, -0.139)
  tail.rotation.z = -0.45
  const lantern = new T.Group()
  lantern.position.set(0.23, 0.29, 0.0)
  body.add(lantern)
  part(new T.OctahedronGeometry(0.074), light, 0, 0, 0, lantern)
  part(new T.TorusGeometry(0.094, 0.012, 6, 18), scarf, 0, 0, 0, lantern)
  const pocketGlow = new T.PointLight(0xffb983, 0.65, 1.3)
  lantern.add(pocketGlow)
  const shoes = [-0.083, 0.083].map(x => part(new T.CapsuleGeometry(0.044, 0.069, 4, 8), cloth, x, 0.093, 0))

  return {
    object: at,
    animate(time, walking) {
      const step = walking ? time * 13 : 0
      body.position.y = 0.023 + (walking ? 0.041 * Math.abs(Math.sin(step)) : 0.012 * Math.sin(time * 3))
      body.rotation.z = 0.028 * Math.sin(step)
      shoes.forEach((shoe, i) => {
        shoe.position.z = 0.087 * Math.sin(step + Math.PI * i)
        shoe.rotation.x = 0.31 * Math.sin(step + Math.PI * i)
      })
      tail.rotation.x = 0.22 * Math.sin(time * 5) + (walking ? 0.36 : 0.06)
      lantern.rotation.z = 0.21 * Math.sin(step)
    },
  }
}
