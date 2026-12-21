import * as T from 'three'

// Lightweight 3D tactical boundary ribbons + center capture beacon for Arena modes (1v1 / 3v3).
export function createArenaVisuals(scene) {
  const root = new T.Group()
  root.visible = false
  scene.add(root)

  const wallMat = new T.MeshBasicMaterial({
    color: 0xe8836b,
    transparent: true,
    opacity: 0.04,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const wallEdgeMat = new T.MeshBasicMaterial({
    color: 0xf49c81,
    transparent: true,
    opacity: 0.28,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const ringMat = new T.MeshBasicMaterial({
    color: 0x8eaabb,
    transparent: true,
    opacity: 0.3,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const beaconMat = new T.MeshBasicMaterial({
    color: 0x8eaabb,
    transparent: true,
    opacity: 0.08,
    side: T.DoubleSide,
    depthWrite: false,
  })

  const wallGeos = []
  let walls = []
  let ringMesh = null
  let beaconMesh = null
  let builtZone = null

  function clearZone() {
    for (const obj of walls) root.remove(obj)
    walls = []
    for (const g of wallGeos) g.dispose()
    wallGeos.length = 0
    if (ringMesh) {
      root.remove(ringMesh)
      ringMesh.geometry.dispose()
      ringMesh = null
    }
    if (beaconMesh) {
      root.remove(beaconMesh)
      beaconMesh.geometry.dispose()
      beaconMesh = null
    }
    builtZone = null
  }

  function buildZone(arena) {
    clearZone()
    const { minX, maxX, minZ, maxZ } = arena.bounds
    const pt = arena.point
    const baseY = pt.y + 0.05
    const wallH = 0.42
    const w = maxX - minX
    const d = maxZ - minZ
    const cx = (minX + maxX) * 0.5
    const cz = (minZ + maxZ) * 0.5

    const makeWall = (len, x, z, rotY) => {
      const geo = new T.PlaneGeometry(len, wallH)
      wallGeos.push(geo)
      const mesh = new T.Mesh(geo, wallMat)
      mesh.position.set(x, baseY + wallH * 0.5, z)
      mesh.rotation.y = rotY
      root.add(mesh)
      walls.push(mesh)

      const edgeGeo = new T.PlaneGeometry(len, 0.055)
      wallGeos.push(edgeGeo)
      const edge = new T.Mesh(edgeGeo, wallEdgeMat)
      edge.position.set(x, baseY + 0.04, z)
      edge.rotation.y = rotY
      root.add(edge)
      walls.push(edge)

      const wireGeo = new T.PlaneGeometry(len, 0.025)
      wallGeos.push(wireGeo)
      const wire = new T.Mesh(wireGeo, wallMat)
      wire.position.set(x, baseY + 1.05, z)
      wire.rotation.y = rotY
      root.add(wire)
      walls.push(wire)
    }

    makeWall(w, cx, minZ, 0)
    makeWall(w, cx, maxZ, Math.PI)
    makeWall(d, minX, cz, Math.PI * 0.5)
    makeWall(d, maxX, cz, -Math.PI * 0.5)

    const ringGeo = new T.RingGeometry(Math.max(0.5, pt.radius - 0.16), pt.radius, 48)
    ringMesh = new T.Mesh(ringGeo, ringMat)
    ringMesh.rotation.x = -Math.PI * 0.5
    ringMesh.position.set(pt.x, pt.y + 0.07, pt.z)
    root.add(ringMesh)

    const beaconGeo = new T.CylinderGeometry(0.12, 0.22, 8.5, 16, 1, true)
    beaconMesh = new T.Mesh(beaconGeo, beaconMat)
    beaconMesh.position.set(pt.x, pt.y + 4.25, pt.z)
    root.add(beaconMesh)

    builtZone = arena.zoneId
  }

  function update(arena, playerPos, time = 0) {
    if (!arena?.bounds || !arena?.point) {
      root.visible = false
      return
    }
    if (builtZone !== arena.zoneId) buildZone(arena)
    root.visible = true

    const { minX, maxX, minZ, maxZ } = arena.bounds
    const edgeDist = playerPos
      ? Math.min(
          Math.abs(playerPos.x - minX),
          Math.abs(maxX - playerPos.x),
          Math.abs(playerPos.z - minZ),
          Math.abs(maxZ - playerPos.z),
        )
      : 20
    const near = Math.max(0, Math.min(1, 1 - edgeDist / 7))
    wallMat.opacity = 0.03 + near * 0.13
    wallEdgeMat.opacity = 0.22 + near * 0.42

    const pt = arena.point
    const pulse = 0.5 + 0.5 * Math.sin(time * (pt.contested ? 7.5 : 2.8))
    let color = 0x8eaabb
    let ringOp = 0.24
    let beamOp = 0.04
    if (pt.active) {
      if (pt.contested) {
        color = 0xffd179
        ringOp = 0.55 + pulse * 0.22
        beamOp = 0.12 + pulse * 0.08
      } else if (pt.owner && pt.owner === arena.mySquad) {
        color = 0x58c5f5
        ringOp = 0.62 + pulse * 0.18
        beamOp = 0.14 + pulse * 0.07
      } else if (pt.owner) {
        color = 0xf49c81
        ringOp = 0.62 + pulse * 0.18
        beamOp = 0.14 + pulse * 0.07
      } else {
        color = 0xffd179
        ringOp = 0.52 + pulse * 0.18
        beamOp = 0.1 + pulse * 0.06
      }
    }
    ringMat.color.setHex(color)
    beaconMat.color.setHex(color)
    ringMat.opacity = ringOp
    beaconMat.opacity = beamOp
  }

  function dispose() {
    clearZone()
    wallMat.dispose()
    wallEdgeMat.dispose()
    ringMat.dispose()
    beaconMat.dispose()
    root.removeFromParent()
  }

  return { update, dispose }
}
