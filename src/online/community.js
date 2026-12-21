import { skinById } from '../content/weaponSkins.js'
import { kitArt } from '../kitArt.js'
import { gradeColors, grades, parts } from '../kitCatalog.js'
import { items } from '../cargo.js'
import { levelOf } from '../application/level.js'
import { normalizeArenaStats, rankOf } from '../content/rank.js'
import { rankBadgeSvg } from './rankBadges.js'
import { escapeHtml as html } from './lobbyText.js'
import { localAdapter } from './api.js'
import { cloudStatus, onCloudStatus, evidence, forgetPreview, isToy, syncToy, toyRank, visitToy } from './toy.js'

const tabs = { social: '好友', events: '活动', draw: '抽奖', mail: '邮箱', rank: '排行榜' }
const labels = {
  wins: '成功撤离',
  runs: '参加行动',
  kills: '累计击败',
  level: '等级',
  xp: '累计经验',
  total: '带出价值',
}
const gifts = { ticket: '抽奖券', xp: '经验', credits: '行动币' }
const amount = (n) => Number(n).toLocaleString('zh-CN')
function badge(h, tab) {
  return (
    (tab === 'social' && (h.invitation || h.contacts.some((p) => p.state === 'in'))) ||
    (tab === 'mail' && h.mail.some((e) => !e.read || (!e.claimed && e.rewards?.length))) ||
    (tab === 'events' &&
      h.events.some(
        (e) => !e.claimed && e.conditions.every((c) => c.current !== null && c.current >= c.count),
      ))
  )
}
export function communityRail(h, user) {
  if (!h) return ''
  return `<nav class="crew-rail" aria-label="干员档案"><b>Lv. ${h.level}</b>${Object.entries(tabs)
    .map(
      ([key, name]) =>
        `<button data-lobby="hub" data-tab="${key}" class="${badge(h, key) ? 'crew-dot' : ''}">${key === 'social' && h.invitation ? (h.invitation.duel ? '约战邀请' : '组队邀请') : name}</button>`,
    )
    .join('')}</nav>`
}
const button = (key, label, id = '', disabled = false, cta = false) =>
  `<button data-do="${key}" data-id="${html(id)}" ${disabled ? 'disabled' : ''} class="${cta ? 'crew-cta' : ''}">${html(label)}</button>`
const empty = (text) => `<p class="crew-empty">${text}</p>`
function contacts(h, results, query, room, removing) {
  const inv = h.invitation
  const render = (p) => {
    const current = h.contacts.find((c) => c.id === p.id) ?? p
    const { state, id, name, online, xp } = current
    const controls =
      state === 'friend'
        ? removing === id
          ? button('remove', '确认移除', id) + button('cancel', '取消')
          : button('unfriend', '移除', id)
        : state === 'in'
          ? button('accept', '同意', id) + button('remove', '忽略', id)
          : state === 'out'
            ? button('remove', '撤回申请', id)
            : button('add', '加好友', id)
    const joined = room?.members.some((m) => m.id === id)
    return `<article><div><h3>${html(name)} <small>Lv. ${levelOf(xp)}</small></h3><small class="${online ? 'crew-lit' : ''}">${online ? '在线' : '离线'}${state === 'in' ? '　申请成为好友' : state === 'out' ? '　等待确认' : ''}</small></div><aside>${controls}${button('invite', joined ? '已加入' : room?.mode === 'duel' ? '邀请约战' : '邀请组队', id, !online || joined || !!(room && (room.phase !== 'lobby' || room.members.length >= room.capacity)), true)}</aside></article>`
  }
  return `${inv ? `<article class="crew-invite"><h3>${html(inv.name)} 邀请你${inv.duel ? '参加 1v1 约战' : '加入小队'}</h3><aside>${button('decline', '拒绝', inv.id)}${button('join', '接受邀请', inv.id, false, true)}</aside></article>` : ''}
  <form><input type="search" placeholder="输入干员名称" aria-label="搜索干员" value="${html(query)}" maxlength="48" required><button>搜索</button>${results ? button('clear', '清空') : ''}</form>
  ${results ? `<h4>搜索结果</h4>${results.map(render).join('') || empty('没有找到该干员')}` : ''}
  <h4>我的好友　${h.contacts.filter((p) => p.state === 'friend').length}</h4>
  ${h.contacts.map(render).join('') || empty('搜索在线干员，直接邀请组队或发送好友申请')}`
}
function condition(c) {
  if (c.type === 'follow')
    return c.mid ? button('visit', '前往关注作者', c.mid) : '<span>关注本作 UP 主</span>'
  if (c.type === 'triple') return button('visit', '前往视频三连　' + c.bvid, c.bvid)
  return `<span class="${c.current >= c.count ? 'crew-lit' : ''}">${labels[c.type]}　${amount(c.current)}　目标 ${amount(c.count)}</span>`
}
export function rewardCard(r, h = { pool: [] }) {
  if (r.kind !== 'weaponSkin') {
    const label = r.kind === 'skin' ? h.pool.find((s) => s.id === r.id)?.name : null
    const text = label ?? (r.kind === 'item' ? items[r.id]?.[0] : gifts[r.kind])
    return `<span class="crew-reward-text">${html(text ?? '奖励')} × ${amount(r.count ?? 1)}</span>`
  }
  const skin = skinById(r.id)
  const weapon = skin && parts[skin.weapon]
  if (!skin || !weapon) return `<span class="crew-reward-text">${html('专属武器皮肤')}</span>`
  const grade = Math.max(0, Math.min(gradeColors.length - 1, skin.grade ?? 0))
  return `<div class="crew-reward-skin" data-grade="${grade}" style="--rarity:${gradeColors[grade]}">
    <div class="crew-reward-art" aria-hidden="true">${kitArt('weapon', weapon.t)}<canvas data-weapon="${html(skin.weapon)}" data-design="${weapon.designId}" data-skin-art="${html(r.id)}"></canvas></div>
    <div class="crew-reward-copy"><b>${html(skin.name)}</b><small>${html(grades[grade])}级皮肤　${html(weapon.name)}</small></div>
  </div>`
}
function letters(h, tab, inbox) {
  const mail = tab === 'mail'
  const rows = h[tab]
    .map((e) => {
      const rewards = (e.rewards ?? []).map((r) => rewardCard(r, h))
      const ready = e.conditions?.every((c) => c.current === null || c.current >= c.count) ?? true
      const verify = e.conditions?.some((c) => c.current === null)
      return `<article><div><h3>${mail && !e.read ? '<em>未读</em>' : ''}${html(e.title)}</h3>
      ${e.end ? `<small>截止 ${html(new Date(e.end).toLocaleString('zh-CN'))}</small>` : ''}
      ${e.body ? `<p>${html(e.body)}</p>` : ''}
      ${!mail ? `<div class="crew-tasks">${e.conditions.map(condition).join('')}</div>` : ''}
      ${rewards.length ? `<div class="crew-rewards">${rewards.join('')}</div>` : ''}</div>
      <aside>${mail && !e.read && !e.claimed ? button('read', '标为已读', e.id) : ''}
      ${rewards.length ? button('claim', e.claimed ? '已领取' : !ready ? '未完成' : verify ? '校验并领取' : '领取', e.id, e.claimed || !ready, true) : ''}</aside></article>`
    })
    .join('')
  return (
    (mail && inbox ? `<article><h3>仓库待收取　${inbox}</h3>${button('inbox', '查看物资')}</article>` : '') +
    (rows || empty(mail ? '暂无公告' : '暂无进行中的活动'))
  )
}
function draw(h) {
  const weight = h.pool.reduce((n, s) => n + (s.owned ? 0 : s.weight), 0)
  return `<article class="crew-invite"><div><h3>武器涂装　·　持有 ${amount(h.tickets)} 张抽奖券</h3><p>正式行动搜索每个固定物资箱有 ${h.dropPercent}% 概率发现抽奖券，每局最多一张，撤离后入账。已获得的涂装不再参与抽取。</p></div>
    ${button('draw', !weight ? '已集齐' : h.tickets ? '使用 1 张抽奖券' : '抽奖券不足', '', !weight || !h.tickets, true)}</article>
    <section class="crew-pool">${h.pool
      .map(
        (
          s,
        ) => `<article><div class="crew-finish" data-pattern="${s.pattern}" data-accent="${s.accent}"></div><div><h3>${html(s.name)}</h3><small>${s.owned ? '已获得' : '概率 ' + Number(((100 * s.weight) / weight).toFixed(2)) + '%'}</small></div>
     ${s.owned ? button('equip', s.equipped ? '使用中' : '装备', s.id, s.equipped) : ''}</article>`,
      )
      .join('')}</section>`
}
function arenaRankings(arenaBoard, profile, user) {
  const stats = normalizeArenaStats(profile?.arena)
  const mine = arenaBoard?.mine ?? { rank: 0, rp: stats.rp, wins: stats.wins, games: stats.games, peakRp: stats.peakRp, ranked: stats.games > 0 }
  const rk = rankOf(mine.rp)
  const wr = mine.games > 0 ? Math.round((mine.wins / mine.games) * 100) : 0
  const pct = Math.round(rk.progress * 100)
  const nextLine = rk.isTop
    ? `最高段位 · 历史最高 ${amount(mine.peakRp)} RP`
    : `距 ${rk.nextLabel} 还差 ${amount(rk.toNext)} RP · 历史最高 ${amount(mine.peakRp)} RP`
  const hero = `<article class="crew-invite crew-rank-hero" style="--rk:${rk.color}">
    <div class="crew-rank-hero-left">
      ${rankBadgeSvg(rk.tierId, 52, rk.label)}
      <div class="crew-rank-hero-copy">
        <div class="crew-rank-hero-title"><b style="color:${rk.color}">${html(rk.label)}</b><strong>${amount(mine.rp)} RP</strong></div>
        <div class="crew-rank-bar"><i style="width:${pct}%"></i></div>
        <small>${mine.games > 0 ? `${mine.wins}胜 ${mine.games - mine.wins}负 · 胜率 ${wr}%` : '完成 1 场 1v1 排位即上榜'}　·　${nextLine}</small>
      </div>
    </div>
    <aside class="crew-rank-standing">
      <small>我的排名</small>
      <b>${mine.ranked && mine.rank > 0 ? '#' + amount(mine.rank) : '待定级'}</b>
    </aside>
  </article>`
  if (!arenaBoard) return hero + empty('正在读取 1v1 排位榜…')
  if (arenaBoard.offline || user?.guest) {
    return hero + empty('当前为离线模式，登录联机服后自动同步全服 1v1 排位榜')
  }
  const rows = (arenaBoard.list || [])
    .map((p) => {
      const pr = rankOf(p.rp)
      const pwr = p.games > 0 ? Math.round((p.wins / p.games) * 100) : 0
      const topCls = p.rank <= 3 ? ` crew-top-${p.rank}` : ''
      const isMe = user?.name && p.name === user.name
      return `<article class="crew-rank-row${topCls}${isMe ? ' crew-rank-me' : ''}" style="--rk:${pr.color}">
        <div class="crew-rank-main">
          <b class="crew-place">${String(p.rank).padStart(2, '0')}</b>
          ${rankBadgeSvg(pr.tierId, 30, pr.label)}
          <div class="crew-rank-who">
            <h3>${html(p.name)}</h3>
            <small><span class="crew-tier-tag" style="color:${pr.color}">${html(pr.label)}</span>　${p.wins}胜 ${p.games - p.wins}负 · 胜率 ${pwr}%</small>
          </div>
        </div>
        <strong class="crew-rank-rp">${amount(p.rp)} RP</strong>
      </article>`
    })
    .join('')
  return hero + (rows || empty('暂无干员完成 1v1 排位定级，快去争夺榜首'))
}

function rankings(board, xpBoard, rankTab, profile, user) {
  const switcher = `<div class="crew-subtabs" role="tablist" aria-label="排行榜分类">
    <button data-do="rankTab" data-id="arena" aria-pressed="${rankTab === 'arena'}">1v1 排位榜</button>
    <button data-do="rankTab" data-id="xp" aria-pressed="${rankTab === 'xp'}">累计经验榜</button>
  </div>`
  if (rankTab === 'arena') return switcher + arenaRankings(board?.arena, profile, user)
  const xp = xpBoard || board
  if (!xp) return switcher + empty('正在读取排名…')
  if (xp.unavailable) return switcher + empty('B站排行榜暂不可用，请稍后重试')
  const { mine, list, platform } = xp
  return `${switcher}<article class="crew-invite"><h3>${platform ? '哔哩哔哩 Toy' : '本服'}　·　累计经验榜</h3><b>我的排名　${mine?.ranked ? amount(mine.rank) : '暂未上榜'}</b></article>
    ${list.map((p) => `<article><span><b class="crew-place">${amount(p.rank)}</b>${html(p.name)}</span><strong>${amount(p.score)} XP</strong></article>`).join('') || empty('暂无排名')}`
}
export function createCommunity({ model, update, inbox }) {
  const dialog = document.createElement('dialog')
  dialog.className = 'crew'
  dialog.setAttribute('aria-label', '干员档案')
  document.body.append(dialog)
  if (isToy)
    onCloudStatus((value) => {
      const button = dialog.querySelector('[data-do=sync]')
      if (button) button.textContent = value
    })
  let tab,
    rankTab = 'arena',
    query = '',
    results,
    board,
    xpBoard,
    last,
    notice = '',
    pending = false,
    removing
  const state = () => model.data
  function paint() {
    const { hub: h, profile, user, room } = state()
    if (!h) return dialog.close()
    const cloud = user.preview ? '预览联机' : cloudStatus()
    const social = user.guest
      ? `<article class="crew-invite"><div><h3>离线单人模式</h3><p>离线模式暂不支持好友与组队；开通外部服务访问并登录联机服后自动解锁。</p></div><aside>${button('retryOnline', '尝试联机登录', '', false, true)}</aside></article>`
      : contacts(h, results, query, room, removing)
    const old = dialog.querySelector('main')?.scrollTop || 0
    const input = dialog.querySelector('input')
    const focused = input && document.activeElement === input
    if (input) query = input.value
    dialog.innerHTML = `<header><b>Lv. ${h.level}</b><div><h3>${html(user.name)}</h3><small>${amount(h.xp)} XP　·　距下一级 ${amount(h.next - h.xp)} XP</small></div>
      <progress max="${h.next - h.base}" value="${h.xp - h.base}"></progress>
      ${user.preview && !room ? button('retryOnline', '切回 B站登录') : ''}
      ${isToy && !user.preview && (!user.guest || user.campaign) ? button('sync', cloud) : ''}${button('close', '关闭')}</header>
      <nav>${Object.entries(tabs)
        .map(
          ([k, name]) =>
            `<button data-tab="${k}" aria-pressed="${tab === k}" class="${badge(h, k) ? 'crew-dot' : ''}">${name}</button>`,
        )
        .join('')}</nav>
      <main>${tab === 'social' ? social : tab === 'draw' ? draw(h) : tab === 'rank' ? rankings(board, xpBoard, rankTab, profile, user) : letters(h, tab, profile.inbox.length)}</main>
      <footer role="status">${html(pending ? '处理中…' : notice || (user.preview ? '预览联机账号不会写入 B站云档' : user.guest && !user.campaign ? '当前为本机离线存档，不影响联机账号' : ''))}</footer>`
    dialog.querySelector('main').scrollTop = old
    if (focused) dialog.querySelector('input')?.focus()
  }
  function receive(data) {
    if (!data.hub) {
      results = board = xpBoard = undefined
      query = ''
      dialog.close()
      return
    }
    if (isToy) {
      try {
        const key = sessionStorage.getItem('zhou.reopen')
        if (Object.hasOwn(tabs, key)) {
          sessionStorage.removeItem('zhou.reopen')
          queueMicrotask(() => open(key))
        }
      } catch {}
    }
    if (data.results) results = data.results
    if (data.ranking) board = data.ranking
    if (data.notice) notice = data.notice
    const stamp = JSON.stringify([data.hub, data.room?.stamp, data.revision])
    if (dialog.open && last !== stamp && !pending) paint()
    last = stamp
  }
  async function run(fn) {
    if (pending) return
    pending = true
    notice = ''
    paint()
    try {
      await fn()
    } catch (error) {
      notice = error.message || '请求失败，请稍后重试'
    } finally {
      pending = false
      if (dialog.open) paint()
    }
  }
  function open(key, sub = null) {
    if (!state().hub || pending) return
    tab = key
    if (tab === 'rank' && (sub === 'arena' || sub === 'xp')) rankTab = sub
    removing = null
    notice = ''
    if (tab === 'rank') {
      board = null
      xpBoard = null
    }
    if (!dialog.open) dialog.showModal()
    paint()
    dialog.querySelector('main').scrollTop = 0
    if (tab === 'rank')
      return run(async () => {
        const tasks = [update('rank').catch(() => {})]
        if (isToy) {
          tasks.push(
            toyRank()
              .then((res) => {
                xpBoard = res
              })
              .catch(() => {
                xpBoard = { unavailable: true }
              }),
          )
        }
        await Promise.all(tasks)
      })
  }
  const search = () =>
    run(async () => {
      query = query.trim()
      if (!query) throw Error('请输入干员名称')
      await update('social', { query })
    })
  dialog.onsubmit = (e) => {
    e.preventDefault()
    query = dialog.querySelector('input').value
    search()
  }
  dialog.onclick = (e) => {
    const b = e.target.closest('button')
    if (!b || b.disabled) return
    const { do: key, id, tab: targetTab } = b.dataset
    if (key === 'close') return dialog.close()
    if (targetTab) return open(targetTab)
    if (!key || pending) return
    e.preventDefault()
    if (key === 'rankTab') {
      rankTab = id === 'xp' ? 'xp' : 'arena'
      return paint()
    }
    if (key === 'clear') {
      results = undefined
      dialog.querySelector('input').value = ''
      return paint()
    }
    if (key === 'unfriend' || key === 'cancel') {
      removing = key === 'cancel' ? null : id
      return paint()
    }
    removing = null
    if (key === 'inbox') {
      dialog.close()
      return inbox()
    }
    if (key === 'retryOnline') {
      if (state().user.preview) {
        if (state().room) return
        forgetPreview()
      }
      try { sessionStorage.removeItem('zhou.ai.mode') } catch {}
      location.reload()
      return
    }
    run(async () => {
      const { hub, revision } = state()
      const { user } = state()
      if (key === 'sync') return user.campaign ? localAdapter()?.flush?.() : syncToy(true)
      if (key === 'visit') return visitToy(id)
      if (key === 'join' || key === 'decline') {
        if ((await update('respond', { id, accept: key === 'join' })) && key === 'join') dialog.close()
      } else if (key === 'invite') await update('invite', { target: id })
      else if (['add', 'remove', 'accept'].includes(key)) {
        await update('social', { target: id, kind: key, query: results ? query : '' })
      } else {
        const event = hub.events.find((v) => v.id === id)
        const proof = event && key === 'claim' ? await evidence(event.conditions) : undefined
        await update('reward', { revision, kind: key, id, draws: hub.draws, proof })
      }
    })
  }
  return {
    open,
    receive,
    error: (message) => {
      if (dialog.open) notice = message
    },
  }
}
