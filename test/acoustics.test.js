import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sourcePan,shelter,stepSurface} from '../src/acoustics.js'
import {annex, sites} from '../src/valley.js'
import {buildings} from '../src/world.js'

test('exposure follows every rotated hall, the two portals, and the rock overhang',()=>{
  for(const i of sites.keys())for(const side of [0,1]){
    const h=annex(i,side)
    for(const k of [-1,1]){
      const [x,z]=h.point((side?14.9:15.9)*k,side?10.9:12.9)
      assert.ok(shelter({x,z,y:0},buildings)>.5)
    }
    const [x,z]=h.point(0,side?11.15:13.15)
    assert.equal(shelter({x,z,y:0},[]),0)
  }
  const c=(x,z,y=0)=>shelter({x,z,y},buildings)
  assert.ok(c(118,-458)>.9&&c(118,-449)===0)
  assert.ok(c(-66,-172)>.8&&c(-66,-205)===0)
  assert.ok(c(-254,-40)>.4&&c(-254,-22)===0)
  assert.equal(c(7,-42,-6),1)
  assert.equal(c(7,-42,11),0)
})

test('each moving actor has an independent foot surface and only grounded steps disturb the ford',()=>{
  const tread={x:0,z:0,h:.2,y:0,stairs:true,left:-1,right:1,top:-.25,bottom:.25}
  const at=(x,z,y=0)=>stepSurface({x,y,z},[tread])
  assert.equal(at(-228,16),'splash')
  assert.notEqual(at(-228,16,.45),'splash')
  assert.equal(at(-232,59),'timber')
  assert.equal(at(-228,-98),'step')
  assert.equal(at(-254.3,-42),'timber')
  assert.equal(at(372,508),'timber')
  assert.equal(at(372,480),'step')
  assert.equal(at(-201,11,4.2),'timber')
  assert.equal(at(0,0,.2),'grate')
  assert.equal(at(0,0,4.2),'step')
  assert.equal(at(-281,142),'gravel')
  assert.equal(at(-300,107),'turf')
  assert.equal(at(288,-147),'step')
})

test('horizontal pan is tied to the listener heading in the game coordinate system',()=>{
  for(const yaw of [0,Math.PI/2,Math.PI,-.87]){
    const p={x:-10,z:132,yaw}
    const side=s=>sourcePan(p,p.x+s*Math.cos(yaw),p.z-s*Math.sin(yaw))
    assert.ok(side(6)>.999&&side(-6)<-.999)
  }
})
