import { additions, meleeAdditions } from './armoryExpansion.js'
// Published IDs and slot tiers belong to saves and shared plans. Append new ones.
// Family and entry order control presentation only. Index selects an existing art variant.
import { attachmentNames } from './attachmentNames.js'
import {extensionSchema,extraItems} from './attachmentData.js'
// Public inventory names are game labels. All numeric IDs and the balance
// tables stay independent of the labels and of the display meshes.
const model = (id, index, code, subtitle) => ({ id, index, code, name: code, subtitle })
export const equipmentData = {
  defaultRack: { primary: 0, special: 24, sidearm: 28, melee: 32 },
  grades: [
    { label: '白', color: '#c4c8ca' },
    { label: '绿', color: '#46bb88' },
    { label: '蓝', color: '#55a8ed' },
    { label: '紫', color: '#a381e8' },
    { label: '金', color: '#f59b42' },
    { label: '红', color: '#f55456' },
  ],
  inventoryArt: { icon: 'shield', tile: 10 },
  slots: {
    ...extensionSchema,
    weapon: { label: '主武器', category: 'equipment', width: 4, height: 2, kg: 3.1, designSlot: 'primary' },
    sidearm: { label: '手枪', category: 'equipment', width: 2, height: 1, kg: 0.9, designSlot: 'sidearm' },
    mag: { label: '弹匣', category: 'accessory', width: 1, height: 1, kg: 0.2, baseCapacity: 30 },
    muzzle: { label: '枪口', category: 'accessory', width: 1, height: 1, kg: 0.15 },
    support: { label: '支架', category: 'accessory', width: 1, height: 1, kg: 0.26 },
    helmet: { label: '头盔', category: 'armor', width: 2, height: 2, kg: 1.2 },
    vest: { label: '护甲', category: 'armor', width: 2, height: 2, kg: 2.4 },
    rig: { label: '胸挂', category: 'storage', width: 2, height: 1, kg: 0.75 },
    pack: { label: '背包', category: 'storage', width: 2, height: 2, kg: 1.3 },
  },
  families: [
    {
      family: 'rifle', label: '步枪', abbr: 'RIFLE', slotName: '主装备', slot: 'primary',
      entries: [
        model(0, 0, 'M4A1', '突击步枪'),
        model(1, 1, 'AK-47', '突击步枪'),
        model(2, 2, 'HK416', '突击步枪'),
        model(3, 3, 'AUG', '突击步枪'),
      ],
    },
    {
      family: 'smg', label: '冲锋枪', abbr: 'SMG', slotName: '主装备', slot: 'primary',
      entries: [
        model(4, 0, 'MP5', '冲锋枪'),
        model(5, 1, 'UMP45', '冲锋枪'),
        model(6, 2, 'MP7', '冲锋枪'),
        model(7, 3, 'P90', '冲锋枪'),
      ],
    },
    {
      family: 'sniper', label: '狙击步枪', abbr: 'SR', slotName: '主装备', slot: 'primary',
      entries: [
        model(8, 0, 'AWM', '狙击步枪'),
        model(9, 1, 'M24', '狙击步枪'),
        model(10, 2, 'M40A5', '狙击步枪'),
        model(11, 3, 'M82A1', '狙击步枪'),
      ],
    },
    {
      family: 'marksman', label: '精确射手步枪', abbr: 'MR', slotName: '主装备', slot: 'primary',
      entries: [
        model(12, 0, 'SR-25', '射手步枪'),
        model(13, 1, 'SVD', '射手步枪'),
        model(14, 2, 'SKS', '射手步枪'),
        model(15, 3, 'M14', '射手步枪'),
      ],
    },
    {
      family: 'shotgun', label: '霰弹枪', abbr: 'SG', slotName: '主装备', slot: 'primary',
      entries: [
        model(16, 0, 'M870', '霰弹枪'),
        model(17, 1, 'M1014', '霰弹枪'),
        model(18, 2, 'SPAS-12', '霰弹枪'),
        model(19, 3, 'M590', '霰弹枪'),
      ],
    },
    {
      family: 'lmg', label: '轻机枪', abbr: 'LMG', slotName: '主装备', slot: 'primary',
      entries: [
        model(20, 0, 'M249', '机枪'),
        model(21, 1, 'RPK', '机枪'),
        model(22, 2, 'M60', '机枪'),
        model(23, 3, 'PKM', '机枪'),
      ],
    },
    {
      family: 'special', label: '特殊装备', abbr: 'SP', slotName: '背挂', slot: 'special',
      entries: [
        { id: 24, index: 0, code: 'OR-01', name: '星轨' },
        { id: 25, index: 1, code: 'OR-02', name: '磁潮' },
        { id: 26, index: 2, code: 'OR-03', name: '萤火' },
        { id: 27, index: 3, code: 'OR-04', name: '逐光' },
      ],
    },
    {
      family: 'sidearm', label: '手枪', abbr: 'PST', slotName: '腰挂', slot: 'sidearm',
      entries: [
        model(28, 0, 'Glock 17', '手枪'),
        model(29, 1, 'M1911', '手枪'),
        model(30, 2, 'M9', '手枪'),
        model(31, 3, 'Desert Eagle', '沙漠之鹰'),
      ],
    },
    {
      family: 'melee', label: '近战', abbr: 'MELEE', slotName: '近战', slot: 'melee',
      entries: [
        { id: 32, index: 0, code: 'KD-01', name: '折锋' },
        { id: 33, index: 1, code: 'KD-02', name: '青岚' },
        { id: 34, index: 2, code: 'KD-03', name: '砾影' },
        { id: 35, index: 3, code: 'KD-04', name: '极夜' },
      ],
    },
  ],
  items: [
    { id: 'modweapon1', slot: 'weapon', tier: 1, grade: 0, value: 2600, designId: 0 },
    { id: 'modweapon2', slot: 'weapon', tier: 2, grade: 1, value: 6200, designId: 1 },
    { id: 'modweapon3', slot: 'weapon', tier: 3, grade: 2, value: 13200, designId: 2 },
    { id: 'modweapon4', slot: 'weapon', tier: 4, grade: 3, value: 24900, designId: 3 },
    { id: 'modweapon5', slot: 'weapon', tier: 5, grade: 0, value: 1950, designId: 4 },
    { id: 'modweapon6', slot: 'weapon', tier: 6, grade: 1, value: 4800, designId: 5 },
    { id: 'modweapon7', slot: 'weapon', tier: 7, grade: 2, value: 8200, designId: 6 },
    { id: 'modweapon8', slot: 'weapon', tier: 8, grade: 3, value: 15700, designId: 7 },
    { id: 'modweapon9', slot: 'weapon', tier: 9, grade: 1, value: 8600, designId: 8 },
    { id: 'modweapon10', slot: 'weapon', tier: 10, grade: 2, value: 16200, designId: 9 },
    { id: 'modweapon11', slot: 'weapon', tier: 11, grade: 3, value: 29500, designId: 10 },
    { id: 'modweapon12', slot: 'weapon', tier: 12, grade: 4, value: 53400, designId: 11 },
    { id: 'modweapon13', slot: 'weapon', tier: 13, grade: 1, value: 6600, designId: 12 },
    { id: 'modweapon14', slot: 'weapon', tier: 14, grade: 2, value: 12000, designId: 13 },
    { id: 'modweapon15', slot: 'weapon', tier: 15, grade: 3, value: 20500, designId: 14 },
    { id: 'modweapon16', slot: 'weapon', tier: 16, grade: 4, value: 36800, designId: 15 },
    { id: 'modweapon17', slot: 'weapon', tier: 17, grade: 0, value: 1800, designId: 16 },
    { id: 'modweapon18', slot: 'weapon', tier: 18, grade: 1, value: 4200, designId: 17 },
    { id: 'modweapon19', slot: 'weapon', tier: 19, grade: 2, value: 8900, designId: 18 },
    { id: 'modweapon20', slot: 'weapon', tier: 20, grade: 3, value: 16500, designId: 19 },
    { id: 'modweapon21', slot: 'weapon', tier: 21, grade: 1, value: 5450, designId: 20 },
    { id: 'modweapon22', slot: 'weapon', tier: 22, grade: 2, value: 9750, designId: 21 },
    { id: 'modweapon23', slot: 'weapon', tier: 23, grade: 3, value: 16400, designId: 22 },
    { id: 'modweapon24', slot: 'weapon', tier: 24, grade: 4, value: 31100, designId: 23 },
    { id: 'modsidearm1', slot: 'sidearm', tier: 1, grade: 0, value: 950, designId: 28 },
    { id: 'modsidearm2', slot: 'sidearm', tier: 2, grade: 1, value: 1800, designId: 29 },
    { id: 'modsidearm3', slot: 'sidearm', tier: 3, grade: 2, value: 3650, designId: 30 },
    { id: 'modsidearm4', slot: 'sidearm', tier: 4, grade: 3, value: 6900, designId: 31 },
    { id: 'modmag1', slot: 'mag', tier: 1, grade: 1, value: 850, name: attachmentNames.mag[0], capacity: 35 },
    { id: 'modmag2', slot: 'mag', tier: 2, grade: 2, value: 2400, name: attachmentNames.mag[1], capacity: 40 },
    { id: 'modmag3', slot: 'mag', tier: 3, grade: 3, value: 6700, name: attachmentNames.mag[2], capacity: 50 },
    { id: 'modmuzzle1', slot: 'muzzle', tier: 1, grade: 2, value: 2700, name: attachmentNames.muzzle[0] },
    { id: 'modmuzzle2', slot: 'muzzle', tier: 2, grade: 3, value: 5100, name: attachmentNames.muzzle[1] },
    { id: 'modsupport1', slot: 'support', tier: 1, grade: 1, value: 1400, name: attachmentNames.support[0] },
    ...extraItems,
    { id: 'modhelmet1', slot: 'helmet', tier: 1, grade: 0, value: 1100, name: '1级头盔', protection: 8 },
    { id: 'modhelmet2', slot: 'helmet', tier: 2, grade: 1, value: 4680, name: '2级头盔', protection: 12 },
    { id: 'modhelmet3', slot: 'helmet', tier: 3, grade: 2, value: 14500, name: '3级头盔', protection: 16 },
    { id: 'modhelmet4', slot: 'helmet', tier: 4, grade: 3, value: 29000, name: '4级头盔', protection: 20 },
    { id: 'modhelmet5', slot: 'helmet', tier: 5, grade: 4, value: 62000, name: '5级头盔', protection: 24 },
    { id: 'modhelmet6', slot: 'helmet', tier: 6, grade: 5, value: 129000, name: '6级头盔', protection: 28 },
    { id: 'modvest1', slot: 'vest', tier: 1, grade: 0, value: 1280, name: '1级护甲', protection: 25 },
    { id: 'modvest2', slot: 'vest', tier: 2, grade: 1, value: 6250, name: '2级护甲', protection: 35 },
    { id: 'modvest3', slot: 'vest', tier: 3, grade: 2, value: 19600, name: '3级护甲', protection: 45 },
    { id: 'modvest4', slot: 'vest', tier: 4, grade: 3, value: 38000, name: '4级护甲', protection: 55 },
    { id: 'modvest5', slot: 'vest', tier: 5, grade: 4, value: 83500, name: '5级护甲', protection: 70 },
    { id: 'modvest6', slot: 'vest', tier: 6, grade: 5, value: 168000, name: '6级护甲', protection: 85 },
    { id: 'modrig1', slot: 'rig', tier: 1, grade: 0, value: 980, name: '小型胸挂' },
    { id: 'modrig2', slot: 'rig', tier: 2, grade: 2, value: 4100, name: '中型胸挂' },
    { id: 'modrig3', slot: 'rig', tier: 3, grade: 4, value: 12800, name: '大型胸挂' },
    { id: 'modpack1', slot: 'pack', tier: 1, grade: 0, value: 1000, name: '小型背包' },
    { id: 'modpack2', slot: 'pack', tier: 2, grade: 2, value: 5200, name: '中型背包' },
    { id: 'modpack3', slot: 'pack', tier: 3, grade: 4, value: 16200, name: '大型背包' },
  ],
}

// Append to the visible family, retaining the published wire IDs.
for (const { id, family, code, tier, grade, value, slot } of additions) {
  const group = equipmentData.families.find((row) => row.family === family)
  const subtitle = id === 37 ? '左轮手枪' : group.label
  group.entries.push(model(id, group.entries.length, code, subtitle))
  equipmentData.items.push({ id: 'mod' + slot + tier, slot, tier, grade, value, designId: id })
}
equipmentData.families.find((row) => row.slot === 'melee').entries.push(...meleeAdditions)
