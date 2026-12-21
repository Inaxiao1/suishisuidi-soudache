import { randomInt, randomUUID } from 'node:crypto'
import { provisionRoom } from '../src/application/provision.js'

// Server identities are always host-issued, including for seeded test matches.
export function provision(world, { seed = randomInt(2 ** 32), roomId = randomUUID(), ...options } = {}) {
  return provisionRoom(world, { ...options, roomId, seed })
}
