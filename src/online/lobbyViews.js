import { gameName } from '../branding.js'
import { libraryView } from './templateView.js'
import { icon } from '../icons.js'
import { storage, gearSummary, money, confirmDialog, workshopView } from './lobbyStock.js'
import { EXIT_SECONDS, RAID_SECONDS } from '../simulation/timing.js'
import { currentMap } from '../content/maps/index.js'
import { characterOf } from '../content/characters.js'
import { kitSlots, labels, partName, kitValue } from '../kitCatalog.js'

import { escapeHtml } from './lobbyText.js'
import { marketPane, marketDialog } from './marketView.js'
export { escapeHtml }
const text = escapeHtml
const mark = `<div class="sw-wordmark"><i>${icon('forward')}</i><b>${gameName}<small>搜索　·　交战　·　撤离</small></b></div>`
const smallButton = (id, label, disabled = false) =>
  `<button data-lobby="${id}" class="sw-btn" ${disabled ? 'disabled' : ''}>${label}</button>`
const action = (id, label, disabled = false) =>
  `<button data-lobby="${id}" class="sw-cta" ${disabled ? 'disabled' : ''}>${label}${icon('forward')}</button>`
const heading = (eyebrow, title) => `<small class="sw-mono">${eyebrow}</small><h1>${title}</h1>`

function nav(model) {
  const { user, profile, room } = model.data
  const tabs = [
    ['home', '行动大厅'],
    ['stash', '仓库'],
    ['market', '交易行'],
    ['kit', '配装台'],
    ['armory', '武器库'],
  ]
  return `<header class="sw-nav">${mark}
    ${
      user && !model.key
        ? `<nav>${tabs
            .map(
              ([key, title]) =>
                `<button data-lobby="${key}" ${key === (model.view === 'workshop' ? (model.editor.parent ? 'stash' : 'kit') : model.view) ? 'aria-current="page"' : ''}
      ${key !== 'home' && !profile ? 'disabled' : ''}>${title}</button>`,
            )
            .join('')}</nav>`
        : ''
    }
    <div class="sw-spacer"></div>
    <div class="sw-connect" role="status"><i></i><span data-server-state>已连接</span></div>
    ${profile && !model.key ? `<div class="sw-wallet">${money(profile.credits)}</div>` : ''}
    ${
      user && !model.key
        ? `<span class="sw-user">${icon('pilot')}<strong>${text(user.name)}</strong></span>
      ${!room ? `<button data-lobby="logout" class="sw-logout" aria-label="退出账号" title="退出账号">${icon('exit')}</button>` : ''}`
        : ''
    }
    </header>`
}

function auth(model) {
  const useKey = model.login
  const { registrationRequired } = model.data
  const { key } = model
  const invite = model.joinCode
    ? `<div class="sw-rule">房间邀请　<b>${text(model.joinCode)}</b>　·　登录后可加入</div>`
    : ''
  if (key)
    return `<article class="sw-pane sw-auth">
    ${heading('01　/　ACCESS KEY', '保存个人通行码')}
    <p>这是「${text(model.data.user.name)}」的唯一登录凭证。请复制到安全的位置，下次登录或换设备时使用。</p>
    <div class="sw-field"><input name="personal" aria-label="个人通行码" type="password" readonly value="${text(key)}">
    ${smallButton('reveal', '显示')}</div>
    <p class="sw-alert">仅本次显示。请勿把通行码发给其他玩家。</p>
    ${smallButton('copyKey', '复制个人通行码')}
    ${action('saved', '已保存，进入大厅')}</article>`
  return `<article class="sw-pane sw-auth">
    ${heading('ONLINE　/　17', useKey ? '干员登录' : '建立干员档案')}
    <div class="sw-split">
      <button data-lobby="showRegister" aria-pressed="${!useKey}">新建账号</button>
      <button data-lobby="showLogin" aria-pressed="${useKey}">通行码登录</button>
    </div>
    ${invite}
    ${
      useKey
        ? `<form>
      <label>个人通行码<input name="key" type="password" placeholder="输入或粘贴 SW17 通行码" required maxlength="100" autocomplete="current-password"></label>
      <p>登录后将从服务器读取你的仓库、配装和行动记录。</p>
      ${action('login', '登录大厅')}</form>`
        : `<form>
      <label>干员代号<input name="name" placeholder="输入 2–16 个字符" minlength="2" maxlength="16" autocomplete="off" required></label>
      ${registrationRequired ? '<label>内测码<input name="registrationKey" type="password" maxlength="160" autocomplete="off" placeholder="向服务器管理员获取" required></label>' : ''}
      <p>可使用中文、英文字母、数字、下划线和短横线。注册后将生成跨设备登录用的个人通行码。</p>
      ${action('register', '创建账号')}</form>`
    }
    ${model.unsecured ? '<small class="sw-alert">当前使用 HTTP，仅限可信局域网。公网请使用 HTTPS。</small>' : ''}
  </article>`
}

function mapPreview() {
  return `<section class="sw-map">
    <div class="sw-tag">${icon('pin')} 地图　01</div>
    <div><h2>峡谷水电站</h2>
    <small>${RAID_SECONDS / 60} 分钟　 /　${currentMap.entries.length} 个入场区　 /　${currentMap.exits.length} 个撤离点</small></div></section>`
}
const sizes = ['', '单人', '双人', '三人']

function squadChoice(size) {
  const badge = Array.from({ length: size }, (_, i) => {
    const dx = (i - (size - 1) / 2) * 10
    return `<g transform="translate(${dx} 0)"><circle cx="18" cy="6" r="3.5"/>
      <path d="M13.5 19v-4a4.5 4.5 0 0 1 9 0v4z"/></g>`
  }).join('')
  return `<button data-lobby="squad" data-size="${size}" aria-label="创建${sizes[size]}小队">
    <svg viewBox="0 0 36 22" fill="currentColor" aria-hidden="true">${badge}</svg>${sizes[size]}</button>`
}
function create(model) {
  const { options, joinCode } = model
  const joinForm = `<form class="sw-join"><label for="invite-code">加入房间</label>
    <div class="sw-field"><input id="invite-code" name="code" aria-label="房间码" autocomplete="off"
      value="${text(joinCode)}" placeholder="输入 6 位房间码" required maxlength="6" minlength="6" pattern="[A-Za-z0-9]{6}">
    <button class="sw-btn" data-lobby="join">加入 ${icon('forward')}</button></div></form>`
  return `<article class="sw-pane sw-create">
    ${mapPreview()}
    ${joinCode ? joinForm : ''}
    <section class="sw-form-squad">
      <div class="sw-line"><b>组建小队</b><small>真人匹配　/　仅挑战 AI</small></div>
      <div class="sw-sizes">${[1, 2, 3].map(squadChoice).join('')}</div>
      <small>组队后可邀请好友，满员后可匹配同人数的其他小队。</small>
    </section>
    <section class="sw-settings"><div class="sw-line"><b>自定义房间</b>
      <label>人数上限　<select name="capacity" aria-label="人数上限">${Array.from(
        { length: 47 },
        (_, i) =>
          `<option value="${i + 2}"${options.capacity === i + 2 ? ' selected' : ''}>${i + 2} 人</option>`,
      ).join('')}</select></label></div>
    <label class="sw-toggle"><input type="checkbox" name="spread" ${options.spread ? 'checked' : ''}><span></span>分散入场</label>
    <label class="sw-toggle"><input type="checkbox" name="patrols" ${options.patrols ? 'checked' : ''}><span></span>AI 巡逻</label>
    ${smallButton('create', '创建自定义房间')}
    </section>
    ${joinCode ? '' : joinForm}
  </article>`
}
export function self(data) {
  return data.room?.members.find((m) => m.id === data.user?.id)
}
export function locked(data) {
  return !!(self(data)?.ready || (data.room && data.room.phase !== 'lobby'))
}

const padded = (n) => String(n).padStart(2, '0')
export const queueTime = ({ elapsed }) => padded(Math.floor(elapsed / 60)) + ':' + padded(elapsed % 60)
export const queueCount = ({ teams, players }) => `排队中　${teams} 队　/　${players} 人`

function memberStatus(m, phase) {
  if (m.settled) return '已结算'
  if (!m.online) return '离线'
  if (phase === 'loading') return '候场中'
  if (phase === 'playing') return '行动中'
  if (phase === 'queued') return '匹配中'
  return m.ready ? '已准备' : '待准备'
}

// Keep the local player in front. The two rear slots use the same order in lobbyStage.
function formation({ room, user }) {
  const members = [
    room.members.find((m) => m.id === user.id),
    ...room.members.filter((m) => m.id !== user.id),
  ]
  return `<div class="sw-formation" aria-hidden="true">
    <div class="sw-viewport"></div>
    <div class="sw-plates">${members
      .map(
        (m, i) =>
          `<div data-stand="${i}" data-ready="${m.online && m.ready}">
        <b>${text(m.name)}</b><small><span>${i ? characterOf(m).name : '我'}　·　</span>${memberStatus(m, room.phase)}</small>
      </div>`,
      )
      .join('')}</div>
  </div>`
}

function roster(data) {
  const { room, user, profile } = data
  const { members, phase, host, capacity } = room
  const squad = room.mode === 'squad'
  const players = members.map((m, i) => {
    const me = m.id === user.id
    const gear = squad && (me && profile ? profile.gear : m.gear)
    const title = gear && kitSlots.map((k) => labels[k] + '　' + partName(k, gear[k])).join('&#10;')
    return `<li data-online="${!!m.online}">
      <small>${padded(i + 1)}</small>
      <div class="sw-person">
        <div><b>${text(m.name)}</b>
        ${host === m.id ? '<em>' + (squad ? '队长' : '房主') + '</em>' : ''}${me ? '<em>我</em>' : ''}</div>
        ${gear ? `<small title="${title}">${characterOf(m).name}　/　${partName('weapon', gear.weapon)}　${money(kitValue(gear))}</small>` : ''}
      </div>
      <small class="${m.ready && m.online ? 'sw-mint' : ''}">${memberStatus(m, phase)}</small></li>`
  })
  if (phase === 'lobby' && members.length < capacity)
    players.push('<li><button data-lobby="copyInvite">＋　邀请其他干员</button></li>')
  return `<ol class="sw-players" data-scroll="roster">${players.join('')}</ol>`
}

function teamControls(data, complete) {
  const { user, room } = data
  const { members, host, phase, settled, capacity, queue } = room
  const owner = host === user.id
  const squad = room.mode === 'squad'
  const leave = smallButton('leave', squad ? '离开小队' : '离开房间')
  if (phase === 'loading')
    return `<p>全员载入后开始。当前账号可能已在其他设备入场，继续将接管该席位。</p>
    <div class="sw-controls">${smallButton('leave', '退出候场')}${action('return', '进入战场')}</div>`
  if (phase === 'playing')
    return settled
      ? `<p>你已结算，可以离开或等待其他干员结束行动。</p>${leave}`
      : `<p>对局仍在继续，掉线后请在 45 秒内重新接入。</p>${action('return', '重返对局')}`
  if (phase === 'queued')
    return `<section class="sw-matching">
      <div class="sw-line"><b>${icon('clock')}　${sizes[capacity]}匹配中</b>
      <strong data-queue-time>${text(queueTime(queue))}</strong></div>
      <small data-queue-count>${text(queueCount(queue))}</small>
      <p>匹配成功后自动入场。取消匹配会保留准备状态。</p></section>
      <div class="sw-controls">${leave}${action('dequeue', '取消匹配')}</div>`
  const ready = self(data)?.ready
  const full = members.length === capacity
  const captain = squad ? '队长' : '房主'
  let hint = '准备后锁定配装。行动失利会丢失穿戴和未受保护的物资。'
  if (ready) {
    if (!complete) hint = '等待所有成员准备。'
    else if (!owner) hint = `已准备，等待${captain}开始行动。`
    else if (!squad) hint = '所有人已准备，可以开始行动。'
    else if (!full) hint = `再邀请 ${capacity - members.length} 人即可匹配。也可与现有成员直接挑战 AI。`
    else hint = '可匹配同人数的真人小队，或仅挑战 AI。'
  }
  let start = ''
  if (owner && ready) {
    start = squad
      ? `<div class="sw-controls">${smallButton('start', '仅挑战 AI', !complete)}${action('queue', '真人匹配', !complete || !full)}</div>`
      : action('start', members.length === 1 ? '单人开始行动' : '开始行动', !complete)
  }
  return `<p>${hint}</p><div class="sw-controls">${leave}
    ${ready ? smallButton('ready', '取消准备') : action('ready', '准备')}</div>${start}`
}

function team(data) {
  const { room } = data
  const { members, code, capacity, phase } = room
  const squad = room.mode === 'squad'
  const active = phase === 'loading' || phase === 'playing'
  const ready = members.filter((m) => m.ready && m.online).length
  const invite = phase === 'lobby' && (!squad || members.length < capacity)
  return `<article class="sw-pane sw-team">
    <div class="sw-line"><div><small class="sw-tag">${squad ? sizes[capacity] + '小队　/　' : ''}房间码</small><b data-room-code>${text(code)}</b></div>
      ${invite ? smallButton('copyInvite', '复制邀请链接') : phase === 'lobby' ? smallButton('kit', '查看配装') : ''}</div>
    <div class="sw-rule">峡谷水电站　/　${room.spread ? '分散入场' : '双人近点'}　/　${room.patrols ? 'AI 巡逻' : '无巡逻'}</div>
    ${active && squad ? `<div class="sw-line"><b>全场　${room.matchTeams} 队　/　${room.matchPlayers} 人</b><small>已连接 ${room.connected} 人</small></div>` : ''}
    <div class="sw-line"><b>${squad ? '我的小队' : '房间成员'}　${members.length} / ${capacity}</b>
      <small>${active ? (squad ? '' : `已连接 ${room.connected} 人`) : `已准备 ${ready} / ${members.length}`}</small></div>
    ${roster(data)}
    ${room.notice ? `<p class="sw-alert" role="status">${text(room.notice)}</p>` : ''}
    ${teamControls(data, ready === members.length)}
    </article>`
}

const warning = `<div class="sw-offline" role="alert" hidden>与服务器的连接已中断 ${smallButton('retry', '重新连接')}</div>`
export function catalogView(model,page) {
  return nav(model) + page + warning
}
export function markup(model) {
  const { data, view, key, confirm } = model
  const { user, profile, room } = data
  const signing = !user || !!key
  if (!signing && view === 'market' && profile)
    return nav(model) + marketPane(model) + warning + (confirm === 'trade' ? marketDialog(model) : '')
  const editor = view === 'workshop' && profile && !signing ? workshopView(model) : null
  const pane =
    editor?.pane ??
    (signing ? auth(model) : view === 'stash' && profile ? storage(model) : room ? team(data) : create(model))
  const identity =
    editor?.identity ??
    (signing
      ? `<aside class="sw-slogan">
    <small class="sw-mono">FALCON　 /　 01</small><h2>游隼</h2><span>峡谷水电站　·　多人行动</span></aside>`
      : view === 'home' && room?.mode === 'squad'
        ? formation(data)
        : view === 'home' && profile
          ? gearSummary(profile)
          : '')
  return `<div class="doll" aria-hidden="true"></div>
    <div class="sw-rotate" data-orbit title="拖动旋转，滚轮缩放，双击复位"></div>
    ${nav(model)}
    <div class="sw-main">${identity}<div class="sw-stack" data-scroll="${text(view === 'home' ? room?.phase || view : view)}">${pane}</div></div>
    <footer class="sw-rail"><div>${editor ? (model.editor.parent ? '<button data-lobby="stash">返回仓库</button>' : '<button data-lobby="kit">返回配装台</button>') : '<button data-lobby="gesture">检视干员</button>'}
    <button data-lobby="recenter">复位</button><small>拖动旋转　 /　 滚轮缩放</small></div>
    ${signing ? '' : '<button data-preload hidden>预载地图</button>'}
    <small>撤离区停留 ${EXIT_SECONDS} 秒完成撤离</small></footer>
    ${warning}
    ${confirm === 'library' ? libraryView(model) : confirm ? confirmDialog(model) : ''}`
}
