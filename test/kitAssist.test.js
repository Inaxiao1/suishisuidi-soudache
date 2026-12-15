import test from 'node:test'
import assert from 'node:assert/strict'
import { base, newPlayer, deploy, recoverInterrupted, settle } from '../src/rules.js'
import { initOutpost } from '../src/outpost.js'
import { catalog, deposit } from '../src/cargo.js'
import { settleExchange } from '../src/exchange.js'
import { gearOf, gearId, parts } from '../src/kitCatalog.js'
import { applyKit, decodeKit, encodeKit, initGear, kitQuote, outfit, storedKits } from '../src/kit.js'
import { benchAction, benchPage, wearRail } from '../src/kitUI.js'

const reload = (q) => JSON.parse(JSON.stringify(q))
const gear = (v = {}) => ({ ...gearOf(null), ...v })

function opening() {
  const q = initOutpost(base())
  initGear(q, true)
  catalog(q)
  settleExchange(q)
  return q
}

test('旧饰品按各级原值逐件折现，保留未改物资的标签、现有护具、耐久和收藏选择', () => {
  const q = initOutpost(base())
  q.gear = { shell: 1, tag: 1, charm: 1, light: 1, vest: 2, helmet: 3, pack: 2, rig: 1 }
  q.condition = { vest: 0, helmet: 40 }
  q.collection = { primary: 9, sidearm: 31, special: 26, melee: 35 }
  q.stash = ['modshell2', 'wire', 'modtag2', 'modvest3', 'modshell2']
  q.prepared = ['modlight2', 'aid']
  q.secured = ['watch', 'modcharm2']
  q.layout = {
    stash: [{ locked: true }, { source: 'raid', locked: true }, {}, { condition: 62, bound: true }, {}],
    prepared: [{}, { source: 'market', bound: true }],
    secured: [{ source: 'raid' }, {}],
  }
  q.inbox = [{ id: 'modshell3' }, { id: 'cell', source: 'raid' }, { id: 'modlight3' }]
  const order = (serial, id, price, term) => ({
    serial,
    id,
    price,
    term,
    round: 0,
    expiry: term,
    item: { id, source: 'raid' },
  })
  const active = order(2, 'modvest1', 1800, 3)
  q.exchange = {
    round: 0,
    sequence: 3,
    orders: [order(1, 'modtag3', 13001, 3), active, order(3, 'modcharm3', 13000, 1)],
  }
  const items = 810 + 650 + 600 + 720 + 2900 * 2 + 2200 + 2450 + 2950 + 11800 + 9600 + 8150 + 9500
  const hold = 261 + 260
  const refund = items + hold
  assert.equal(initGear(q), refund)
  assert.equal(q.equipmentVersion, 2)
  assert.equal(q.retiredCredit, refund)
  assert.equal(q.credits, base().credits + refund)
  assert.deepEqual(q.gear, gear({ weapon: 10, sidearm: 4, vest: 2, helmet: 3, pack: 2, rig: 1 }))
  assert.deepEqual(q.collection, { primary: 9, sidearm: 31, special: 26, melee: 35 })
  assert.deepEqual(q.condition, { vest: 0, helmet: 40 })
  assert.deepEqual(q.stash, ['wire', 'modvest3'])
  assert.deepEqual(q.prepared, ['aid'])
  assert.deepEqual(q.secured, ['watch'])
  assert.deepEqual(q.layout, {
    stash: [
      { source: 'raid', locked: true },
      { condition: 62, bound: true },
    ],
    prepared: [{ source: 'market', bound: true }],
    secured: [{ source: 'raid' }],
  })
  assert.deepEqual(q.inbox, [{ id: 'cell', source: 'raid' }])
  catalog(q)
  settleExchange(q)
  assert.deepEqual(q.exchange.orders, [active])
  assert.equal(q.layout.stash[1].condition, 62)
  const loaded = reload(q),
    before = structuredClone(loaded)
  assert.equal(initGear(loaded), 0)
  assert.deepEqual(loaded, before)
})

test('中断的旧行动只补偿保险箱里的旧饰品，不补发起始装备或重复结算', () => {
  const q = initOutpost(base())
  q.collection = { primary: 12, sidearm: 29 }
  q.pending = {
    kills: 1,
    gear: { shell: 3, tag: 1, helmet: 1 },
    secured: ['modtag1', 'modhelmet2'],
    layout: { secured: [{ source: 'raid' }, { source: 'raid', condition: 51 }] },
  }
  assert.equal(initGear(q), 650)
  catalog(q)
  assert.deepEqual(q.pending.secured, ['modhelmet2'])
  assert.deepEqual(q.pending.layout.secured, [{ source: 'raid', condition: 51 }])
  assert.deepEqual(q.gear, gear())
  const report = recoverInterrupted(q)
  assert.deepEqual(report.recovered, ['modhelmet2'])
  assert.equal(q.layout.stash[0].condition, 51)
  assert.equal(q.credits, base().credits + 650)
  assert.equal(q.runs, 1)
  const loaded = reload(q)
  assert.equal(initGear(loaded), 0)
  assert.equal(recoverInterrupted(loaded), null)
  assert.deepEqual(loaded, reload(q))
})

test('新旧方案与上次带入可混存，旧码只保留原有效栏，读档时不自动购买或应用', () => {
  const q = initOutpost(base())
  q.kitPlans = ['DL17-01-31230213', 'DL2-19-32115613', '', 'DL17-25-11111111']
  q.lastKit = 'dl17-24-33331230'
  const legacy = { gear: gear({ weapon: 1, vest: 2, rig: 1, pack: 3 }) }
  const modern = {
    gear: gear({
      weapon: 19,
      sidearm: 3,
      mag: 2,
      muzzle: 1,
      support: 1,
      helmet: 5,
      vest: 6,
      rig: 1,
      pack: 3,
    }),
  }
  assert.deepEqual(storedKits(q), [legacy, modern, null, null])
  assert.deepEqual(decodeKit('  DL17-01-00000213  '), legacy)
  assert.equal(initGear(q), 0)
  assert.deepEqual(q.kitPlans, ['DL2-01-00000213', 'DL2-19-32115613', '', ''])
  assert.equal(q.lastKit, 'DL2-24-00001230')
  assert.equal(encodeKit(outfit(q)), 'DL2-01-00000000')
  assert.equal(q.credits, base().credits)
  assert.deepEqual(q.stash, [])
  assert.deepEqual(storedKits(reload(q)), [legacy, modern, null, null])
  catalog(q)
  const quote = kitQuote(q, modern)
  assert.ok(quote.cost > q.credits)
  assert.equal(quote.ready, false)
  assert.equal(applyKit(q, modern, quote), false)
  assert.equal(q.credits, base().credits)
})

test('新档只发放一次起始物品，失利后空装出发会覆盖上次带入', () => {
  const q = opening()
  assert.deepEqual(q.gear, gear({ weapon: 1 }))
  const wanted = decodeKit('DL2-01-00001111')
  assert.ok(applyKit(q, wanted, kitQuote(q, wanted)))
  const p = newPlayer(q)
  deploy(q, p)
  settle(q, p, false)
  assert.equal(q.lastKit, encodeKit(wanted))
  const loaded = reload(q)
  assert.equal(initGear(loaded), 0)
  assert.deepEqual(loaded.gear, gear())
  deploy(loaded, newPlayer(loaded))
  assert.equal(loaded.lastKit, 'DL2-00-00000000')
})

function view(q, page, extra = {}) {
  const s = { page, raid: { profile: q }, ...extra }
  const messages = []
  const call = (action, raw) =>
    assert.ok(
      benchAction(s, action, raw, {
        go(destination) {
          s.page = destination
        },
        info(message) {
          messages.push(message)
        },
        done() {},
        repaint() {},
      }),
      action,
    )
  return { s, call, messages }
}

test('大厅跨栏试装、保存和读取不扣款，核对后只支付一次，穿戴状态同步', () => {
  const q = opening(),
    before = structuredClone(q)
  const { s, call } = view(q, 'ready')
  call('bench')
  for (const k of ['helmet', 'mag', 'pack']) {
    call('ktSlot', k)
    call('ktTry', '1')
    assert.ok(benchPage(s).includes(parts[gearId(k, 1)].name))
  }
  const chosen = gear({ weapon: 1, mag: 1, helmet: 1, pack: 1 })
  assert.deepEqual(s.bench.gear, chosen)
  assert.deepEqual(q, before)
  call('ktPlans')
  call('ktSave', '0')
  assert.deepEqual(storedKits(q)[0], { gear: chosen })
  call('ktClose')
  call('ktReset')
  assert.deepEqual(s.bench.gear, before.gear)
  call('ktPlans')
  assert.ok(benchPage(s).includes(encodeKit({ gear: chosen })))
  call('ktLoad', '0')
  call('ktReview')
  assert.equal(s.bench.modal, 'review')
  const price = s.bench.ticket.cost
  assert.ok(price > 0 && price <= before.credits)
  assert.equal(q.credits, before.credits)
  assert.match(benchPage(s), /确认支付/)
  call('ktApply')
  assert.deepEqual(q.gear, chosen)
  assert.equal(q.credits, before.credits - price)
  assert.equal(q.exchange.history.length, 3)
  assert.match(wearRail(s), /耐久 100%/)
  const paid = structuredClone(q)
  call('ktApply')
  assert.deepEqual(q, paid)
  call('ktLeave')
  assert.equal(s.page, 'ready')
})

test('交易所单件试装可撤销，跨期后拒绝直接确认旧价并要求重新核对', () => {
  const q = opening(),
    before = structuredClone(q)
  const { s, call, messages } = view(q, 'exchange')
  const item = gearId('helmet', 1)
  call('bench', item)
  assert.equal(s.bench.slot, 'helmet')
  assert.equal(s.bench.gear.helmet, 1)
  call('ktLeave')
  assert.equal(s.bench.modal, 'leave')
  call('ktDiscard')
  assert.equal(s.page, 'exchange')
  assert.deepEqual(q, before)
  call('bench', item)
  call('ktReview')
  q.runs++
  settleExchange(q)
  const stale = structuredClone(q)
  call('ktApply')
  assert.deepEqual(q, stale)
  assert.match(messages.at(-1), /重新核对/)
  call('ktReview')
  const price = s.bench.ticket.cost
  call('ktApply')
  assert.equal(q.gear.helmet, 1)
  assert.equal(q.credits, stale.credits - price)
})

test('从仓库试装指定护具，核对和应用均使用手选的耐久副本', () => {
  const q = opening(),
    id = gearId('vest', 2)
  assert.ok(deposit(q, id, { condition: 92 }))
  assert.ok(deposit(q, id, { condition: 31 }))
  const { s, call } = view(q, 'stash', { pick: { zone: 'stash', i: 1 } })
  call('bench', id)
  assert.equal(s.bench.pick.vest, 1)
  const preview = benchPage(s)
  assert.ok(preview.includes('耐久 31%'), '卡片应展示仓库手选的那件护具')
  assert.ok(!preview.includes('耐久 92%'), '卡片不应展示另一件同款的最高耐久')
  call('ktReview')
  assert.equal(s.bench.ticket.cost, 0)
  assert.equal(s.bench.ticket.condition.vest, 31)
  call('ktApply')
  assert.deepEqual(q.stash, [id])
  assert.equal(q.layout.stash[0].condition, 92)
  assert.equal(q.condition.vest, 31)
  assert.match(wearRail(s), /耐久 31%/)
  call('ktLeave')
  assert.equal(s.page, 'stash')
})

test('主栏清空时同步撤销关联试装，放弃修改不会改变已备物资或正在编辑的清单', () => {
  const q = opening(),
    before = structuredClone(q)
  const draft = { ids: ['aid', 'aid', 'plate'], name: '出发前' }
  const { s, call } = view(q, 'loadout', { lo: { draft } })
  call('bench', 'helmet')
  assert.equal(s.bench.role, true)
  assert.deepEqual(s.bench.draft, draft)
  assert.notEqual(s.bench.draft.ids, draft.ids)
  call('ktTry', '2')
  for (const k of ['mag', 'muzzle', 'support']) {
    call('ktSlot', k)
    call('ktTry', '1')
    assert.equal(s.bench.gear[k], 1)
  }
  call('ktSlot', 'weapon')
  call('ktTry', '0')
  assert.deepEqual(s.bench.gear, gear({ helmet: 2 }))
  call('ktSlot', 'mag')
  call('ktTry', '1')
  assert.equal(s.bench.slot, 'weapon')
  assert.equal(s.bench.gear.mag, 0)
  call('ktLeave')
  assert.equal(s.bench.modal, 'leave')
  call('ktDiscard')
  assert.equal(s.page, 'loadout')
  assert.deepEqual(s.bench.draft, draft)
  assert.deepEqual(q, before)
})

test('从交易所接续成色，按改装台最终成色扣对应库存，保存的方案不复制物品', () => {
  const q = opening()
  const { s, call } = view(q, 'exchange', { exTab: 'buy', exLife: 55 })
  call('bench', 'modvest2')
  assert.equal(kitQuote(q, s.bench).condition.vest, 55)
  call('ktDetails')
  assert.match(benchPage(s), /单次抽取概率/)
  assert.match(benchPage(s), /补给箱/)
  call('ktLife', '85')
  call('ktClose')
  call('ktReview')
  assert.equal(s.bench.ticket.cost, 9065)
  call('ktApply')
  assert.equal(q.condition.vest, 85)
  assert.equal(q.credits, 935)
  assert.deepEqual(q.exchange.purchased, { 'modvest2@85': 1 })
  assert.equal(newPlayer(q).armor, 30)
})
test('库存与来源只可选同一格位的同款未锁定实物，支持切换同级护具', () => {
  const q = opening()
  for (const condition of [31, 76, 90]) deposit(q, 'modvest2', { condition })
  q.layout.stash[2].locked = true
  const { s, call } = view(q, 'ready')
  call('bench')
  call('ktSlot', 'vest')
  call('ktTry', '2')
  call('ktDetails')
  assert.match(benchPage(s), /2 件可用/)
  assert.equal(kitQuote(q, s.bench).condition.vest, 76)
  call('ktUseCopy', '2')
  assert.equal(s.bench.modal, 'stock')
  call('ktUseCopy', '0')
  assert.equal(kitQuote(q, s.bench).condition.vest, 31)
  call('ktReview')
  call('ktApply')
  assert.equal(q.condition.vest, 31)
  call('ktDetails')
  call('ktUseCopy', '0')
  assert.equal(kitQuote(q, s.bench).condition.vest, 76)
  call('ktDetails')
  call('ktOnBody')
  assert.equal(kitQuote(q, s.bench).changed, false)
})
