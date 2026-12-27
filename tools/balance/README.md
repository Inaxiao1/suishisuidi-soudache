# 战斗与经济数值复核

以下命令在项目根目录运行。不连接服务器，不加载真实账号，不写存档。报告中的候选规则仅存在于评估工具里，客户端、房间及打包入口均不引用它们。

```sh
node tools/balance/audit.mjs
node --test test/balanceAudit.test.js
```

## 复核一把枪

```js
import { simulate, matrix } from './tools/balance/combat.mjs'

const fight = { gear: { weapon: 1 }, distance: 10, pattern: 'body', grade: 2, vest: 4, helmet: 1, life: 100 }
for (const candidate of [false, true]) {
  console.table(simulate({ ...fight, candidate, trace: true }).history)
  console.table(matrix({ ...fight, candidate }).map(row => row.map(cell => cell.count)))
}
```

- 单个场景可以分别设置头盔和防弹衣。矩阵按同级头盔和防弹衣重算，三行从一级弹到三级弹，七列从无防具到六级套装。手枪用 `gear: {sidearm: 1}`，主枪可带兼容的配件字段。
- `body`、`head`、`limb` 固定命中同一部位。`opening` 仅第一发命中头，之后命中躯干。`mixed` 按躯干、躯干、四肢、躯干、头循环。模型用游戏当前命中区域名称，实际碰撞体未细分手臂和腿部。
- `count` 表示累计击倒发数，假设每发完全命中同一目标且弹级不变。`first` 为首发生命损失。`time` 为按射速从第一次到致命一次的理论毫秒数。超出单匣容量返回 null，不代入换弹、切换弹级、瞄准、网络、散布、治疗或命中间隔中的走位。不计永久内衬。全表每种武器等权。
- `same12`、`same23`、`same13` 记录指定两级弹击倒发数相同的组合数，分母为 `cases`。只计有甲的六档。`armorTies` 只比较一到六级间相邻档，分母为 `armorPairs`。`jumps` 为三级弹比一级弹至少少两发的组合数。`worse` 检查升级方向是否倒置。
- `economy` 用新档系统报价，`pair` 是头盔加防弹衣，`plusAmmo` 加一盒指定弹，`fromEmpty` 加裸 M4A1，不重复计算赠枪。维修比较使用前 50 期的首件系统报价，不含玩家挂单。寄售按实际手续费计算。
- `supply` 固定种子生成整图。各入口按平面距离选最近五个地面普通容器，空箱计入，排除机密箱与保险箱。各字段计至少出现一次的地图次数。gun 包括主枪与手枪，fit 是与初始枪同规格的弹，upgrade 为同规格二三级弹。守卫按实际生成逻辑抽取，按生成数等权，未按交战次数加权。守卫与箱子分开计数。
- `duel` 用竞技场的实际开局初始化，依次展示现行、换结算但保留当前弹级、换结算且给双方按防具档次配弹的发数。没有更改匹配或奖励。

更新游戏规则后需要重跑评估，并确认对照组仍与房间结算一致。现行模型用游戏的伤害、弹速节奏和防护数值，候选表集中在 [combat.mjs](./combat.mjs)。若完善了分区结算，应直接引用新的房间函数，移除已合入的试验分支。
