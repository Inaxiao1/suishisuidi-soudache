import test from 'node:test'
import assert from 'node:assert/strict'
import { gearOf, compatible, levels, gearId } from '../src/kitCatalog.js'
import { gameStats } from '../src/simulation/gameStats.js'
import { attributeSummary } from '../src/fitting/attributes.js'
import { storage, workshopView } from '../src/online/lobbyStock.js'
import { readEditor } from '../src/online/editor.js'
import { loadProfile } from '../src/application/profile.js'
import { outfit } from '../src/kit.js'
import { deposit } from '../src/cargo.js'

function stateOf(html) {
  const raw = html.match(/data-attr-state='([^']+)'/)
  assert.ok(raw)
  return JSON.parse(raw[1])
}
test('每种在库主装备的属性摘要都包含六条主属性和六项附加值', () => {
  assert.equal(attributeSummary({ weapon: 0 }), '')
  assert.equal(attributeSummary({ weapon: 'bad' }), '')
  for (let weapon = 1; weapon <= levels.weapon; weapon++) {
    const stats = gameStats({ weapon })
    const html = attributeSummary({ weapon })
    assert.equal((html.match(/class="ga-line"/g) || []).length, 6)
    assert.equal((html.match(/class="ga-secondary"/g) || []).length, 6)
    assert.ok(html.includes('>' + stats.rpm + ' RPM</span>'))
    assert.ok(html.includes('>' + stats.capacity + '</span>'))
    assert.equal(html.includes('data-attr-module'), false)
    assert.equal(html.includes('data-attr-reset'), true)
    assert.equal(html.includes('class="ga-delta"'), false)
    assert.doesNotMatch(html, /NaN|undefined|Infinity/)
    assert.doesNotMatch(html.replace(/<[^>]+>/g, ''), /[\/／]/u)
  }
})
test('属性摘要仅复制型号，不会泄露交易或仓库信息，原组合比较仅限同型号', () => {
  const gear = { weapon: 1, device: 2, uid: 'not-for-ui', credits: 232938, mark: 'not-for-ui' }
  const frozen = Object.freeze({ ...gear })
  const html = attributeSummary(frozen, { base: { weapon: 2, optic: 1 }, compact: true })
  const state = stateOf(html)
  assert.deepEqual(state.gear, gearOf({ gear }))
  assert.deepEqual(state.base, gearOf({ gear: { weapon: 1 } }))
  assert.equal(state.folded, true)
  assert.equal(html.includes('data-attr-module'), compatible(1, 'device', 2))
  assert.doesNotMatch(html, /not-for-ui|232938/)
  assert.deepEqual(frozen, gear)
  const same = attributeSummary(gear, { base: gear })
  assert.doesNotMatch(same, /class="ga-delta"/)
})
test('预改装台显示原件对比，仓库按同款实物分别呈现已装配的组合', () => {
  const { profile: q } = loadProfile()
  const first = outfit(q)
  const draft = structuredClone(first)
  draft.gear.optic = 2
  const model = {
    data: { profile: q },
    view: 'workshop',
    draft: first,
    editor: { slot: 'optic', plan: draft },
  }
  model.report = readEditor(model)
  const before = structuredClone(q)
  const a = workshopView(model).identity
  assert.equal(stateOf(a).gear.optic, 2)
  assert.equal(stateOf(a).base.optic, 0)
  assert.match(a, /class="ga-delta"/)
  model.editor.original = true
  const b = workshopView(model).identity
  assert.equal(stateOf(b).gear.optic, 0)
  assert.doesNotMatch(b, /class="ga-delta"/)
  assert.deepEqual(before, q)
  for (const tier of [1, 2]) {
    deposit(q, gearId('weapon', 1), { attached: { optic: { id: gearId('optic', tier) } } })
    model.index = q.stash.length - 1
    model.drawer = 'item'
    const state = stateOf(storage(model))
    assert.equal(state.gear.optic, tier)
    assert.equal(state.folded, true)
  }
})
