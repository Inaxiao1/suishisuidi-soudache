import {test} from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import {splashes} from '../src/wake.js'

test('ford contacts alternate by foot, reuse slots and expire before a new raid',()=>{
  const root=new Group(),time={value:1},fx=splashes(root,time)
  const p={x:-227,z:16,phase:0,yaw:0}
  const list=fx.contacts.value
  fx.emit(p,1,1)
  fx.update()
  assert.equal(root.children[0].visible,true)
  assert.equal(fx.recentStep.value,1)
  fx.emit({...p,phase:Math.PI},1.5,1.32)
  assert.ok(list[0].x<p.x&&list[1].x>p.x)
  assert.ok(list[1].w>list[0].w)
  const {length}=list
  for(let i=2;i<length+1;i++)fx.emit({x:-226,z:16,facing:2,phase:i*3.2},2,.5)
  assert.equal(list.length,length)
  assert.equal(list[0].z,2)
  assert.ok(list.every(vec=>vec.toArray().every(Number.isFinite)))
  time.value=2.96
  fx.update()
  assert.equal(root.children[0].visible,false)
  assert.equal(fx.recentStep.value,1)
  time.value=3.3
  fx.update()
  assert.equal(fx.recentStep.value,0)
  fx.reset()
  assert.ok(list.every(vec=>vec.w===0))
})
