import { ammunition } from '../src/content/ammunition.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { validateGeometry } from '../tools/pack-map.mjs'
import { currentMap as map, defineMap, containerId, zone } from '../src/content/maps/index.js'
import { dispatch, loadCases, chance } from '../src/dispatch.js'
import { elevation, inside } from '../src/valley.js'

const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
test('地图可直接由 Node 读取，整个依赖树不加载 Three、浏览器渲染器或游戏入口', async () => {
  const entry = fileURLToPath(new URL('../src/content/maps/index.js', import.meta.url))
  const { metafile } = await build({
    entryPoints: [entry],
    platform: 'node',
    bundle: true,
    write: false,
    metafile: true,
  })
  for (const file of Object.keys(metafile.inputs)) {
    assert.doesNotMatch(file, /node_modules|\/(world|game|render|stage|raid)\.js$/)
  }
  assert.equal(typeof document, 'undefined')
  assert.equal(map.id, 'spillway-17')
  assert.equal(map.version, 8)
  assert.deepEqual(
    [map.entries.length, map.exits.length, map.buildings.length, map.containers.length],
    [10, 9, 36, 401],
  )
  assert.equal(new Set(map.containers.map((c) => c.id)).size, 401)
  assert.equal(map.points.length, 401)
  for (const [i, c] of map.containers.entries()) {
    const [x, z, name, base = 0, bonus] = map.points[i]
    const {room, reverse, ...address} = c
    assert.deepEqual(address, { id: c.id, x, z, name, base, bonus })
    assert.equal(containerId({ x, z, base }), c.id)
    assert.ok(inside(x, z))
  }
  assert.deepEqual(map.desks, [96, 101, 205, 108, 113, 115, 237, 247, 253, 261, 137, 139])
})

test('地图定义拒绝重复标识、重叠箱位、越界坐标和悬空引用', () => {
  function reject(patch, error) {
    assert.throws(() => defineMap({ ...map, ...patch }), error)
  }
  const box = map.containers[0]
  reject({ version: 0 }, /invalid version/)
  reject({ containers: [...map.containers, box] }, /duplicate container/)
  reject({ containers: [...map.containers, { ...box, id: 'other' }] }, /duplicate socket/)
  reject({ containers: [{ ...box, x: 900 }, ...map.containers.slice(1)] }, /invalid container position/)
  reject({ containers: [{ ...box, name: '未知' }, ...map.containers.slice(1)] }, /unknown loot pool/)
  reject({ links: [['01', 'XX', 'x']] }, /building link/)
  reject({ quest: { core: 'missing' } }, /unknown container/)
  reject({ readers: { ...map.readers, 71: 'missing' } }, /unknown container/)
  reject({ routes: [['71', '测试', ['kit', 'kit', 'kit'], 'Z']] }, /unknown delivery exit/)
  reject({ routes: [['72', '测试', ['kit', 'kit', 'missing'], 'C']] }, /unknown freight item/)
})

test('箱位重新排序后，验收台、首批必出、门卡和任务物资均由固定标识定位', () => {
  const reversed = defineMap({ ...map, containers: [...map.containers].reverse() })
  assert.deepEqual(
    reversed.desks.map((i) => reversed.containers[i].id),
    map.desks.map((i) => map.containers[i].id),
  )
  const cases = loadCases(reversed.containers, dispatch(1234))
  for (const c of cases) {
    if (map.guaranteed.includes(c.id)) assert.equal(chance(c), 1)
    if (c.id === map.quest.pass) assert.equal(c.contents[0], 'pass')
    if (c.id === map.quest.core) assert.equal(c.contents[0], 'core')
  }
  assert.equal(chance({ name: '勘测包', base: 0, x: 31, z: 99 }, 0), 0.61)
})

test('地图坐标、地形、区域名称和扩展目录的整局掉落序列可复现', () => {
  // v4 preserves socket IDs and ordering but moves exposed finds into rooms.
  assert.equal(
    digest([map.points, map.buildings, map.entries, map.exits, map.patrolRoutes, map.shafts]),
    'a19f729bfc499986f801e1a01d559e473bcb90ea09e539d0e05d308dc45cf06e',
  )
  const terrain = []
  for (let x = -550; x <= 550; x += 13)
    for (let z = -550; z <= 550; z += 11)
      for (const y of [0, 4.2, -6]) terrain.push([inside(x, z), elevation(x, z), zone(x, z, y)])
  assert.equal(digest(terrain), '38c400810d1a00342b649c9a158a1df58e0f916cdf1e85c1e974c31600086f11')
  const seeds = [0, 1, 2, 999, 1324, 0xdeadbeef, 0xffffffff, 892345, 0x718301]
  const runs = seeds.map((seed) => {
    const m = dispatch(seed)
    return [
      m,
      loadCases(map.containers, m).map((c) => [
        c.x,
        c.z,
        c.name,
        c.base,
        c.bonus,
        c.chance,
        c.contents.map(id => ammunition[id] ? 'ammo' : id),
        c.shipment,
        c.opened,
      ]),
    ]
  })
  assert.equal(digest(runs), 'd327035dbf23bccb2b750584bd93480ace2822e7bd85cfa2411558409a945023')
})

test('完整碰撞快照与当前地图身份、箱位和楼层一致', () => {
  const path = new URL(`../server/maps/${map.id}.v${map.version}.json.gz`, import.meta.url)
  const data = JSON.parse(gunzipSync(readFileSync(path)))
  assert.deepEqual(Object.keys(data), ['mapId', 'version', 'boxes', 'steps'])
  assert.equal(data.mapId, map.id)
  assert.equal(data.version, map.version)
  validateGeometry(data)
  assert.throws(() => validateGeometry({ ...data, version: map.version + 1 }), /地图版本/)
  assert.throws(() => validateGeometry({ ...data, boxes: [] }), /碰撞盒/)
  assert.throws(() => validateGeometry({ ...data, extra: {} }), /额外字段/)
  const sockets = data.boxes.filter((b) => b.socket)
  assert.deepEqual(sockets.map((b) => b.socket), map.containers.map((c) => c.id))
  assert.ok(new Set(sockets.map((b) => b.w)).size > 5)
  assert.deepEqual(
    sockets.map((b) => [b.x, b.z, b.y]),
    map.containers.map((c) => [c.x, c.z, c.base]),
  )
  sockets[0].y += 0.3
  assert.throws(() => validateGeometry(data), /物资箱位置/)
})

test('每个出口都在不规则地图外缘，撤离圈、出生点和物资区之间留出转移距离', () => {
  for (const { x, z, id, mode } of map.exits) {
    const distances = map.perimeter.map(([a, b], i) => {
      const [c, d] = map.perimeter[(i + 1) % map.perimeter.length]
      const u = c - a, v = d - b
      const t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / (u * u + v * v)))
      return Math.hypot(x - a - u * t, z - b - v * t)
    })
    const edge = Math.min(...distances)
    const nearest = (list) => Math.min(...list.map((p) => Math.hypot(p.x - x, p.z - z)))
    assert.ok(edge >= 12 && edge <= 60, id + ' 距离边界 ' + edge)
    assert.ok(nearest(map.containers) >= 40, id + ' 物资过近')
    assert.ok(nearest(map.entries) >= (mode ? 70 : 130), id + ' 出生点过近')
  }
})
