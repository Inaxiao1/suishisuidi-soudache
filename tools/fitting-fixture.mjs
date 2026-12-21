// A second, independent QA profile matching the five labels visible in the
// supplied recording. Never used by new players or production services.
import { join } from 'node:path'
import { openProfiles } from '../server/profiles.js'
import { writeTemplate } from '../src/planLibrary.js'
import { ammoFor } from '../src/content/ammunition.js'
import { gearOf, gearId } from '../src/kitCatalog.js'
import { encodeKit } from '../src/kit.js'
import { deposit } from '../src/cargo.js'
import { dividedCarrier } from '../src/compartments.js'
export function seedFitting(dir, id) {
  const db = openProfiles(join(dir, 'players.sqlite'))
  try {
    return db.visit(id, (q) => {
      q.credits = 450000
      q.carrierLayout = dividedCarrier
      const names = ['11w', '30w', '50W', '100W', '200W']
      const pocket = [
        ['aid', 'pocket', 0, 0],
        ['pass', 'pocket', 1, 0],
        ['aid', 'pocket', 2, 0],
        ['ammo', 'pocket', 3, 0],
        ['aid', 'pocket', 4, 0],
      ]
      const safe = [
        ['ammo', 'safe', 0, 0],
        ['ammo', 'safe', 1, 0],
      ]
      for (const id of ['pass', 'plate', 'aid', 'aid', ...Array(4).fill(ammoFor({ weapon: 5 })[0])])
        deposit(q, id, { source: 'starter', bound: true })
      for (const condition of [35, 90]) deposit(q, gearId('vest', 3), { condition })
      for (const [i, name] of names.entries()) {
        const gear = {
          ...gearOf(null),
          weapon: [5, 1, 4, 13, 8][i],
          helmet: i + 1,
          vest: [2, 3, 4, 5, 6][i],
          rig: [1, 1, 1, 2, 3][i],
          pack: i === 4 ? 3 : 0,
        }
        const supplies = [['plate', 'rig', 0, 0], ['ammo', 'rig', i < 3 ? 4 : 3, 1], ...pocket, ...safe]
        if (i > 0) supplies.push(i < 3 ? ['plate', 'rig', 1, 0, 1] : ['kit', 'rig', 1, 0])
        if (i === 4) supplies.push(['kit', 'pack', 0, 0], ['plate', 'pack', 2, 0])
        if (
          !writeTemplate(q, {
            weapon: 0,
            index: i,
            name,
            code: encodeKit({ gear }),
            supplies: supplies.map(([id, ...pos]) => [id === 'ammo' ? ammoFor(gear)[0] : id, ...pos]),
            orderLife: { vest: 85 },
          })
        )
          throw Error('方案不可用')
      }
    }).profile
  } finally {
    db.close()
  }
}
