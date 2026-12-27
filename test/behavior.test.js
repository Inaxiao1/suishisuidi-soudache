import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openBehavior } from '../server/behavior.js'
import { observeMatch } from '../src/online/behavior.js'
import { summarize } from '../tools/behavior-report.mjs'
import { openWeb } from '../server/web.js'
const user={id:'private-id',toy:true}
const event=(stage,seq,game='')=>({stage,seq,game,elapsed:80,mode:game?'raid':'',reason:''})
function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'behavior-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('同一局跨页重连、重复投递只计一次，不保留昵称、账号原文或未知字段',t=>{
  const path=join(temp(t),'events.sqlite')
  const db=openBehavior(path,()=>Date.parse('2026-12-20T17:00:00Z'))
  const game=randomUUID(),page=randomUUID()
  const post=events=>db.record({events,page,device:'mobile'},user)
  db.record({page,device:'mobile',events:[event('open',512),event('entered',7,game)]})
  const batch=[event('login',1),event('lobby',2),event('entered',3,game),event('finished',4,game),
    event('not-allowed',5),{...event('exit',6),reason:'private-id'}]
  post(batch);post(batch)
  const next={page:randomUUID(),device:'mobile',events:[event('entered',1,game),event('entered',2,randomUUID())]}
  db.record(next,user)
  db.record({...next,page:randomUUID()},{...user,preview:true})
  db.close()
  const read=new DatabaseSync(path,{readOnly:true})
  const rows=read.prepare('select * from events').all()
  assert.equal(rows.length,7)
  assert.ok(!JSON.stringify(rows).includes(game) && !JSON.stringify(rows).includes(user.id))
  const r=summarize(read,'2026-12-21')
  assert.equal(r.lobbyPages,1)
  assert.equal(r.modes.raid.entries,2)
  assert.equal(r.secondMatchPlayers,1)
  assert.equal(summarize(read,'2026-12-21','desktop').opens,0)
  read.close()
  openBehavior(path,()=>Date.parse('2027-02-01')).close()
  const after=new DatabaseSync(path,{readOnly:true})
  assert.equal(after.prepare('select count(*) n from events').get().n,0)
  after.close()
})
test('准备、换边和重连不制造首次移动，开火、搜索和结算只统计一次',()=>{
  const seen=[],watch=observeMatch(s=>seen.push(s))
  const state={tick:1,self:{x:0,z:0},arena:{phase:'prep'}}
  watch(state);state.arena.phase='fight';watch(state)
  state.arena.phase='prep';watch(state);state.self.x=28
  state.arena.phase='fight';watch(state)
  assert.deepEqual(seen,['entered'])
  state.self.x++;state.self.shotsFired=1;state.search={};watch(state);watch(state)
  state.finished=true;state.result={win:true};watch(state);watch(state)
  assert.deepEqual(seen,['entered','moved','fired','searched','finished'])
})
test('正式资料登录后只按服务器身份归属，行为接口不改变档案',async t=>{
  const dir=temp(t),origin='https://toy.test'
  const web=await openWeb({dataDir:dir,profileAuth:true,toy:{id:'12345678',secret:randomUUID(),origins:[origin]}})
  try{
    const call=async(op,data,auth={})=>{
      const res=await fetch(web.origin+'/api/'+op,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...auth},body:JSON.stringify(data)})
      assert.equal(res.status,200)
      return res.json()
    }
    const login=await call('toy',{profileId:'sample-123456',nickname:'测试账号',cloud:null})
    assert.equal(login.newProfile,true)
    const again=await call('toy',{profileId:'sample-123456',nickname:'测试账号',cloud:null})
    assert.ok(!again.newProfile)
    const auth={Authorization:'Bearer '+login.bearer,'X-Player':login.user.id}
    const batch={page:randomUUID(),device:'desktop',events:[event('login',1)]}
    await call('behavior',batch)
    await call('behavior',batch,auth)
    assert.deepEqual((await call('state',{},auth)).profile,login.profile)
    const read=new DatabaseSync(join(dir,'behavior.sqlite'),{readOnly:true})
    assert.equal(read.prepare('select count(player) n from events').get().n,1)
    read.close()
  } finally {await web.close()}
})

test('打开、内部跳转和预览页区分统计，入口不上报链接或房间参数', async ()=>{
  const {readFileSync}=await import('node:fs')
  const {runInNewContext}=await import('node:vm')
  const guard=readFileSync(new URL('../tools/boot-guard.js',import.meta.url),'utf8')
  const sent=[]
  const store = new Map()
  const sessionStorage = {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  }
  const run = (route) => {
    const location=new URL(route,'https://example.invalid')
    runInNewContext(guard,{
      window:{location,addEventListener(){}},location,URL,crypto:{randomUUID},sessionStorage,
      document:{getElementById:()=>({addEventListener(){}})},performance,matchMedia:()=>({matches:true}),
      fetch:async (_,opts)=>sent.push(JSON.parse(opts.body)),
    })
  }
  for (const route of [
    '/toy/anytime-zhou/index.html',
    '/toy/anytime-zhou/index.html?play#match=private',
    '/toy/anytime-zhou/index.html?lobby',
    '/toy/anytime-zhou/index.html?sig=1#stash',
    '/toy/anytime-zhou/index.html?sig=1#kit',
    '/toy/preview/test/index.html',
  ]) run(route)
  sessionStorage.setItem('zhou.nav.internal', '1')
  run('/toy/anytime-zhou/index.html?sig=1')
  // One-shot flag is consumed; subsequent cold load counts as open again
  run('/toy/anytime-zhou/index.html?sig=1')
  assert.deepEqual(sent.map(p=>p.events[0].stage),['open','resume','resume','resume','resume','resume','open'])
  assert.doesNotMatch(JSON.stringify(sent),/private|example/)
})

test('统计数据库无法创建时游戏服务仍可加载',async t=>{
  const {mkdirSync}=await import('node:fs')
  const dir=temp(t)
  mkdirSync(join(dir,'behavior.sqlite'))
  const origin='https://toy.test'
  const web=await openWeb({dataDir:dir,toy:{id:'12345678',secret:randomUUID(),origins:[origin]}})
  try {
    assert.equal((await fetch(web.origin+'/health')).status,200)
  } finally {await web.close()}
})
