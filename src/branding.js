export const gameName = '随时随地搜打撤'
export const offlineFilename = gameName + '.html'
export const lookHeader = gameName + ' / 涂装方案 V1'

// Older copies of shared plans can contain a second header for their embedded finish.
// Normalize headers only. The player's plan name and original save keys stay untouched.
export function currentHeader(value) {
  return value?.replace(/^断流行动(?= \/ (?:配装清单|扩容清单|涂装方案) V1$)/u, gameName)
}
