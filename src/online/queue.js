// The submitted loadout stays locked. The warehouse can still transact
// during a public search, until the match takes ownership of the profile.
export const stockLocked = (model) => model.locked && !model.queued
export const workshopLocked = (model) => model.locked && !(model.queued && model.editor?.parent)

const padded = (n) => String(n).padStart(2, '0')
export const queueTime = ({ elapsed }) => padded(Math.floor(elapsed / 60)) + ':' + padded(elapsed % 60)
export function queueCount({ teams, players, fallbackIn, mode, elapsed = 0, expanding = false }) {
  if (mode === 'duel') {
    return expanding || elapsed >= 8
      ? '正在扩大段位范围，匹配实力相近对手…'
      : '正在匹配同段位对手…'
  }
  if (fallbackIn == null) return `排队中　${teams} 队，最多 6 队（共 ${players} 人）`
  return fallbackIn > 0
    ? `正在匹配战场小队　·　预计 ${fallbackIn} 秒内开局`
    : '正在分配战场席位，即将开局…'
}

export function queueBadge(model) {
  const room = model.data.room
  if (!model.queued || !room.queue) return ''
  return `<section class="sw-queue" aria-label="公开匹配">
    <b>${room.mode === 'duel' ? '1v1排位' : '匹配中'}</b><strong data-queue-time>${queueTime(room.queue)}</strong>
    <button type="button" data-lobby="${room.capacity === 1 ? 'leave' : 'dequeue'}" aria-label="取消匹配">取消<span>匹配</span></button>
  </section>`
}

// Interpolate whole seconds independently of network polling or page renders.
// The server alone decides when to admit players and whether to add AI.
export function queueClock() {
  let timer, stamp, since
  return function sync(room, offline) {
    clearTimeout(timer)
    const queue = room?.queue
    const range = document.querySelector('.ws-range-queue')
    if (range) range.hidden = !queue
    if (!queue) {
      stamp = null
      return
    }
    const estimate = performance.now() - queue.elapsed * 1000
    since = stamp === room.stamp && since != null ? Math.min(since, estimate) : estimate
    stamp = room.stamp
    function tick() {
      const ms = performance.now() - since
      const elapsed = Math.floor(ms / 1000)
      const fallbackIn =
        queue.fallbackIn == null ? null : Math.max(0, queue.fallbackIn + queue.elapsed - elapsed)
      for (const node of document.querySelectorAll('[data-queue-time]'))
        node.textContent = offline ? '重连中' : queueTime({ elapsed })
      const note = document.querySelector('[data-queue-count]')
      if (note) note.textContent = offline ? '正在重新连接匹配服务' : queueCount({ ...queue, elapsed, fallbackIn })
      if (!offline) timer = setTimeout(tick, 1000 - (ms % 1000))
    }
    tick()
  }
}

export function announceMatch(saved, enter, duel = false) {
  if (document.hidden) return enter()
  const dialog = document.createElement('dialog')
  dialog.className = 'sw-match-found'
  dialog.innerHTML = `<strong>匹配成功</strong><p>${duel ? '1v1 排位 · 每回合双方使用相同装备，仓库零战损' : '将以已确认的配装进入战场'}</p>${saved ? '<small>已暂存改装草稿，返回改枪台可继续</small>' : ''}`
  document.body.append(dialog)
  dialog.addEventListener('cancel', (e) => e.preventDefault())
  dialog.showModal()
  setTimeout(enter, 1300)
}
