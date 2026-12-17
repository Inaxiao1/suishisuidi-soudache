// One row per floor, from the ground up. Each row runs NW, NE, SW, SE.
// Furniture, lighting and loot allocation all read the same room assignments.
export const programmes = {
  '01': ['records office lounge reception', 'office records lounge library', 'library board office lounge'],
  '03': ['records scan reception archive', 'network records archive network', 'archive library scan records'],
  '05': ['sample lab clinic wash', 'lab office sample scan'],
  '06': ['pump pump parts bench', 'control cables power wash'],
  11: ['axle bench tyres parts', 'control records bench stock'],
  12: ['control cables pump parts', 'network control office records'],
  21: ['clinic scan reception pharmacy', 'clinic pharmacy ward ward', 'lab clinic records office'],
  22: ['therapy clinic reception lounge', 'ward therapy lounge ward'],
  23: ['kitchen laundry lounge reception', 'bed kitchen lounge bed'],
  24: ['laundry pantry coffee grocery', 'kitchen lounge bed laundry'],
  31: ['cables power parts network', 'control network power cables', 'records control network office'],
  32: ['bench lab scan parts', 'lab scan control office'],
  33: ['motor axle bench cables', 'parts bench control motor'],
  34: ['parts stock bench tyres', 'stock cables parts records'],
  41: ['stock tyres baggage bench', 'records office baggage stock'],
  42: ['control reception records lounge', 'office control network records'],
  51: ['coffee reception baggage lounge', 'bed bed lounge laundry', 'lounge bed kitchen bed'],
  52: ['grocery pantry coffee baggage', 'coffee lounge kitchen office'],
  61: ['scan baggage reception records', 'office archive board scan'],
  62: ['stock cables parts stock', 'bench stock records control'],
  71: ['ore axle tyres bench', 'parts sample motor stock', 'control ore records office'],
  72: ['network reception scan records', 'control lab network board'],
  73: ['lounge therapy reception pharmacy', 'ward lounge therapy ward'],
  74: ['motor cables bench power', 'power motor control network', 'control office records cables'],
  75: ['pump wash parts pump', 'lab control pump sample'],
  76: ['ore sample motor stock', 'lab ore scan bench'],
  77: ['baggage reception coffee baggage', 'lounge grocery baggage coffee', 'control records lounge office'],
  78: ['produce grocery nursery stock', 'nursery sample kitchen produce'],
  79: ['coffee pantry grocery lounge', 'bed lounge library kitchen'],
  80: ['drums pump power wash', 'cables drums control parts', 'network control records office'],
  81: ['tyres bench axle tyres', 'office parts control lounge'],
  82: ['cables network power bench', 'network control records scan'],
}
for (const floors of Object.values(programmes)) {
  floors.forEach((floor, i) => {
    floors[i] = Object.freeze(floor.split(' '))
  })
  Object.freeze(floors)
}
Object.freeze(programmes)

export function roomAt(id, floor, s, t) {
  return programmes[id][floor][(s > 0 ? 1 : 0) + (t > 0 ? 2 : 0)]
}

const preferences = {
  医疗箱: 'clinic pharmacy therapy ward lab wash reception kitchen',
  行李箱: 'baggage bed lounge reception laundry',
  随行包: 'bed ward baggage laundry lounge office reception',
  数据终端: 'network control office scan lab reception records',
  保险箱: 'office records archive board control bed pharmacy network',
  机密箱: 'archive control records network office lab',
  设备箱: 'bench pump cables motor lab control network tyres',
  档案匣: 'records archive library office board reception scan',
  配电柜: 'power cables motor network control bench',
  工具箱: 'bench parts axle motor tyres wash stock pump',
  补给箱: 'pantry grocery produce stock kitchen coffee pharmacy wash baggage',
}

// Only the last strip against the window and the recessed wall return take
// cases. The centre aisle, stair landings and cross passages stay empty.
export function roomAllocator(buildings) {
  const plans = new Map(buildings.map((row) => [row[4], row]))
  const used = new Set()
  return (id, floor, name) => {
    const [x, z, w, d] = plans.get(id)
    const order = preferences[name].split(' ')
    const options = programmes[id][floor].map((room, i) => {
      const priority = order.indexOf(room)
      const key = id + '/' + floor + '/' + i
      return { i, room, key, rank: (priority < 0 ? 12 : priority) + (used.has(key) ? 20 : 0) }
    })
    const offset = (Number(id) + floor) % 4
    const choice = options
      .sort((a, b) => a.rank - b.rank || ((a.i + offset) % 4) - ((b.i + offset) % 4))
      .find((o) => !used.has(o.key + '/second'))
    if (!choice) throw Error('No free room for ' + id + '/' + floor)
    const { i, key, room } = choice
    const second = used.has(key)
    used.add(key + (second ? '/second' : ''))
    const s = i % 2 ? 1 : -1,
      t = i > 1 ? 1 : -1
    const inner = ((Number(id) + i + floor) % 3 === 0) !== second
    const u = inner ? 4.12 : w / 2 - 5.44
    const v = d / 2 - (inner ? 1.43 : 0.91)
    return { x: x + s * u, z: z + t * v, room, reverse: t > 0 }
  }
}

// Specialty pools already defined by the map. Only routine goods can be
// substituted. Dedicated cases and guaranteed quest rewards keep their rolls.
const departments = {
  ward: 'clinic ward therapy pharmacy',
  home: 'lounge laundry kitchen bed wash',
  market: 'nursery coffee produce pantry grocery baggage',
  office: 'records archive library board office reception control',
  lab: 'lab sample scan network',
  power: 'power cables motor pump drums',
  shop: 'bench stock parts axle ore tyres',
}
export const roomUse = Object.freeze(
  Object.fromEntries(
    Object.entries(departments).flatMap(([use, rooms]) => rooms.split(' ').map((room) => [room, use])),
  ),
)
