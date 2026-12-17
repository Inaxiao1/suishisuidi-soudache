import { keyHint, mobile } from './online/controls.js'
import { areaLabel } from './valley.js'
import { filters, tallyPay } from './dispatch.js'
import { entries, exitStatus } from './basin.js'
import { floorNames } from './atlas.js'
import { el, cash, clock } from './hud.js'
import { distance } from './rules.js'
import { exits } from './world.js'
import { nextProject } from './outpost.js'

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
  '<div class="bar"><div><div class="eyebrow">随时随地搜打撤 · ' +
  sub +
  '</div><h1>' +
  name +
  '</h1></div><div class="row">' +
  extra +
  button('back', '返回 <kbd>Esc</kbd>') +
  '</div></div>'

// Match UI only. The lobby owns all persistent menus and account edits.
export function drawMenu(state) {
  const { raid, page } = state
  const { profile, p } = raid
  const panel = el('panel')
  const ops = el('ops')
  panel.hidden = page !== 'map'
  ops.hidden = page !== 'decode'
  if (page === 'decode') {
    ops.className = 'screen-decode'
    ops.innerHTML =
      '<div class="op-dialog decoder"><div class="op-head">保险箱 · 信号校准<span class="space"></span><kbd>Esc</kbd></div>' +
      '<p>从左向右，当高亮列的绿色字符到达中线，点击锁定。</p><div class="tumbler"></div><div class="sheet-row">' +
      button('back', '退出') +
      button('stopDial', '锁定 '+keyHint('Space'), 'op-go') +
      '</div></div>'
  } else if (page === 'map') {
    const pre = state.returnTo === 'ready'
    const to = raid.selectedExit || raid.waypoint
    const m = raid.manifest
    const tabs = (list, action, active) =>
      '<div class="chartTabs">' +
      list.map((t, i) => button(action + '-' + i, t, i === active ? 'chosen' : '')).join('') +
      '</div>'
    panel.innerHTML =
      title(
        '峡谷水电站',
        '峡谷全域　' + areaLabel,
        '<span id="mapClock">' + clock(p.clock) + '</span>',
      ) +
      '<div class="mapbody"><div class="atlasPaper"><canvas width="1000" height="1000" id="bigmap"></canvas><output id="atlasTip" hidden><b></b><span></span></output>' +
      '<div class="planTools"><div class="planLookup"><input id="atlasQuery" type="search" aria-label="地图快速定位" placeholder="搜索地点、楼号、物资" autocomplete="off" maxlength="30" spellcheck="false"><div id="atlasMatches" hidden></div></div>' +
      (raid.layer === 0 ? button('survey', raid.schematic ? '查看实景' : '查看平面') : '') +
      (nextProject(profile) ? button('cert-' + nextProject(profile).site, '◇ 验收路线') : '') +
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
          ` 件，共 3 件<small>查齐撤离 +${cash(tallyPay)}　${m.destination} 点再加 ${cash(m.premium)}</small></span><b>` +
          (raid.via?.freight
            ? '取消货运线'
            : raid.shipments === 3
              ? '前往 ' + m.destination + ' 点　›'
              : '规划货运线　＋') +
          '</b>',
        'freight' + (raid.via?.freight ? ' chosen' : ''),
      ) +
      '<div class="atlasTop"><h2>楼层</h2><span>'+(mobile()?'拖动平移　·　点选目的地':'滚轮缩放　·　拖动平移　·　Shift 点击经停')+'</span></div>' +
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
    state.hud.drawMap(true)
  }
}
