import assert from 'node:assert/strict'
import { designOf, primaryOrder } from '../../src/kitCatalog.js'

export const root = 'output/online-test/linework'
export const output = '实机截图/造型复核'
export const chapters = [
  { id: 'turn', label: 'AK-47　武器库', duration: 9600, hint: '同向转动，观察正侧面、斜面和俯视厚度。' },
  {
    id: 'inspect',
    label: 'AK-47　局内检视',
    duration: 5800,
    hint: '相同的抬手和翻腕动作，两版保留各自的模型与材质。',
  },
  { id: 'return', label: 'AK-47　动作衔接', duration: 3300, hint: '检查手套接触、转动时的轮廓与回位。' },
]
export const media = { pair: 'AK47-新旧同屏.mp4', after: 'AK47-新版实录.mp4' }

const choose = (page, name) =>
  page
    .locator('[data-action="' + name + '"]:visible')
    .first()
    .click()
export async function gallery(page) {
  await choose(page, 'armory')
  await choose(page, 'arGroup-0')
  await choose(page, 'arItem-1')
  await page.waitForFunction(() => document.querySelectorAll('.ar-card canvas[data-ready=true]').length === 4)
  assert.match(await page.locator('.ar-top h2').innerText(), /AK-47/)
  await choose(page, 'arFlat')
  await choose(page, 'arFull')
  await page.keyboard.press('f')
  await page.mouse.move(4, 4)
  await page.waitForTimeout(1300)
}
export async function draft(page) {
  await choose(page, 'loadout')
  await page.locator('.ft-equipment [data-slot=weapon]').first().click()
  await page.locator('.ft-choice-actions [data-fit=edit]').first().click()
  await page.locator('.kt-attributes').waitFor()
  let found = false
  for (let index = 0; index < primaryOrder.length; index++) {
    if (index) await choose(page, 'ktNext')
    const gear = await page
      .locator('.kt-attributes .ga-summary')
      .evaluate((n) => JSON.parse(n.dataset.attrState).gear)
    if (designOf('weapon', gear.weapon).id === 1) {
      found = true
      break
    }
  }
  assert(found)
  await page.mouse.move(3, 3)
  await choose(page, 'tryDraft')
}
