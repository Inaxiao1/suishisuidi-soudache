import { record } from './behavior.js'
import { clearDestination } from './navigation.js'

// A newly opened Toy frame has no match hash. Ask before taking over a live seat.
export async function chooseResume(room, matchId, loading) {
  if (
    room?.matchId &&
    !room.settled &&
    room.matchId !== matchId &&
    ['playing', 'loading'].includes(room.phase)
  ) {
    clearDestination()
    record('resumeOffered', '', { mode: room.mode === 'duel' ? 'duel' : 'raid', game: room.matchId })
    const status = loading.querySelector('small')
    status.textContent = '上局仍在进行，继续将接管该席位。角色仍会受伤，请尽快返回。'
    const actions = document.createElement('section')
    actions.className = 'entry-actions'
    loading.append(actions)
    matchId = await new Promise((resolve) => {
      for (const [title, id] of [
        ['重返对局', room.matchId],
        ['进入大厅', null],
      ]) {
        const button = document.createElement('button')
        button.textContent = title
        button.onclick = () => resolve(id)
        actions.append(button)
      }
    })
    actions.remove()
    if (matchId) record('resumeAccepted')
    status.textContent = matchId ? '正在恢复行动席位' : '正在进入大厅'
  }
  return matchId
}
