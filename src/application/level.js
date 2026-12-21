// Cumulative XP at the beginning of a level and the inverse curve.
export const levelBase = (n) => 200 * n * (n - 1)
export const levelOf = (xp) => Math.floor((Math.sqrt(1 + xp / 50) - 1) / 2) + 1
