import { partIcon } from './kitIcon.js'
import { stampName, readyProject, nextProject } from './outpost.js'
import { areaLabel } from './valley.js'
import { filters, tallyPay } from './dispatch.js'
import { entries, exitStatus } from './basin.js'
import { floorNames } from './atlas.js'
import { drawOps, opsPages, art } from './operations.js'
import { el, cash, clock } from './hud.js'
import { RAID_SECONDS } from './simulation/timing.js'
import { items, distance } from './rules.js'
import { exits } from './world.js'
import { icon } from './icons.js'

const keys = [
  ['移动', 'W A S D'],
  ['瞄准 / 攻击', '右键 / 左键'],
  ['冲刺', 'Shift'],
  ['跳跃', 'Space'],
  ['下蹲 / 冲刺滑铲', 'C'],
  ['侧倾', 'Q / E'],
  ['主武器 / 短刃', '1 / 2'],
  ['更换弹匣', 'R'],
  ['检视装备', 'I'],
  ['入场前试用装备', 'T'],
  ['试用时隐藏或显示界面', 'V'],
  ['搜索 / 全部收取', 'F / G'],
  ['拖动时旋转 / 快速转移', 'R / 右键'],
  ['保险箱校准', '空格'],
  ['背包', 'Tab'],
  ['区域验收登记', 'V'],
  ['急救', 'H'],
  ['战术地图', 'M'],
  ['暂停', 'Esc'],
  ['标记撤离点', '地图点击'],
]
const params = [
  ['sens', '视角灵敏度', 10, 150, 5],
  ['zoom', '开镜灵敏度', 20, 100, 5],
  ['motion', '镜头晃动', 0, 100, 5],
  ['fov', '垂直视野', 56, 86, 1],
  ['quality', '渲染比例', 65, 120, 5],
  ['volume', '音量', 0, 100, 5],
]
const rarity = ['#cbd7d4', '#78deb7', '#69b8ff', '#c2a1ff', '#ffc054', '#ff645e']
const price = (n) => '<span class="money">₡ ' + cash(n) + '</span>'
const button = (action, label, cls = '', disabled = false) =>
  '<button data-action="' +
  action +
  '" class="' +
  cls +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  label +
  '</button>'
const title = (name, sub, extra = '') =>
  '<div class="bar"><div><div class="eyebrow">随时随地搜打撤　/　' +
  sub +
  '</div><h1>' +
  name +
  '</h1></div><div class="row">' +
  extra +
  button('back', '返回 <kbd>Esc</kbd>') +
  '</div></div>'
const block = (name, content) => '<section class="block"><h2>' + name + '</h2>' + content + '</section>'
const cols = (a, b) =>
  '<div class="columns"><div class="panelCol">' + a + '</div><div class="panelCol">' + b + '</div></div>'
const stats = (arr) =>
  '<div class="stats">' +
  arr.map(([name, v]) => '<div class="muted"><b>' + v + '</b>' + name + '</div>').join('') +
  '</div>'
const controls = () =>
  '<div class="keys">' + keys.map(([a, b]) => '<div>' + a + '<kbd>' + b + '</kbd></div>').join('') + '</div>'
function recoveredGrid(arr, p, win, equipped = []) {
  const bagCount = win ? p.bag.length : 0
  return (
    '<div class="inventory">' +
    [...arr, ...equipped]
      .map((id, i) => {
        const onBody = i >= arr.length
        const safe = !onBody && i >= bagCount
        const pos = safe ? p.layout?.secured?.[i - bagCount] : p.layout?.bag?.[i]
        const [name, value, , tier, , tile] = items[id]
        const color = rarity[tier]
        return (
          '<button disabled class="item" style="--rarity:' +
          color +
          ';--tint:' +
          color +
          '30">' +
          (partIcon(id) || art(tile)) +
          '<b>' +
          name +
          '</b><small>' +
          cash(value) +
          '</small><em>' +
          (onBody ? '新获 · 穿戴' : pos?.brought ? '自带' : '新获') +
          (safe ? ' · 保险' : '') +
          '</em></button>'
        )
      })
      .join('') +
    '</div>'
  )
}
export function drawMenu(state) {
  const { raid, page, result } = state
  const { profile, p } = raid
  const panel = el('panel')
  panel.hidden = page === 'play' || opsPages.includes(page)
  el('hud').hidden = page !== 'play'
  drawOps(state)
  if (panel.hidden) return
  let html = ''
  if (page === 'pause' || page === 'settings') {
    const paused = page === 'pause'
    html =
      title(paused ? '行动暂停' : '游戏设置', paused ? 'PAUSED' : 'SETTINGS') +
      cols(
        block(
          '画面与操作',
          '<div class="settings">' +
            params
              .map(
                ([k, name, min, max, step]) =>
                  '<label>' +
                  name +
                  '<input type="range" data-setting="' +
                  k +
                  '" min="' +
                  min +
                  '" max="' +
                  max +
                  '" value="' +
                  profile.settings[k] +
                  '" step="' +
                  step +
                  '"><output>' +
                  profile.settings[k] +
                  '</output></label>',
              )
              .join('') +
            '</div>',
        ) +
          '<div class="actions">' +
          button('defaults', '恢复默认') +
          button('fullscreen', document.fullscreenElement ? '退出全屏' : '全屏') +
          '</div>',
        block('操作说明', controls()) +
          block(
            '行动规则',
            '<p>按 M 标记路线，在已开放的撤离区停留 5 秒。C 需门卡，E 需先在地下供电。倒计时结束或生命归零，身上装备和背包物资将遗失。保险箱保留其中的 2×2 格物品。合约为额外目标。</p>',
          ),
      ) +
      '<div class="foot">' +
      (paused ? button('abort', '放弃本局', 'danger') : '<p>设置将保存在本机浏览器。</p>') +
      button('back', paused ? '继续行动' : '完成', 'primary') +
      '</div>'
  } else if (page === 'confirm') {
    html =
      title('放弃本局', 'ABANDON') +
      '<p>放弃将失去身上装备和背包物资，保险箱内的物品会送回仓库。</p><div class="actions">' +
      button('abortNow', '确认放弃', 'danger') +
      button('pause', '返回暂停菜单', 'primary') +
      '</div>'
  } else if (page === 'map') {
    const pre = state.returnTo === 'ready'
    const to = raid.selectedExit || raid.waypoint
    const m = raid.manifest
    const tabs = (list, action, active) =>
      '<div class="chartTabs">' +
      list.map((t, i) => button(action + '-' + i, t, i === active ? 'chosen' : '')).join('') +
      '</div>'
    html =
      title(
        '峡谷水电站',
        'SECTOR 17　 /　 峡谷全域　' + areaLabel,
        '<span id="mapClock">' + clock(p.clock) + '</span>',
      ) +
      '<div class="mapbody"><div class="atlasPaper"><canvas width="1000" height="1000" id="bigmap"></canvas><output id="atlasTip" hidden><b></b><span></span></output>' +
      '<div class="planTools"><div class="planLookup"><input id="atlasQuery" type="search" aria-label="地图快速定位" placeholder="搜索地点、楼号、物资" autocomplete="off" maxlength="30" spellcheck="false"><div id="atlasMatches" hidden></div></div>' +
      (raid.layer === 0 ? button('survey', raid.schematic ? '查看实景' : '查看平面') : '') +
      (!raid.online && nextProject(profile) ? button('cert-' + nextProject(profile).site, '◇ 验收路线') : '') +
      '</div>' +
      tabs(filters, 'filter', raid.filter) +
      '</div><div class="atlasPanel">' +
      button(
        'freight',
        '<span>◈　' +
          m.name +
          '　·　' +
          m.site +
          '　' +
          raid.shipments +
          `/3<small>查齐撤离 +${cash(tallyPay)}　${m.destination} 点再加 ${cash(m.premium)}</small></span><b>` +
          (raid.via?.freight
            ? '取消货运线'
            : raid.shipments === 3
              ? '前往 ' + m.destination + ' 点　›'
              : '规划货运线　＋') +
          '</b>',
        'freight' + (raid.via?.freight ? ' chosen' : ''),
      ) +
      '<div class="atlasTop"><h2>楼层</h2><span>滚轮缩放　·　拖动平移　·　Shift 点击经停</span></div>' +
      tabs(floorNames, 'layer', raid.layer) +
      (pre
        ? '<div class="atlasTop"><h2>入场区域</h2><span>点击地图编号切换　·　' +
          entries[raid.entry].note +
          '</span></div>' +
          tabs(
            entries.map((a, i) => '<small>' + (i + 1) + '</small>' + a.name),
            'entry',
            raid.entry,
          )
        : '') +
      '<div class="atlasTop"><h2>撤离路线</h2><span>出口直线距离　·　停留 5 秒</span></div>' +
      '<div class="exitList">' +
      exits
        .map((e, i) =>
          button(
            'route-' + i,
            '<b>' +
              e.id +
              '</b><strong>' +
              e.name +
              '</strong><em>' +
              Math.round(distance(p, e)) +
              ' m</em><small id="condition' +
              e.id +
              '">' +
              (exitStatus(e, p, raid.power) || '已开放') +
              '</small>',
            'mapExit ' +
              (raid.selectedExit === e ? 'chosen' : '') +
              (e.mode ? ' limited' : '') +
              (m.destination === e.id ? ' consignment' : ''),
            e.mode === 'shift' && m.road !== e.id,
          ),
        )
        .join('') +
      '<div class="routeModes">' +
      [0, 1]
        .map((i) =>
          button(
            'travel-' + i,
            '<strong>' + (i ? '绕开热点' : '直接前往') + '</strong><small id="trip' + i + '"></small>',
            i === Number(!!raid.quiet) ? 'chosen' : '',
          ),
        )
        .join('') +
      '</div></div>' +
      '<div class="atlasLegend"><span>◆ 有货</span><span>◇ 待查</span><span class="money">◈ 货运</span><span>' +
      (raid.layer === 4
        ? p.synced
          ? '北岸已同步'
          : '查 北岸台账'
        : raid.quiet
          ? '红区 预计热点'
          : p.synced
            ? '北岸已同步'
            : '蓝点 地下入口') +
      '</span></div>' +
      '<div class="routeNote" id="routeNote"></div>' +
      '<div class="routeAction">' +
      (raid.via ? button('skip', raid.queue?.length ? '跳过此站' : '取消经停') : '') +
      button('unpin', '清除标记', '', !to && !raid.via) +
      button('back', pre ? '确认计划　›' : '返回行动　›', 'primary') +
      '</div></div></div>'
  } else if (page === 'result') {
    const { win, bonus, freight, recovered, found, value } = result
    html =
      '<div class="eyebrow">随时随地搜打撤　/　AFTER ACTION REPORT</div><div class="result ' +
      (win ? 'green' : 'danger') +
      '">' +
      (win ? '撤离成功' : !p.hp ? '行动失败' : !p.clock ? '撤离超时' : '放弃行动') +
      '</div>' +
      cols(
        block(
          '行动记录',
          stats([
            ['用时', clock(RAID_SECONDS - p.clock)],
            ['搜索', p.searches],
            ['击败', p.kills],
            ['搜获价值', cash(value)],
          ]),
        ) +
          block(
            win ? '物资已入库' : '行动损失',
            '<p>' +
              (win
                ? '带入返还 ' + result.returned + ' 件　·　保险箱内 ' + result.safe + ' 件'
                : '背包物品遗失，保险箱保留 ' + result.safe + ' 件') +
              '</p>' +
              (result.kit
                ? win
                  ? '<p>装备随身带回　' + result.kit.status + '</p>'
                  : '<p>枪械、配件与护具遗失　估值 ' + price(result.kit.value) + '</p>'
                : '') +
              (result.target ? '<p>◇ 基地所需材料　' + result.target + ' 件</p>' : '') +
              (result.verified.length
                ? '<p>已签发　' + result.verified.map(stampName).join('、') + '</p>'
                : p.inspections?.length
                  ? '<p>验收未生效 · 需成功撤离</p>'
                  : '') +
              (result.overflow ? '<p>仓库空间不足，' + result.overflow + ' 件转至收件区</p>' : '') +
              (result.exchange.sold || result.exchange.returned
                ? '<p>寄售成交 ' +
                  result.exchange.sold +
                  ' 件　+' +
                  cash(result.exchange.credits) +
                  '　到期 ' +
                  result.exchange.returned +
                  ' 件</p>'
                : '') +
              (bonus ? '<p>合约完成　+' + price(bonus) + '</p>' : '') +
              (freight
                ? '<p>' +
                  p.dispatch.name +
                  '　查齐 3 箱　+' +
                  price(tallyPay) +
                  '</p>' +
                  (freight > tallyPay
                    ? '<p>' + p.departed + ' 点交接奖励　+' + price(freight - tallyPay) + '</p>'
                    : '')
                : p.shipments
                  ? '<p>' +
                    p.dispatch.name +
                    '　' +
                    p.shipments +
                    '/3　' +
                    (win ? '未查齐' : '未撤离') +
                    '</p>'
                  : ''),
          ),
        block(
          '入库 ' +
            recovered.length +
            ' 件　/　新搜获 ' +
            found.length +
            ' 件' +
            (result.kit?.found?.length ? '（含穿戴 ' + result.kit.found.length + ' 件）' : ''),
          recovered.length || result.kit?.found?.length
            ? recoveredGrid(recovered, p, win, result.kit?.found)
            : '<p>本局未带出物资</p>',
        ),
      ) +
      '<div class="foot">' +
      button('stash', '物资仓库') +
      button('goGoal', readyProject(profile, profile.goal) ? '基地可扩建　›' : '行动基地') +
      button('loadout', '战前配装') +
      button('again', '再次行动', 'primary') +
      '</div>'
  }
  panel.innerHTML = html
  if (page === 'map') state.hud.drawMap(true)
}
