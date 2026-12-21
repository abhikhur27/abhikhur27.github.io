import { clamp, TAU, AXES } from './renderer.js'
import { lobe } from './field.js'
import { pose } from './continent.js'
import { engines } from './progression.js'

const colors = [
  ['iron', 'crimson', 'brass'],
  ['silver', 'crimson', 'gold'],
  ['daylightOrange', 'crimson', 'coal'],
  ['pullmanGreen', 'pullmanGreen', 'brass'],
  ['slate', 'slate', 'silver'],
  ['pullmanGreen', 'daylightOrange', 'gold'],
]
const puff = [
  lobe(0, 0, 0, 1, 0.75, 0.8),
  lobe(0.62, 0.15, 0, 0.65, 0.64, 0.64),
  lobe(-0.55, 0.3, 0.1, 0.8, 0.61, 0.72),
]
const bright = { mat: 'warmWindow', light: 1, ch: '#' },
  bar = { mat: 'brass', light: 1, ch: '=' },
  slat = { mat: 'wood', ch: '|' },
  shutter = { mat: 'coal', ch: '|' },
  rim = { mat: 'silver', ch: 'O', light: 0.93 }
const steel = { mat: 'iron', ch: '+', light: 0.92 },
  strap = { mat: 'brass', ch: '|', light: 1 }
const trim = { id: 1, light: 0.95 }
function driver(g, frame, x, r, side, angle, big = true) {
  const { at, wheel } = frame
  const y = r + 0.08,
    z = side * 1.01
  const a = angle + side * 1.57
  g.cylinder(at(x, y, z), r, 0.14, wheel, 'coal', {
    id: 2,
    pattern: (f, u, v) => {
      if (f) return rim
      const d = (u * u + v * v) / (r * r)
      if (d > 0.74) return rim
      if (d < 0.08) return bar
      if (big && Math.cos(10 * (Math.atan2(u, v) - a)) > 0.18) return steel
      return null
    },
  })
  return at(x + 0.54 * r * Math.cos(a), y + 0.54 * r * Math.sin(a), side * 1.23)
}
export function dimensions(s) {
  const [, , lead, count, trail, r] = engines[s.engine]
  const span = (count - 1) * (r + 0.06)
  const front = span + lead * 1.04 + 1.7,
    back = -span - trail * 1.03 - 2.1
  return { lead, count, trail, r, span, front, back, stack: front - 1.27 }
}

function runningGear(g, w, s, sim, d) {
  const { count, span, r, lead, trail, front, back } = d
  const groups = count === 8 ? 2 : 1
  for (let n = 0; n < groups; n++) {
    const axles = count / groups,
      mid = groups === 1 ? 0 : (n ? 1 : -1) * (r + 0.06) * 4
    const frame = pose(w, mid),
      { at } = frame
    const angle = sim.angle + n * 0.41
    for (const k of [-1, 1]) {
      let pin
      for (let j = 0; j < axles; j++) {
        const x = (2 * j - axles + 1) * (r + 0.06)
        const next = driver(g, frame, x, r, k, angle)
        if (pin) g.seg3D(pin, next, '=', 'brass', 1, 2)
        pin = next
      }
      const end = (axles - 1) * (r + 0.06) + 1.56
      const cross = at(end + 0.44 * Math.cos(angle + k * 1.57), r + 0.21, k * 1.27)
      g.seg3D(pin, cross, '', 'silver', 1, 2)
      g.seg3D(at(end - 0.78, r + 0.21, k * 1.25), at(end + 0.68, r + 0.21, k * 1.25), '─', 'iron', 1, 2)
      if (s.levels[2] > 0) g.seg3D(at(end - 0.21, r + 0.8, k * 1.29), cross, '', 'brass', 1, 2)
      g.cylinder(at(end + 0.4, r + 0.23, k * 1.04), 0.29, 0.59, frame.axes, 'iron', { id: 2 })
    }
  }
  const frame = pose(w, 0)
  for (let k of [-1, 1]) {
    for (let j = 0; j < lead; j++) driver(g, frame, front - 0.96 - j * 1.02, 0.48, k, sim.angle * 2, false)
    for (let j = 0; j < trail; j++) driver(g, frame, back + 1.25 + j * 0.99, 0.45, k, sim.angle * 2, false)
  }
}

function locomotive(g, w, s, sim, t, d) {
  const { front: f, back: b, stack: x } = d
  const [iron, cab, metal] = colors[s.paint],
    frame = pose(w, 0),
    { at, axes, vertical } = frame
  const box = (u, y, z, h, m, o) => g.box(at(u, y, z), h, axes, m, o || { id: 1 })
  const pipe = (u, y, z, r, h, m, o) => g.cylinder(at(u, y, z), r, h, vertical, m, o || { id: 1 })
  const cy = 2.64,
    mid = (b + f) / 2
  box(mid, 1.52, 0, [(f - b) / 2, 0.2, 1.04], 'coal')
  box(mid, 1.84, 0, [(f - b) / 2 + 0.15, 0.11, 1.19], metal, trim)
  box(b + 1.4, 1.24, 0, [1.15, 0.44, 1.02], 'firebox', {
    id: 1,
    light: sim.stoke ? 1 : 0.6 + 0.19 * Math.sin(t * 15),
    ch: '#',
  })
  const cb = b + 1.39
  box(cb, 3, 0, [1.46, 1.24, 1.16], cab, {
    id: 1,
    pattern: (face, u, v) => {
      if (v < -0.91) return bar
      if (face === 2 && v > -0.14 && v < 0.91 && Math.abs(u) < 1.15 && Math.abs(u) > 0.08)
        return Math.abs(u + 0.6) < 0.22 && v < 0.63 ? shutter : bright
      return null
    },
  })
  box(cb, 4.3, 0, [1.8, 0.14, 1.42], metal)
  box(cb, 4.51, 0, [1.84, 0.11, 1.44], 'coal')
  const len = (f - b - 2.7) * 0.5
  g.cylinder(at(f - len - 0.21, cy, 0), 0.96, len, axes, iron, {
    id: 1,
    gloss: 0.36,
    pattern: (face, u, v) => {
      if (!face) return null
      if (Math.abs(u % 1.46) < 0.13) return strap
      if (Math.abs(v) < 0.08 && Math.cos(u * 11) > 0.2) return steel
      return null
    },
  })
  if (s.engine === 3)
    box(mid + 1.2, 3.28, 0, [(f - b - 3) / 2, 0.62, 1.03], iron, {
      id: 1,
      pattern: (face, u, v) => (Math.abs(v) < 0.14 ? bar : null),
    })
  for (const u of [x - 1.45, x - 2.78]) {
    pipe(u, 3.68, 0, 0.46, 0.41, metal)
    g.oval(at(u, 4.05, 0), [0.46, 0.26, 0.46], axes, metal, 0.35, 1)
  }
  for (const k of [-1, 1]) {
    g.seg3D(at(cb + 1, 2.91, k * 1.045), at(f - 0.31, 2.91, k * 1.045), '─', metal, 0.95, 1)
    g.seg3D(at(b, 1.73, k * 1.29), at(f, 1.73, k * 1.29), '━', cab, 0.96, 1)
    for (let j = 0; j < 5; j++)
      g.seg3D(
        at(b - 0.26, j * 0.29 + 0.24, k * 1.24),
        at(b + 0.38, j * 0.29 + 0.24, k * 1.24),
        '=',
        metal,
        0.86,
        1,
      )
  }
  for (const off of s.stack === 3 ? [-0.36, 0.36] : [0]) {
    pipe(x + off, 4.14, 0, 0.295, 0.79, 'coal')
    if (s.stack === 0) pipe(x, 4.58, 0, 0.55, 0.32, iron)
    if (s.stack === 2) g.oval(at(x, 4.56, 0), [0.7, 0.52, 0.7], axes, iron, 0.21, 1)
    pipe(x + off, 4.95, 0, [0.62, 0.35, 0.58, 0.34][s.stack], 0.09, metal)
  }
  g.cylinder(at(f - 0.1, cy, 0), 1, 0.19, axes, 'coal', {
    id: 1,
    pattern: (face, u, v) => (!face && u * u + v * v > 0.78 ? rim : null),
  })
  g.cylinder(at(f + 0.11, cy, 0), 0.33, 0.08, axes, 'brass', trim)
  g.point(...at(f + 0.22, cy, 0), '7', 'coal', 1, 1)
  const pilot = s.pilot === 0 ? 'wood' : s.pilot === 1 ? 'iron' : 'silver'
  g.wedge(at(f + 0.63, 0.89, 0), [0.95, 0.76, 1.3], axes, pilot, 0, {
    id: 1,
    pattern: (face, u, v, n, x, y, z) => (s.pilot === 2 ? null : Math.cos(z * 15) > 0.05 ? shutter : strap),
  })
  box(f + 1.56, 0.19, 0, [0.1, 0.1, 1.46], cab, trim)

  const gyralight = s.lamp === 2
  const offset = gyralight ? 0.21 * Math.sin(2 * t) : 0
  for (const z of gyralight ? [-0.24, 0.24] : [0]) {
    g.cylinder(at(f, 3.84, z), 0.37, 0.38, axes, metal, trim)
    g.cylinder(at(f + 0.42, 3.84, z), 0.29, 0.1, axes, 'headlight', trim)
    g.point(...at(f + 0.56, 3.84, z), '★', 'headlight', 1, 1)
  }
  if (s.lamp === 3) for (const k of [-1, 1]) g.point(...at(f, 2, k), '●', 'signalGreen', 1, 1)
  const power = w.light.night + w.light.dusk + (w.weather === 'Mist' ? 1 : 0)
  if (power > 0.18)
    for (let i = 0; i < 250; i++) {
      const length = ((i * 37) % 251) * 0.085,
        angle = i * 2.4
      g.point(
        ...at(
          f + 0.6 + length,
          3.84 + length * (0.17 * Math.sin(angle) - 0.12 + offset * 0.4 * Math.cos(t)),
          length * (0.22 * Math.cos(angle) + offset),
        ),
        length < 4 ? ':' : '.',
        'headlight',
        power * (1 - length / 22) * 0.75,
        8,
      )
    }
  if (s.pilot === 2 && w.season === 3 && s.speed > 0)
    for (let i = 0; i < 24; i++) {
      const q = (t * 1.4 + i * 0.17) % 1
      g.point(
        ...at(f + 1 - q * 3, Math.sin(q * 3.14), Math.sign(i - 12) * (1 + q * 1.7)),
        '*',
        'snow',
        0.9,
        8,
      )
    }
  runningGear(g, w, s, sim, d)
}

export const carLength = (i) => (i === 0 ? 6 : i === 9 ? 7 : 10)
export function carCenter(s, i) {
  let x = dimensions(s).back
  for (let j = 0; j <= i; j++) {
    const length = carLength(s.cars[j])
    x -= 0.46 + length * (j === i ? 0.5 : 1)
  }
  return x
}
function carriage(g, w, s, index, t) {
  const car = s.cars[index],
    x = carCenter(s, index),
    id = 3 + (index % 2)
  const { at, axes, wheel, vertical } = pose(w, x),
    l = carLength(car) / 2
  const [iron, paint, metal] = colors[s.paint]
  const box = (u, y, z, h, m, pattern) => g.box(at(u, y, z), h, axes, m, { id, pattern })
  box(0, 1.14, 0, [l, 0.26, 1.14], 'coal')
  box(l, 1, 0, [0.58, 0.11, 0.15], 'railSteel')
  for (const k of [-1, 1])
    for (const j of [-1, 1]) {
      const u = k * (l - 1.3) + j * 0.52
      g.cylinder(at(u, 0.55, 0), 0.48, 1.1, wheel, 'iron', {
        id,
        pattern: (f, u, v) => (!f && u * u + v * v < 0.07 ? shutter : null),
      })
    }

  if (car === 0) {
    box(0, 2, 0, [l, 0.76, 1.18], iron, (f, u, v) => (Math.abs(v) > 0.61 ? bar : null))
    for (let j = 0; j < 15; j++)
      g.oval(
        at(j * 0.26 - 1.44, 2.79, 0.47 * Math.sin(j)),
        [0.6, 0.26 + 0.14 * Math.sin(j * 31), 0.61],
        axes,
        'coal',
        0.32,
        id,
        true,
      )
    g.cylinder(at(-2.38, 2.8, 0), 0.44, 0.15, vertical, metal, { id })
  } else if (car === 7) {
    g.cylinder(at(0, 2.43, 0), 1.07, l - 0.3, axes, 'silver', {
      id,
      pattern: (f, u) => (Math.abs(u % 2) < 0.15 ? shutter : null),
    })
    box(0, 3.62, 0, [0.49, 0.13, 0.41], 'coal')
  } else if (car === 8) {
    for (let i = 0; i < 3; i++)
      for (let j = -1; j <= 1; j++)
        g.cylinder(at(0, 1.7 + i * 0.65, j * 0.69), 0.34, l - 0.14, axes, 'wood', { id })
    for (let k of [-1, 1])
      box(0, 2.4, k * 1.18, [l, 0.96, 0.06], 'iron', (f, u) => (Math.abs(u % 2) < 0.14 ? steel : false))
  } else if (car === 6 || car === 2) {
    box(0, 2.66, 0, [l, 1.37, 1.2], car === 6 ? 'crimson' : paint, (f, u, v) =>
      Math.abs(u) < 1.27 ? slat : Math.cos(7 * u) > 0.79 ? shutter : null,
    )
    if (car === 2) g.seg3D(at(-1, 2, 1.2), at(-0.65, 2.6 + Math.sin(t) * 0.31, 2), '', 'brass', 1, id)
  } else {
    const caboose = car === 9,
      body = caboose ? 'crimson' : paint,
      end = caboose || car === 5 ? l - 0.68 : l
    box(0, 2.65, 0, [end, 1.28, 1.19], body, (f, u, v) => {
      if (Math.abs(v + 0.65) < 0.14) return bar
      if (f !== 2 || Math.abs(u) > end - 0.22) return null
      const h = car === 3 ? Math.abs(v - 0.16) - 0.51 : v - 0.21
      const width = car === 4 ? 3.1 : caboose ? 2.4 : 4.3
      if (
        Math.cos(u * width) > (car === 4 ? -0.71 : -0.34) + 0.46 * h * h &&
        Math.abs(h) < (car === 3 ? 0.28 : 0.5)
      )
        return car === 4 && Math.sin(t * 4 + u) > 0.88 ? bar : bright
      return null
    })
    if (car === 1 && Math.sin(t * 0.52) > 0.1) {
      const h = 2.72 + 0.067 * Math.sin(t * 3)
      g.oval(at(0, h, 1.21), [0.26, 0.26, 0.085], axes, 'wood', 0.1, id)
      for (const k of [-1, 1]) g.point(...at(k * 0.13, h + 0.052, 1.32), 'o', 'ivory', 1, id)
    }
    box(0, 4, 0, [end + 0.11, 0.13, 1.29], metal)
    box(0, 4.18, 0, [end - 0.26, 0.13, 1.11], 'iron')
    if (car === 5) g.oval(at(0, 4.23, 0), [2.94, 0.86, 1.04], axes, 'glass', 0.45, id)
    else
      box(0, 4.33, 0, [caboose ? 0.96 : end - 0.63, caboose ? 0.74 : 0.23, 0.78], body, (f, u, v) =>
        caboose && v > -0.12 ? bright : null,
      )
    if (end < l) {
      for (const k of [-1, 1]) {
        g.seg3D(at(-l, 1.4, k), at(-l, 2.46, k), '|', metal, 1, id)
        g.seg3D(at(-l, 2.46, k), at(-end, 2.46, k), '─', metal, 1, id)
        g.point(...at(-l, 2.45, k), '●', 'signalRed', 1, id)
      }
      g.seg3D(at(-l, 2.46, -1), at(-l, 2.46, 1), '', metal, 1, id)
      if (car === 5) g.cylinder(at(-l, 2, 0), 0.43, 0.09, axes, 'brass', { id })
    }
  }
}
export function train(g, w, sim, t) {
  const s = sim.s,
    d = dimensions(s)
  locomotive(g, w, s, sim, t, d)
  for (let i = 0; i < s.cars.length; i++) carriage(g, w, s, i, t)
  const winter = w.season === 3
  for (let j = 0; j < sim.smoke.length; j++) {
    const p = sim.smoke[j]
    if (p.age > p.life) continue
    const q = p.age / p.life,
      k = (0.28 + 0.88 * q) * (winter ? 1.22 : 1),
      x = d.stack + p.x,
      y = 5 + p.y,
      z = p.z
    const m = winter ? 'steam' : 'smoke'
    if (j % 4 === 0 && q < 0.58) g.organic([x, y, z], AXES, k, [-1.6, -1, -1, 1.6, 1.2, 1], puff, m, 8)

    for (let i = 0; i < 5; i++)
      g.point(
        x + k * Math.sin(7 * i + j),
        y + k * Math.cos(i + j),
        z + 0.35 * Math.sin(i),
        '@#0Oo~.'[Math.floor(q * 6.99)],
        m,
        1 - q * 0.7,
        8,
      )
    if (j % 3 === 0 && q < 0.5) g.point(x - 1, 0.6 + p.y * 0.32, 1.34 + p.drift, '~', 'steam', 1 - q, 8)
  }
  if (winter && s.speed > 1 && !s.reduced)
    for (let j = 0; j < 28; j++) {
      const v = (j * 0.133 + t * 1.54) % 1
      g.point(
        d.front - v * 2,
        0.25 + Math.sin(v * 3.14) * 0.79,
        (j % 2 ? 1 : -1) * (1 + v * 1.43),
        '*',
        'snow',
        1 - v * 0.51,
        8,
      )
    }
  for (const p of sim.birds)
    if (p.age < p.life) g.point(p.x, p.y, p.z, Math.cos(t * 9 + p.x) > 0 ? 'v' : '^', 'paper', 0.9, 8)
  if (w.light.night || sim.stoke)
    for (const p of sim.sparks)
      if (p.age < p.life) g.point(p.x, p.y, p.z, '.', sim.stoke ? 'ember' : 'starGold', 1, 8)
}
// Screen-space pose: the two lit edges stay a character apart at low density.
const fingers = [
  '      ___',
  "     /ooo'--.__",
  "     '==+++++++'---.__",
  "        ''---.+++++++'-.__",
  "    __        '---.+++++++-.",
  "   /oo'---..___    '-+++++++-.",
  "   '==+++++++++'----.+++++++++-.",
  "      ''---..+++++++++++++++++++-.",
  "            /'----.+++++++++++++++-.",
  "           ('---.++'++++++++++++++++\\",
  "            '---.++++++++++++++++++++\\",
  "                '--.++++++++++++++++++\\",
  "                    '-.++++++++++++++++\\",
  "                       '-.++++++++++++++\\",
  "                         '---.+++++++++++\\",
  '                            /+++++++++++++\\',
]
export function hand(g, sim, t) {
  const scale = g.cols > 165 && g.rows > 62 ? 2 : 1
  const lower = clamp((sim.montage || 0) * 6)
  const x = Math.max(16, Math.min(g.cols - 39 * scale, Math.floor(g.cols * 0.64 - 8 * scale)))
  const y = Math.floor(g.rows * (g.rows < 50 ? 0.47 : 0.54) + lower * g.rows * 0.55 - (sim.drag ? 1.7 : 0))
  const tip = x - Math.floor((14 - Math.min(6, sim.drags + sim.drag * 0.24) * 1.89) * scale)
  const ink = (x, y, ch, m, l = 1, id = 7, d = 0.087) => g.write(g.idx(x, y), d, ch, m, l, id)
  for (let r = 0; r < fingers.length; r++) {
    const line = fingers[r]
    for (let j = 0; j < line.length * scale; j++) {
      const ch = line[Math.floor(j / scale)]
      if (ch === ' ') continue
      const inside = ch === '+'
      ink(
        x + j,
        y + r,
        inside ? 'i;tLft:'[(r + j) % 7] : ch,
        inside ? 'skin' : ch === 'o' ? 'paper' : 'sand',
        inside ? 0.46 + 0.22 * Math.cos((0.29 * j) / scale - r * 0.6) : 0.96,
      )
    }
  }
  for (let j = tip + 1; j <= x + 13 * scale; j++)
    ink(j, y + 3, j < x + 4 * scale ? '━' : '=', j < x + 4 * scale ? 'ivory' : 'firebox', 1, 7, 0.078)
  ink(tip, y + 3, sim.drag ? '*@#'[Math.floor(t * 12) % 3] : '#', 'ember', sim.drag ? 1 : 0.73)
  if (lower === 1) return
  for (let i = 0; i < (sim.exhale ? 59 : 20); i++) {
    const h = (i * 0.057 + t * 0.36) % 1
    const curl = Math.sin(9 * h + t * 2) * 2 + Math.cos(17 * h - t) * 1.5
    ink(
      tip + curl - h * 9 + (i % 3) * h * 3,
      y + 2 - h * g.rows * 0.32,
      's~().'[i % 5],
      'steam',
      1 - 0.84 * h,
      8,
      0.12,
    )
  }
  if (sim.exhale > 1)
    for (let j = 0; j < 3; j++)
      ink(tip - j, y + 4 + (1.9 - sim.exhale) * (7 + 4 * j), '*.·'[j], 'ember', sim.exhale * 0.5, 8)
}
