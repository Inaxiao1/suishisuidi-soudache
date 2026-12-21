import test from 'node:test'
import assert from 'node:assert/strict'
import { rewardCard } from '../src/online/community.js'

test('活动奖励显示真实枪械图和皮肤品质色框', () => {
  const card = rewardCard({ kind: 'weaponSkin', id: 'm4-storm' })
  assert.match(card, /crew-reward-skin/)
  assert.match(card, /data-grade="4"/)
  assert.match(card, /--rarity:#f59b42/)
  assert.match(card, /M4A1 · 雷渊/)
  assert.match(card, /M4A1/)
  assert.match(card, /<svg[^>]+class="kit-art"/)
  assert.match(card, /<canvas[^>]+data-weapon="modweapon1"/)
  assert.match(card, /data-design="\d+"/)
  assert.match(card, /data-skin-art="m4-storm"/)
})
