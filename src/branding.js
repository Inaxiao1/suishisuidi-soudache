export const gameName = '随时随地搜打撤'
export const gameMark = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 64 64"><path fill-rule="evenodd" d="M2 7H21L38 29 29 41ZM28 7H60L36 39 47 39 31 59 16 39H24L45 17H36Z"></path></svg>`
export const launchFilename = gameName + '.html'
export const lookHeader = gameName + ' · 涂装方案 V1'

// Older copies of shared plans can contain a second header for their embedded finish.
// Normalize headers only. The player's plan name and original save keys stay untouched.
export function currentHeader(value) {
  return value?.replace(
    /^(?:断流行动|随时随地搜打撤) [·\/] ((?:配装清单|扩容清单|涂装方案) V1)$/u,
    (_, type) => gameName + ' · ' + type,
  )
}
