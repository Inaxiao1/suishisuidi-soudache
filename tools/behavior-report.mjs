// Offline, read-only. Example: node tools/behavior-report.mjs /path/behavior.sqlite 2026-12-21
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

export function summarize(db, date, device='all') {
  const start = Date.parse(date+'T00:00:00+08:00')
  if (!Number.isFinite(start) || new Date(start+28800000).toISOString().slice(0,10)!==date ||
      !['mobile','desktop','all'].includes(device)) throw Error('日期或设备无效')
  const rows = db.prepare(`SELECT * FROM events WHERE at >= ? AND at < ? AND (?='all' OR device=?)
    ORDER BY at,page,seq`).iterate(start,start+86400000,device,device)
  const pages = new Map(), users = new Map(), failures = {}, stages = {}
  const modes = {raid:new Map(),duel:new Map()}
  for (const e of rows) {
    if (!pages.has(e.page)) pages.set(e.page,new Set())
    pages.get(e.page).add(e.stage)
    if (e.stage.endsWith('Error')) {
      const k=e.stage+'.'+e.reason
      failures[k]=(failures[k]||0)+1
    }
    if (!e.player) continue
    if (!users.has(e.player)) users.set(e.player,new Set())
    if (!users.get(e.player).has(e.stage)) {
      stages[e.stage]=(stages[e.stage]||0)+1
      users.get(e.player).add(e.stage)
    }
    if (!e.game || !e.mode) continue
    const games=modes[e.mode], key=e.player+':'+e.game
    if (!games.has(key)) games.set(key,new Set())
    games.get(key).add(e.stage)
  }
  const opens=[...pages.values()].filter(s=>s.has('open'))
  const count=(...steps)=>opens.filter(s=>steps.every(k=>s.has(k))).length
  const modesReport={}, rounds=new Map()
  const newcomers=[...users].filter(([,s])=>s.has('newProfile'))
  const newProfileStages={}
  for (const [,steps] of newcomers)
    for (const stage of steps) newProfileStages[stage]=(newProfileStages[stage]||0)+1
  for (const [mode,games] of Object.entries(modes)) {
    const data={players:0,entries:0,finished:0,loadingWithoutEntry:0,repeatPlayers:0}
    const people=new Map()
    for (const [key,set] of games) {
      if (!set.has('entered')) {
        if (set.has('loading')) data.loadingWithoutEntry++
        continue
      }
      const player=key.split(':')[0]
      people.set(player,(people.get(player)||0)+1)
      rounds.set(player,(rounds.get(player)||0)+1)
      data.entries++
      if (set.has('finished')) data.finished++
    }
    data.players=people.size
    data.repeatPlayers=[...people.values()].filter(n=>n>1).length
    modesReport[mode]=data
  }
  return {date,device,opens:opens.length,loginPages:count('login'),lobbyPages:count('login','lobby'),
    uniquePlayersByStage:stages,newProfileStages,failedAttempts:failures,modes:modesReport,
    newProfilesWithSecondMatch:newcomers.filter(([id])=>rounds.get(id)>=2).length,
    secondMatchPlayers:[...rounds.values()].filter(n=>n>=2).length}
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [, ,file, date,device]=process.argv
  const db=new DatabaseSync(file,{readOnly:true})
  try { console.log(JSON.stringify(summarize(db,date,device),null,2)) } finally { db.close() }
}
