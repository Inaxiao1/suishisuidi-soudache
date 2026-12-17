import { canChoose, entryButton, entryDialog } from './entryPicker.js'
import { services, serviceDialog } from './services.js'
import { gameName, gameMark } from '../branding.js'
import { libraryView } from './templateView.js'
import { icon } from '../icons.js'
import { escapeHtml, returnLabel } from './lobbyText.js'
import { storage, gearSummary, money, confirmDialog, workshopView } from './lobbyStock.js'
import { EXIT_SECONDS, RAID_SECONDS } from '../simulation/timing.js'
import { currentMap } from '../content/maps/index.js'
import { characterOf } from '../content/characters.js'
import { loadoutSlots, labels, partName, kitValue } from '../kitCatalog.js'

import { marketPane, marketDialog } from './marketView.js'
export { escapeHtml }
const text = escapeHtml
const mark = `<div class="sw-wordmark"><i>${gameMark}</i><b>${gameName}<small>EXTRACTION</small></b></div>`
const smallButton = (id, label, disabled = false) =>
  `<button data-lobby="${id}" class="sw-btn" ${disabled ? 'disabled' : ''}>${label}</button>`
const action = (id, label, disabled = false) =>
  `<button data-lobby="${id}" class="sw-cta" ${disabled ? 'disabled' : ''}>${label}${icon('forward')}</button>`
const heading = (eyebrow, title) => `<small class="sw-mono">${eyebrow}</small><h1>${title}</h1>`

export function nav(
  model,
  current = model.view === 'workshop' ? 'bench' : model.view === 'kit' ? 'home' : model.view,
) {
  const { user, profile, room } = model.data
  const tabs = [
    ['home', '开始游戏'],
    ['stash', '仓库'],
    ['actor', '特战干员'],
    ['tasks', '部门'],
    ['market', '交易行'],
    ['base', '特勤处'],
    ['bench', '改枪台'],
  ]
  return `<header class="sw-nav">${mark}
    ${
      user && !model.key
        ? `<nav>${tabs
            .map(
              ([key, title]) =>
                `<button data-lobby="${key}" ${key === current ? 'aria-current="page"' : ''}
      ${key !== 'home' && !profile ? 'disabled' : ''}>${title}</button>`,
            )
            .join('')}</nav>`
        : ''
    }
    <div class="sw-spacer"></div>
    <div class="sw-connect" role="status"><span data-server-state>已连接</span></div>
    ${profile && !model.key ? `<div class="sw-wallet" aria-label="账户余额">${money(profile.credits)}</div>` : ''}
    ${
      user && !model.key
        ? `<span class="sw-user">${icon('pilot')}<strong>${text(user.name)}</strong></span>
      ${profile ? `<button data-lobby="settings" aria-label="设置" title="设置">${icon('gear')}</button>` : ''}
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
    ${heading('ACCESS KEY', '保存个人通行码')}
    <p>这是「${text(model.data.user.name)}」的唯一登录凭证。请复制到安全的位置，下次登录或换设备时使用。</p>
    <div class="sw-field"><input name="personal" aria-label="个人通行码" type="password" readonly value="${text(key)}">
    ${smallButton('reveal', '显示')}</div>
    <p class="sw-alert">仅本次显示。请勿把通行码发给其他玩家。</p>
    ${smallButton('copyKey', '复制个人通行码')}
    ${action('saved', '已保存，进入大厅')}</article>`
  return `<article class="sw-pane sw-auth">
    ${heading('FALCON 17', useKey ? '干员登录' : '建立干员档案')}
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

function mapPreview(model) {
  const details = `${RAID_SECONDS / 60} 分钟 · ${currentMap.entries.length} 个入场区 · ${currentMap.exits.length} 个撤离点`
  return `<section class="sw-map" ${canChoose(model.data) ? 'data-lobby="entries"' : ''} title="${details}" aria-label="峡谷水电站，${details}">
    <h2>${icon('pin')}峡谷水电站</h2>
    <span>${icon('clock')}${RAID_SECONDS / 60} 分钟</span></section>`
}
const sizes = ['', '单人', '双人', '三人']

function squadChoice(size) {
  const badge = Array.from({ length: size }, (_, i) => {
    const dx = (i - (size - 1) / 2) * 10
    return `<g transform="translate(${dx} 0)"><circle cx="18" cy="6" r="3.5"/>
      <path d="M13.5 19v-4a4.5 4.5 0 0 1 9 0v4z"/></g>`
  }).join('')
  return `<button data-lobby="squad" data-size="${size}" aria-label="创建${sizes[size]}小队">
    <svg viewBox="0 0 36 22" fill="currentColor" aria-hidden="true">${badge}</svg>${sizes[size]}组队</button>`
}
function create(model) {
  const { options, joinCode } = model
  const joinForm = `<form class="sw-join"><label for="invite-code">加入房间</label>
    <div class="sw-field"><input id="invite-code" name="code" aria-label="房间码" autocomplete="off"
      value="${text(joinCode)}" placeholder="输入 6 位房间码" required maxlength="6" minlength="6" pattern="[A-Za-z0-9]{6}">
    <button class="sw-btn" data-lobby="join">加入 ${icon('forward')}</button></div></form>`
  const solo = model.accepted
    ? `<div class="sw-controls">${smallButton('start', '仅挑战 AI')}${action('queue', '真人匹配')}</div>`
    : action('kit', model.pending ? '继续配装' : '行前备战')
  return `<article class="sw-create">
    <details class="sw-party" ${model.partyOpen ? 'open' : ''}>
      <summary><span>${icon('people')}组队房间</span></summary>
      <div class="sw-party-body">
        <div class="sw-sizes">${[2, 3].map(squadChoice).join('')}</div>
        ${joinForm}
        <details class="sw-custom" ${model.customOpen ? 'open' : ''}><summary>自定义房间<span>2 – 48 人</span></summary>
          <section class="sw-settings">
            <small>训练局 · 装备不消耗，物资不带出</small>
            <label>人数上限　<select name="capacity" aria-label="人数上限">${Array.from(
              { length: 47 },
              (_, i) =>
                `<option value="${i + 2}"${options.capacity === i + 2 ? ' selected' : ''}>${i + 2} 人</option>`,
            ).join('')}</select></label>
            <label class="sw-toggle"><input type="checkbox" name="spread" ${options.spread ? 'checked' : ''}><span></span>双人时分散入场</label>
            <label class="sw-toggle"><input type="checkbox" name="patrols" ${options.patrols ? 'checked' : ''}><span></span>AI 巡逻</label>
            <button class="sw-cta" data-lobby="create">创建自定义房间</button>
          </section>
        </details>
      </div>
    </details>
    <div class="sw-deploy">
      ${model.accepted ? '<button data-lobby="kit" class="sw-edit-kit">调整配装</button>' : '<span>单人行动</span>'}
      ${mapPreview(model)}${entryButton(model)}
      ${solo}
    </div>
  </article>`
}
export function self(data) {
  return data.room?.members.find((m) => m.id === data.user?.id)
}
export function locked(data) {
  return !data.room?.settled && !!(self(data)?.ready || (data.room && data.room.phase !== 'lobby'))
}

const padded = (n) => String(n).padStart(2, '0')
export const queueTime = ({ elapsed }) => padded(Math.floor(elapsed / 60)) + ':' + padded(elapsed % 60)
export const queueCount = ({ teams, players }) => `排队中　${teams} 队，共 ${players} 人`

function memberStatus(m, phase) {
  if (m.settled) return '已结算'
  if (!m.online) return '离线'
  if (phase === 'loading') return '候场中'
  if (phase === 'playing') return '行动中'
  if (phase === 'queued') return '匹配中'
  return m.ready ? '已准备' : '待准备'
}

// Keep the local player in front. The two rear slots use the same order in lobbyStage.
function formation({ room, user, profile }) {
  const members = [
    room.members.find((m) => m.id === user.id),
    ...room.members.filter((m) => m.id !== user.id),
  ]
  const plates = members
    .map((m, i) => {
      const gear = !i && profile ? profile.gear : m.gear
      const title = [
        m.name,
        characterOf(m).name,
        ...loadoutSlots.filter((k) => gear[k]).map((k) => labels[k] + '　' + partName(k, gear[k])),
      ].join('\n')
      const role = [room.host === m.id ? '队长' : '', i ? characterOf(m).name : '我']
        .filter(Boolean)
        .join(' · ')
      return `<div data-stand="${i}" data-ready="${m.online && m.ready}" title="${text(title)}">
      <small><span>${role}　</span>${memberStatus(m, room.phase)}</small>
      <b>${text(m.name)}</b>
      <small><span>${partName('weapon', gear.weapon || gear.secondary)}　</span>${money(kitValue(gear))}</small>
    </div>`
    })
    .join('')
  return `<section class="sw-formation" aria-label="小队成员">
    <div class="sw-viewport"></div>
    <div class="sw-plates">${plates}</div>
  </section>`
}

function roster({ room, user }) {
  const { members, phase, host } = room
  const players = members.map((m, i) => {
    const me = m.id === user.id
    return `<li data-online="${!!m.online}">
      <small>${padded(i + 1)}</small>
      <div class="sw-person">
        <div><b>${text(m.name)}</b>
        ${host === m.id ? '<em>房主</em>' : ''}${me ? '<em>我</em>' : ''}</div>
      </div>
      <small class="${m.ready && m.online ? 'sw-mint' : ''}">${memberStatus(m, phase)}</small></li>`
  })
  return `<ol class="sw-players" data-scroll="roster">${players.join('')}</ol>`
}

function teamControls(data, complete, accepted) {
  const { user, room } = data
  const { members, host, phase, settled, capacity, queue } = room
  const owner = host === user.id
  const squad = room.mode === 'squad'
  const solo = squad && capacity === 1
  const leave = smallButton('leave', solo ? '返回大厅' : squad ? '离开小队' : '离开房间')
  if (phase === 'loading')
    return `<p>全员载入后开始。当前账号可能已在其他设备入场，继续将接管该席位。</p>
    <div class="sw-controls">${smallButton('leave', '退出候场')}${action('return', '进入战场')}</div>`
  if (phase === 'playing')
    return settled
      ? `<p>等待其他成员结算，可先整理仓库或调整下局配装。</p><div class="sw-controls">${leave}${action('kit', accepted ? '调整配装' : '出战配装')}</div>`
      : `<p>对局仍在继续，掉线后请在 45 秒内重新接入。</p>${action('return', '重返对局')}`
  if (phase === 'queued')
    return `<section class="sw-matching">
      <div class="sw-line"><b>${icon('clock')}　${sizes[capacity]}匹配中</b>
      <strong data-queue-time>${text(queueTime(queue))}</strong></div>
      <small data-queue-count>${text(queueCount(queue))}</small>
      ${solo ? '' : '<p>取消匹配会保留准备状态。</p>'}</section>
      <div class="sw-controls">${solo ? '' : leave}${action(solo ? 'leave' : 'dequeue', '取消匹配')}</div>`
  const ready = self(data)?.ready
  const full = members.length === capacity
  const captain = squad ? '队长' : '房主'
  let hint = squad ? '准备后锁定配装，失利会丢失未保护物资。' : '准备后锁定配装，取消准备可调整。'
  if (ready) {
    if (!complete) hint = '等待所有成员准备。'
    else if (!owner) hint = `已准备，等待${captain}开始行动。`
    else if (!squad) hint = '所有人已准备，可以开始行动。'
    else if (!full) hint = `再邀请 ${capacity - members.length} 人可匹配，现可挑战 AI。`
    else hint = ''
  }
  let start = ''
  if (owner && ready) {
    start = squad
      ? `<div class="sw-controls">${smallButton('start', '仅挑战 AI', !complete)}${action('queue', '真人匹配', !complete || !full)}</div>`
      : action('start', members.length === 1 ? '单人开始行动' : '开始行动', !complete)
  }
  const adjust = accepted && !ready ? '<button data-lobby="kit" class="sw-edit-kit">调整配装 ›</button>' : ''
  return `${hint || adjust ? `<p>${hint} ${adjust}</p>` : ''}<div class="sw-controls">${leave}
    ${ready ? smallButton('ready', '取消准备') : action('ready', accepted ? '准备' : '行前备战')}</div>${start}`
}

function team(model) {
  const { data, accepted } = model
  const { room } = data
  const { members, code, capacity, phase } = room
  const squad = room.mode === 'squad'
  const active = phase === 'loading' || phase === 'playing'
  const ready = members.filter((m) => m.ready && m.online).length
  const invite = phase === 'lobby' && members.length < capacity
  const notice = room.notice ? `<p class="sw-alert" role="status">${text(room.notice)}</p>` : ''
  const controls = teamControls(data, ready === members.length, accepted)
  const roomCode = `<span class="sw-room-code">房间码 <b data-room-code>${text(code)}</b></span>`
  const copy = smallButton('copyInvite', '复制邀请链接')
  if (squad) {
    // Individual readiness is already shown on the nameplates under the team.
    const count = `<b>${sizes[capacity]}小队　${members.length} 人，限 ${capacity} 人</b>`
    const header = capacity === 1 || phase === 'queued'
      ? ''
      : `<div class="sw-line sw-squad-bar">${roomCode}${invite ? copy : count}</div>`
    const stats = active && capacity > 1
      ? `<div class="sw-line"><b>全场　${room.matchTeams} 队，共 ${room.matchPlayers} 人</b><small>已连接 ${room.connected} 人</small></div>`
      : ''
    return `<article class="sw-team sw-deploy">${header}${mapPreview(model)}${phase === 'lobby' ? entryButton(model) : ''}${stats}${notice}${controls}</article>`
  }
  return `<article class="sw-pane sw-team">
    <div class="sw-line">${roomCode}${invite ? copy : ''}</div>
    <div class="sw-rule">自定义训练 · 装备不消耗，物资不带出</div>
    <div class="sw-rule">峡谷水电站 · ${room.spread || members.length > 2 ? '分散入场' : '双人近点'} · ${room.patrols ? 'AI 巡逻' : '无巡逻'}</div>
    ${phase === 'lobby' ? entryButton(model) : ''}
    <div class="sw-line"><b>房间成员　${members.length} 人，限 ${capacity} 人</b>
      <small>${active ? `已连接 ${room.connected} 人` : ready === members.length ? '全员就绪' : `${ready} 人已准备`}</small></div>
    ${roster(data)}${notice}${controls}
  </article>`
}

const warning = `<div class="sw-offline" role="alert" hidden>与服务器的连接已中断 ${smallButton('retry', '重新连接')}</div>`
export function markup(model) {
  const { data, view, key, confirm } = model
  const { user, profile, room } = data
  const signing = !user || !!key
  if (!signing && view === 'market' && profile)
    return nav(model) + marketPane(model) + warning + (confirm === 'trade' ? marketDialog(model) : '')
  if (view === 'workshop' && profile && !signing) {
    return workshopView(model).identity + warning + (confirm === 'library' ? libraryView(model) : '')
  }
  const pane = signing
    ? auth(model)
    : view === 'stash' && profile
      ? storage(model)
      : ['base', 'tasks', 'settings'].includes(view)
        ? services(model)
        : room
          ? team(model)
          : create(model)
  const identity = signing
    ? `<aside class="sw-slogan">
    <small class="sw-mono">FALCON 01</small><h2>游隼</h2><span>峡谷水电站　·　撤离行动</span></aside>`
    : view === 'home' && room?.mode === 'squad' && room.capacity > 1
      ? formation(data)
      : view === 'home' && profile
        ? gearSummary(profile)
        : ''
  return `<div class="doll" aria-hidden="true"></div>
    <div class="sw-rotate" data-orbit title="拖动旋转，滚轮缩放，双击复位"></div>
    ${nav(model)}
    <div class="sw-main">${identity}<div class="sw-stack" data-scroll="${text(view === 'home' ? room?.phase || view : view)}">${pane}</div></div>
    <footer class="sw-rail">${
      signing
        ? ''
        : view === 'home'
          ? `<div><button data-lobby="gesture">检视干员</button><button data-lobby="recenter">复位</button></div>
      <button data-preload hidden>预载地图</button><small>撤离区停留 ${EXIT_SECONDS} 秒完成撤离</small>`
          : `<button data-lobby="back"><kbd>Esc</kbd>　${model.drawer ? '关闭详情' : model.bulk ? '退出多选' : model.previous === 'kit' && model.pending ? '继续配装' : returnLabel(model.previous)}</button>`
    }</footer>
    ${warning}
    ${confirm === 'entries' ? entryDialog(model) : confirm === 'library' ? libraryView(model) : confirm === 'service' ? serviceDialog(model) : confirm ? confirmDialog(model) : ''}`
}
