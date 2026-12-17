import * as T from 'three'
import { canvasTex, mat, randomSequence } from './render.js'

// Generate the yarn once in fabric space. The three scales describe loose
// fibres, small clumps of nap, and patches burnished by contact.
function swatch(kind, grey, seed) {
  const random = randomSequence(seed)
  const size = 256
  const grain = new Float32Array(size * size)
  for (let i = 0; i < grain.length; i++) grain[i] = random() - 0.5
  const sample = (x, y) => grain[(y & (size - 1)) * size + (x & (size - 1))]
  function noise(x, y, period) {
    const i = x - (x % period),
      j = y - (y % period)
    const u = (x - i) / period,
      v = (y - j) / period
    return (
      (1 - v) * ((1 - u) * sample(i, j) + u * sample(i + period, j)) +
      v * ((1 - u) * sample(i, j + period) + u * sample(i + period, j + period))
    )
  }
  const rib = kind === 'rib'
  const loop = kind === 'loop'
  return canvasTex(size, size, (ctx, w, h) => {
    const pixels = ctx.createImageData(w, h)
    const { data } = pixels
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nap = noise(x, y, 4)
        const wear = noise(x, y, 16) + noise(x, y, 64)
        let shade = grey + 15 * wear + 31 * nap + 36 * sample(x, y)
        if (rib) {
          // A fine course runs across the finger. Offset adjacent loops
          // and let each course wander a little on the knitted backing.
          const row = ((y + 1.35 * wear + 0.46 * nap) * Math.PI) / 4
          const yarn = Math.cos((x * Math.PI) / 2 + 0.9 * Math.sin(row))
          shade += 15 * Math.sin(row) + 16 * yarn - 6 * Math.cos(2 * row)
        } else if (loop) {
          shade += 28 * nap + 42 * sample(x + 1, y - 1) + 22 * sample(x, y + 1)
        } else {
          shade += 18 * sample(x - 1, y + 1) + 13 * sample(x + 1, y - 1)
        }
        const i = 4 * (y * w + x)
        data[i] = data[i + 1] = data[i + 2] = shade
        data[i + 3] = 255
      }
    }
    ctx.putImageData(pixels, 0, 0)
    if (loop) {
      ctx.lineWidth = 1.25
      for (let i = 0; i < 4300; i++) {
        const x = random() * size,
          y = random() * size
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + 4 * random() - 1, y - random() * 5, x + 2.5, y + 0.8)
        ctx.strokeStyle = random() > 0.38 ? '#25282a66' : '#e1e1dd75'
        ctx.stroke()
      }
    }
  })
}

// Both hand meshes unwrap the four fingers, palm and thumb into 1:2:1
// strips. Their tips point to the top of the canvas. Stitches stay fixed
// to the fabric as the corresponding phalanges flex.
function gloveAtlas() {
  return canvasTex(1536, 576, (c) => {
    const weave = (kind, grey, seed) => c.createPattern(swatch(kind, grey, seed).image, 'repeat')
    const rib = weave('rib', 96, 173)
    const suede = weave('suede', 117, 779)
    const grip = weave('suede', 84, 346)
    const patch = weave('suede', 135, 951)
    c.scale(0.75, 0.75)
    c.lineJoin = c.lineCap = 'round'
    function line(color, width, dash = []) {
      c.strokeStyle = color
      c.lineWidth = width
      c.setLineDash(dash)
      c.stroke()
    }
    function binding() {
      line('#10111380', 11)
      line('#26272a', 5)
      line('#999b9a', 1.7)
    }
    function stitch(reinforced = false) {
      line('#18191b99', 6)
      line('#414345', 4.6, [7, 8])
      line(reinforced ? '#dad8d2' : '#b3b4b0', 2.5, [7, 8])
    }
    // Shallow compression folds taper off before the bound edge.
    function fold(x, y, width, bend) {
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 0.45 * width, y + bend, x + width, y - 7)
      line('#15161833', 12)
      line('#14161750', 3)
      c.beginPath()
      c.moveTo(x, y + 4)
      c.quadraticCurveTo(x + 0.45 * width, y + bend + 4, x + width, y - 3)
      line('#bdbebd45', 3)
    }
    function strip(x, w, fabric) {
      c.save()
      c.translate(x, 0)
      c.beginPath()
      c.rect(0, 0, w, 768)
      c.clip()
      c.fillStyle = fabric
      c.fillRect(0, 0, w, 768)
    }
    function panel(fabric) {
      c.fillStyle = fabric
      c.fill()
      binding()
    }

    // A gusset separates the ribbed back of each finger from the grip.
    strip(0, 512, rib)
    // Keep the binding on the side, including where the fingertip curls.
    c.beginPath()
    c.moveTo(58, -10)
    c.bezierCurveTo(164, 28, 159, 65, 174, 134)
    c.bezierCurveTo(187, 231, 212, 389, 184, 519)
    c.lineTo(156, 790)
    c.lineTo(496, 790)
    c.lineTo(496, -10)
    panel(suede)
    c.beginPath()
    c.moveTo(190, -10)
    c.bezierCurveTo(280, 61, 219, 172, 249, 292)
    c.lineTo(246, 790)
    c.lineTo(472, 790)
    c.lineTo(472, -10)
    panel(grip)
    c.beginPath()
    c.moveTo(85, -10)
    c.bezierCurveTo(177, 22, 171, 65, 185, 134)
    c.bezierCurveTo(198, 231, 223, 389, 195, 519)
    stitch()
    for (const y of [165, 363]) {
      fold(259, y - 9, 152, 27)
      fold(298, y + 13, 152, 15)
      c.beginPath()
      c.moveTo(-12, y)
      c.quadraticCurveTo(84, y + 30, 178, y + 2)
      c.lineTo(181, y + 47)
      c.quadraticCurveTo(86, y + 72, -12, y + 42)
      panel(grip)
      c.beginPath()
      c.moveTo(4, y + 12)
      c.quadraticCurveTo(89, y + 40, 172, y + 16)
      stitch()
    }
    fold(113, 128, 53, 11)
    fold(49, 238, 128, 18)
    c.restore()

    // Palm reinforcement curves away from the thenar pad.
    strip(512, 1024, suede)
    c.beginPath()
    c.moveTo(464, -20)
    c.bezierCurveTo(473, 218, 583, 224, 585, 354)
    c.bezierCurveTo(583, 575, 706, 614, 739, 790)
    c.lineTo(1008, 790)
    c.lineTo(1008, -20)
    panel(grip)
    c.beginPath()
    c.moveTo(479, -20)
    c.bezierCurveTo(495, 216, 597, 224, 599, 351)
    c.bezierCurveTo(604, 581, 723, 614, 753, 790)
    stitch()
    c.beginPath()
    c.moveTo(14, -20)
    c.lineTo(54, 400)
    c.quadraticCurveTo(228, 546, 465, 397)
    c.lineTo(415, -20)
    panel(rib)
    c.beginPath()
    c.moveTo(34, 238)
    c.lineTo(64, 393)
    c.quadraticCurveTo(229, 530, 449, 390)
    c.lineTo(435, 261)
    stitch()
    fold(641, 245, 207, 19)
    fold(688, 270, 118, 12)
    c.restore()

    // The thumb has a single flexible knuckle, with a brushed inset below
    // the fingertip and two rows of lockstitch at the loaded edge.
    strip(1536, 512, suede)
    c.beginPath()
    c.moveTo(-12, -12)
    c.lineTo(182, -12)
    c.bezierCurveTo(231, 87, 163, 201, 176, 306)
    c.quadraticCurveTo(185, 452, 224, 574)
    c.lineTo(-12, 640)
    panel(rib)
    c.beginPath()
    c.moveTo(271, -12)
    c.bezierCurveTo(211, 125, 195, 298, 228, 393)
    c.quadraticCurveTo(264, 536, 383, 790)
    c.lineTo(500, 790)
    c.lineTo(500, -12)
    panel(grip)
    c.beginPath()
    c.moveTo(204, 5)
    c.bezierCurveTo(234, 84, 166, 189, 191, 333)
    c.quadraticCurveTo(208, 491, 304, 629)
    stitch()
    c.beginPath()
    c.moveTo(-10, 191)
    c.lineTo(174, 210)
    c.lineTo(183, 342)
    c.lineTo(-10, 336)
    panel(suede)
    fold(87, 247, 74, 7)
    fold(213, 183, 112, -8)
    fold(240, 199, 91, -3)
    c.beginPath()
    c.moveTo(-10, 137)
    c.quadraticCurveTo(110, 103, 183, 144)
    c.lineTo(171, 232)
    c.quadraticCurveTo(73, 201, -10, 248)
    panel(patch)
    c.beginPath()
    c.moveTo(-10, 305)
    c.quadraticCurveTo(113, 348, 177, 304)
    c.lineTo(195, 439)
    c.quadraticCurveTo(121, 467, -10, 416)
    panel(grip)
    for (const y of [321, 333, 398, 411]) {
      c.beginPath()
      c.moveTo(0, y)
      c.quadraticCurveTo(101, y + 34, y < 350 ? 171 : 183, y + 3)
      stitch(true)
    }
    c.restore()
  })
}

let atlas, cuff, wrap
export function glovePanel() {
  const map = (atlas ??= gloveAtlas())
  return new T.MeshPhysicalMaterial({
    color: 0x666969,
    metalness: 0,
    roughness: 0.94,
    specularIntensity: 0.36,
    sheen: 0.36,
    sheenColor: 0x626568,
    sheenRoughness: 0.83,
    map,
    bumpMap: map,
    bumpScale: 0.0004,
    vertexColors: true,
  })
}

// UVs on the cylindrical wrist run along the arm in units of 113 mm.
// The loop strip fits between the two raised welts on the cuff.
function wristWrap(loop) {
  return canvasTex(512, 768, (c, w, h) => {
    const elastic = swatch('rib', 82, 394)
    c.fillStyle = c.createPattern(elastic.image, 'repeat')
    c.fillRect(0, 0, w, h)
    const top = h * (1 - 38 / 113),
      bottom = h * (1 - 7 / 113)
    c.fillStyle = c.createPattern(loop.image, 'repeat')
    c.fillRect(0, top, w, bottom - top)
    for (const y of [top + 11, bottom - 11]) {
      c.fillStyle = '#191b1d80'
      c.fillRect(0, y - 4, w, 8)
      c.fillStyle = '#c3c4c3'
      for (let x = 0; x < w; x += 16) c.fillRect(x, y - 1.25, 9, 2.5)
    }
  })
}

export function cuffFabric(banded = false) {
  const loop = (cuff ??= swatch('loop', 106, 850))
  const map = banded ? (wrap ??= wristWrap(loop)) : loop
  map.wrapS = map.wrapT = T.RepeatWrapping
  if (banded) map.repeat.set(4 / 0.9, 1)
  else map.repeat.set(3, 3)
  return mat(0x5b5e5f, 0, 0.97, { map, bumpMap: map, bumpScale: 0.00028 })
}
