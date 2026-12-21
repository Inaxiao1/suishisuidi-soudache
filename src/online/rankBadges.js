import { RANK_TIERS } from '../content/rank.js'

// Hand-crafted faceted tactical-military SVG rank insignia for the 7 tiers.
// Each tier has a distinct progressive silhouette, recessed gunmetal core,
// and brushed metallic bevels harmonized to the game's ice-blue/slate palette.
let badgeUid = 0

function bronzeBody(id) {
  return `<defs>
    <linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e7b185"/><stop offset="48%" stop-color="#b87649"/><stop offset="100%" stop-color="#6e3f21"/>
    </linearGradient>
    <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#19252e"/><stop offset="100%" stop-color="#091219"/>
    </linearGradient>
  </defs>
  <polygon points="32,7 51,16 51,38 32,57 13,38 13,16" fill="url(#${id}m)"/>
  <polygon points="32,11 47,18.5 47,36.5 32,52 17,36.5 17,18.5" fill="url(#${id}c)"/>
  <polygon points="32,11 47,18.5 47,20.5 32,13 17,20.5 17,18.5" fill="#f5c9a4" opacity=".45"/>
  <polyline points="22,31 32,23 42,31" fill="none" stroke="url(#${id}m)" stroke-width="4.2" stroke-linecap="square" stroke-linejoin="miter"/>
  <polygon points="32,37 36,41 32,45 28,41" fill="#d99a6c"/>`
}

function silverBody(id) {
  return `<defs>
    <linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f2f9fd"/><stop offset="50%" stop-color="#a8c0d0"/><stop offset="100%" stop-color="#566e80"/>
    </linearGradient>
    <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1c2d3a"/><stop offset="100%" stop-color="#0a131b"/>
    </linearGradient>
  </defs>
  <polygon points="32,5 54,15 52,40 32,59 12,40 10,15" fill="url(#${id}m)"/>
  <polygon points="32,9.5 49.5,17.5 47.8,38.2 32,53.5 16.2,38.2 14.5,17.5" fill="url(#${id}c)"/>
  <path d="M16,22 L10,15 M48,22 L54,15" stroke="#ffffff" stroke-width="1.2" opacity=".4"/>
  <polyline points="21,28 32,19.5 43,28" fill="none" stroke="url(#${id}m)" stroke-width="3.6" stroke-linecap="square"/>
  <polyline points="21,36.5 32,28 43,36.5" fill="none" stroke="url(#${id}m)" stroke-width="3.6" stroke-linecap="square"/>
  <polygon points="32,40 36.5,44.5 32,49 27.5,44.5" fill="#d8ebf5"/>`
}

function goldBody(id) {
  return `<defs>
    <linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fff0b8"/><stop offset="45%" stop-color="#f0bd59"/><stop offset="100%" stop-color="#966219"/>
    </linearGradient>
    <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#22303c"/><stop offset="100%" stop-color="#0b131b"/>
    </linearGradient>
  </defs>
  <polygon points="8,18 17,15 17,36 10,30" fill="url(#${id}m)" opacity=".85"/>
  <polygon points="56,18 47,15 47,36 54,30" fill="url(#${id}m)" opacity=".85"/>
  <polygon points="32,5 52,14 49,40 32,59 15,40 12,14" fill="url(#${id}m)"/>
  <polygon points="32,9.5 47.5,16.5 45,38 32,53 19,38 16.5,16.5" fill="url(#${id}c)"/>
  <rect x="24" y="12.5" width="16" height="2.2" fill="#ffe9a6"/>
  <polyline points="22,25.5 32,18 42,25.5" fill="none" stroke="url(#${id}m)" stroke-width="3.2" stroke-linecap="square"/>
  <polyline points="22,33 32,25.5 42,33" fill="none" stroke="url(#${id}m)" stroke-width="3.2" stroke-linecap="square"/>
  <polyline points="22,40.5 32,33 42,40.5" fill="none" stroke="url(#${id}m)" stroke-width="3.2" stroke-linecap="square"/>
  <polygon points="32,42 36,46 32,50 28,46" fill="#ffd980"/>`
}

function platinumBody(id) {
  return `<defs>
    <linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#d4f6ff"/><stop offset="46%" stop-color="#58c5f5"/><stop offset="100%" stop-color="#1b5c82"/>
    </linearGradient>
    <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#132d3f"/><stop offset="100%" stop-color="#07121b"/>
    </linearGradient>
  </defs>
  <polygon points="4,22 17,13 17,39 8,33" fill="url(#${id}m)"/>
  <polygon points="60,22 47,13 47,39 56,33" fill="url(#${id}m)"/>
  <polygon points="32,4 51,16 51,38 32,60 13,38 13,16" fill="url(#${id}m)"/>
  <polygon points="32,8.5 47,18 47,36.5 32,54.5 17,36.5 17,18" fill="url(#${id}c)"/>
  <polygon points="32,16 42,27 32,43 22,27" fill="url(#${id}m)" opacity=".24"/>
  <polygon points="32,19 39.5,27 32,39 24.5,27" fill="none" stroke="#8be4ff" stroke-width="2.2"/>
  <polygon points="32,23 36,27.5 32,34.5 28,27.5" fill="#b8f1ff"/>
  <polyline points="20,40 32,48.5 44,40" fill="none" stroke="#78dcff" stroke-width="2.4" stroke-linecap="square"/>`
}

function diamondBody(id) {
  return `<defs>
    <linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ebf8ff"/><stop offset="42%" stop-color="#7eb3ff"/><stop offset="100%" stop-color="#2c58b8"/>
    </linearGradient>
    <linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#70dcff"/><stop offset="100%" stop-color="#2a57b5"/>
    </linearGradient>
    <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#132542"/><stop offset="100%" stop-color="#07101d"/>
    </linearGradient>
  </defs>
  <polygon points="3,17 18,12 16,29 7,25" fill="url(#${id}w)"/>
  <polygon points="61,17 46,12 48,29 57,25" fill="url(#${id}w)"/>
  <polygon points="6,30 16,28 18,43 10,39" fill="url(#${id}m)" opacity=".85"/>
  <polygon points="58,30 48,28 46,43 54,39" fill="url(#${id}m)" opacity=".85"/>
  <polygon points="32,3 50,15 48,41 32,61 16,41 14,15" fill="url(#${id}m)"/>
  <polygon points="32,7.5 46,17 44.2,39 32,55.5 19.8,39 18,17" fill="url(#${id}c)"/>
  <polygon points="32,14 43,27 32,46 21,27" fill="url(#${id}m)" opacity=".32"/>
  <polygon points="32,14 43,27 32,27" fill="#d9f3ff" opacity=".7"/>
  <polygon points="32,14 21,27 32,27" fill="#7bb8ff" opacity=".65"/>
  <polygon points="32,46 43,27 32,27" fill="#3a72d4" opacity=".8"/>
  <polygon points="32,46 21,27 32,27" fill="#5aa2f5" opacity=".7"/>
  <polygon points="32,21 37,27 32,35 27,27" fill="#f0fbff"/>`
}

function blackhawkBody(id) {
  return `<defs>
    <linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffd0a8"/><stop offset="45%" stop-color="#f0835c"/><stop offset="100%" stop-color="#8c2c1b"/>
    </linearGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2c3e4d"/><stop offset="100%" stop-color="#0b131b"/>
    </linearGradient>
  </defs>
  <polygon points="2,14 20,16 17,27 5,22" fill="url(#${id}m)"/>
  <polygon points="62,14 44,16 47,27 59,22" fill="url(#${id}m)"/>
  <polygon points="5,26 18,27 17,37 8,34" fill="url(#${id}m)" opacity=".82"/>
  <polygon points="59,26 46,27 47,37 56,34" fill="url(#${id}m)" opacity=".82"/>
  <polygon points="10,37 18,37 20,46 13,44" fill="#c95b3c" opacity=".85"/>
  <polygon points="54,37 46,37 44,46 51,44" fill="#c95b3c" opacity=".85"/>
  <polygon points="32,4 49,14 46,43 32,60 18,43 15,14" fill="url(#${id}m)"/>
  <polygon points="32,8 45,16 42.5,41 32,55 21.5,41 19,16" fill="url(#${id}s)"/>
  <polygon points="32,14 42,24 37,27 32,21 27,27 22,24" fill="url(#${id}m)"/>
  <polygon points="23,29 32,37 41,29 38,38 32,46 26,38" fill="url(#${id}m)"/>
  <polygon points="32,24 35.5,29 32,33 28.5,29" fill="#ffe1a8"/>`
}

function marshalBody(id) {
  return `<defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fff9db"/><stop offset="45%" stop-color="#ffd179"/><stop offset="100%" stop-color="#a66f19"/>
    </linearGradient>
    <linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#c4f4ff"/><stop offset="55%" stop-color="#58c5f5"/><stop offset="100%" stop-color="#1a5e85"/>
    </linearGradient>
    <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#193347"/><stop offset="100%" stop-color="#07111a"/>
    </linearGradient>
  </defs>
  <polygon points="2,13 19,17 16,27 4,21" fill="url(#${id}g)"/>
  <polygon points="62,13 45,17 48,27 60,21" fill="url(#${id}g)"/>
  <polygon points="5,26 17,27 16,36 8,33" fill="url(#${id}a)"/>
  <polygon points="59,26 47,27 48,36 56,33" fill="url(#${id}a)"/>
  <polygon points="9,36 18,37 20,46 12,43" fill="url(#${id}g)" opacity=".9"/>
  <polygon points="55,36 46,37 44,46 52,43" fill="url(#${id}g)" opacity=".9"/>
  <polygon points="24,10 28,4 32,8 36,4 40,10" fill="url(#${id}g)"/>
  <polygon points="32,7 49,16 46.5,43 32,61 17.5,43 15,16" fill="url(#${id}g)"/>
  <polygon points="32,11 45,18.5 43,41 32,55.5 21,41 19,18.5" fill="url(#${id}c)"/>
  <polygon points="32,16 35.5,26.5 46,29 35.5,32.5 32,45 28.5,32.5 18,29 28.5,26.5" fill="url(#${id}g)"/>
  <polygon points="32,22 34.2,27.2 39.5,29 34.2,30.8 32,37 29.8,30.8 24.5,29 29.8,27.2" fill="url(#${id}a)"/>
  <circle cx="32" cy="29" r="2.6" fill="#fffdf2"/>`
}

const RENDERERS = {
  bronze: bronzeBody,
  silver: silverBody,
  gold: goldBody,
  platinum: platinumBody,
  diamond: diamondBody,
  blackhawk: blackhawkBody,
  marshal: marshalBody,
}

export function rankBadgeSvg(tierId = 'silver', size = 32, label = '') {
  const key = RENDERERS[tierId] ? tierId : 'silver'
  const uid = `rb${++badgeUid}`
  const body = RENDERERS[key](uid)
  const aria = label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'
  return `<svg class="rk-badge rk-${key}" style="--rk-sz:${size}px" viewBox="0 0 64 64" width="${size}" height="${size}"${aria}>${body}</svg>`
}

export const ALL_RANK_TIERS = RANK_TIERS
