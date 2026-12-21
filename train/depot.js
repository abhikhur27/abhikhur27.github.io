import { pose, names } from './continent.js'
import { clamp } from './renderer.js'
export const apron = { left: -18, right: 14, near: 2.4, far: 13 }
export const seat = { x: 10, z: 12 }
const ink = new Float64Array(3)
function sign(g, at, label, id = 5, light = 1) {
  const d = g.project(...at, ink)
  if (d < 0.45 || d > 47) return
  const x = Math.round(ink[0] - label.length / 2),
    y = Math.floor(ink[1])
  if (x < 0 || x + label.length > g.cols) return
  for (let i = 0; i < label.length; i++)
    g.write(g.idx(x + i, y), d - 0.1, label[i], id === 11 ? 'gold' : 'ivory', light, id)
}
const paint = ['wood', 'crimson', 'paper', 'wood', 'sand', 'wood', 'silver']
const roofs = ['crimson', 'slate', 'pine', 'iron', 'terracotta', 'pine', 'pullmanGreen']
const lit = { mat: 'warmWindow', ch: '#', light: 1 },
  mullion = { ch: '+', mat: 'brass' },
  board = { ch: '|' },
  stripe = { ch: '=', mat: 'wood' }
function windowPane(f, u, v) {
  const s = Math.abs(u - Math.round(u / 2) * 2)
  if (f === 2 && s < 0.6 && v > -0.95 && v < 1 - s * s) return s < 0.09 || Math.abs(v) < 0.1 ? mullion : lit
  return Math.abs(v % 1) < 0.09 ? stripe : board
}
function traveler(g, p, j, x, t, boarding, wave) {
  const body = ['wood', 'autumnRed', 'gold', 'pullmanGreen'][j]
  const at = (a, b, c = 0) =>
    p(
      x + a,
      0.52 + b + 0.09 * Math.sin(2 * t + j) + boarding * 0.24 * Math.abs(Math.sin(t * 6 + j)),
      -2.96 + c,
    )
  const oval = (a, b, c, size, mat) => g.oval(at(a, b, c), size, p.axes, mat, 0.18, 5)
  oval(0, 0.51, 0, [0.44, 0.52, 0.35], body)
  oval(0, 1, 0, [0.46, 0.4, 0.38], body)
  for (const k of [-1, 1]) {
    if (j < 2) oval(0.26 * k, 1.32, 0, [0.14, 0.18, 0.14], body)
    g.point(...at(0.18 * k - 0.046, 1.08, 0.4), 'o', 'ivory', 1, 5)
  }
  g.point(...at(-0.045, 0.94, 0.45), j === 2 ? '>' : 'v', 'coal', 1, 5)
  oval(0, 0.75, 0, [0.47, 0.069, 0.43], j % 2 ? 'gold' : 'crimson')
  if (j > 1) {
    oval(0, 1.4, 0, [0.34, 0.15, 0.36], 'slate')
    oval(0, 1.32, 0, [0.49, 0.06, 0.44], 'iron')
  }
  if (wave) {
    const a = 0.55 + 0.18 * Math.sin(t * 9 + j)
    g.seg3D(at(0.32, 0.6), at(a, 1.1), '', body, 1, 5)
    g.point(...at(a, 1.1), 'o', 'ivory', 1, 5)
  } else g.box(at(0.51, 0.27), [0.22, 0.24, 0.16], p.axes, 'wood', { id: 5 })
}
export function depot(g, w, t, sim) {
  if (Math.abs(w.stopX) > 75) return
  const station = w.depot === w.stopX
  const { at: p, axes, vertical, wheel } = pose(w, w.stopX)
  p.axes = axes
  const box = (x, y, z, a, b, c, m, pattern, id = 5) => g.box(p(x, y, z), [a, b, c], axes, m, { id, pattern })
  const line = (a, b, m = 'wood', ch = '', id = 5) => g.seg3D(a, b, ch, m, 0.95, id)
  const rail = station ? 'wood' : w.region === 4 ? 'rock' : 'iron'
  // The same dimensions constrain the walker. Leave the wheel side open.
  const { left, right, near, far } = apron
  for (const side of [left - 0.45, right + 0.45]) {
    for (let z = near; z <= far + 0.5; z += 2.1) line(p(side, -0.46, z), p(side, 0.96, z), rail)
    line(p(side, 0.92, near), p(side, 0.92, far + 0.44), rail)
  }
  for (let x = left; x <= right; x += 2) line(p(x, -0.44, far + 0.44), p(x, 0.82, far + 0.44), rail)
  line(p(left - 0.45, 0.82, far + 0.44), p(right + 0.45, 0.82, far + 0.44), rail)
  line(p(left, -0.11, near - 0.27), p(right, -0.11, near - 0.27), 'rock')
  const bx = seat.x,
    bz = seat.z
  if (!station) {
    if (w.region === 4 || w.coast > 0.5) box(bx, 0.06, bz, 1.83, 0.35, 0.58, 'rock', null, 11)
    else if (w.region === 5 || w.region === 1)
      g.cylinder(p(bx, 0.12, bz), 0.37, 1.9, axes, 'wood', { id: 11 })
    else
      for (const k of [-1, 1])
        line(p(bx + k * 1.7, -0.3, bz + 0.42), p(bx + k * 1.7, 1.52, bz + 0.42), 'brass')
  }
  for (const k of [-1, 1]) {
    box(bx + k, 0.12, bz, 0.095, 0.61, 0.32, rail, null, 11)
    line(p(bx + k, 0.34, bz), p(bx + k, 1.22, bz + 0.4), rail, '', 11)
  }
  box(bx, 0.42, bz, 1.4, 0.1, 0.37, 'wood', null, 11)
  box(bx, 1, bz + 0.4, 1.4, 0.23, 0.09, 'wood', null, 11)
  if (w.walking) sign(g, p(bx, 1.78, bz), '◆ Bench', 11, 0.83 + 0.17 * Math.sin(t * 3))
  if (!station) return
  if (sim.whistleAge > 5) for (let i = 0; i < 3; i++) g.point(...p(5 + i * 0.6, 5.33, -5), 'v', 'ivory', 1, 8)
  const roof = roofs[w.region],
    wall = paint[w.region],
    rise = w.region === 3 ? 1.56 : w.region === 4 ? 0.43 : 0.94
  box(1, 0.03, -5.7, 16, 0.46, 3.63, 'wood', (_, u) => (Math.abs(u % 0.52) < 0.08 ? stripe : null))
  for (let n = 0; n < 4; n++) box(17 + n * 0.37, 0.37 - 0.19 * n, -4, 0.23, 0.1, 1.57, 'rock')
  for (let x = -15; x < 17; x += 2) line(p(x, 0.46, -9), p(x, 1.5, -9))
  line(p(-15, 1.5, -9), p(17, 1.5, -9), 'brass')
  box(7, 2.84, -7.7, 6, 2.36, 2.18, wall, windowPane)
  for (const k of [-1, 1])
    g.wedge(p(7, 5.14 + rise, -7.7 + k * 1.3), [6.64, rise, 1.32], axes, roof, k * 2, { id: 5 })
  box(7, 5.2 + 2 * rise, -7.7, 6.8, 0.11, 0.12, 'brass')
  box(6, 3.61, -4.21, 8, 0.17, 1.77, roof)
  for (let x = -2; x <= 14; x += 4) {
    g.cylinder(p(x, 2, -3.55), 0.12, 1.55, vertical, rail, { id: 5 })
    for (const k of [-1, 1]) line(p(x, 2.68, -3.55), p(x + k * 0.72, 3.53, -3.55), 'brass')
    line(p(x + 1, 3.53, -3.31), p(x + 1, 2.98, -3.31))
    g.oval(p(x + 1, 2.91, -3.31), [0.19, 0.29, 0.19], axes, 'warmWindow', 0, 5)
    g.oval(p(x + 1, 0.495, -3.31), [0.91, 0.021, 0.68], axes, 'brass', 0, 5)
  }
  box(6, 4.15, -3.1, 3.9, 0.42, 0.09, 'coal')
  sign(g, p(6, 4.15, -2.95), names[w.station].toUpperCase())
  box(11, 6.3, -7.6, 0.44, 1.81, 0.47, 'rock')
  for (let i = 0; i < 10; i++) {
    const h = (i * 0.38 + t * 0.71) % 3.8
    g.point(...p(11 - h * 0.47 + 0.19 * Math.sin(h * 4), 8.17 + h, -7.6), '~', 'steam', 0.92 - h * 0.21, 8)
  }

  // Clock hands ride just in front of the glazed dial.
  box(3, 6, -6, 1.48, 3.12, 1.27, wall)
  for (const k of [-1, 1]) g.wedge(p(3 + k * 0.93, 9.89, -6), [0.94, 0.99, 1.64], axes, roof, k, { id: 5 })
  g.cylinder(p(3, 7.46, -4.66), 1.27, 0.1, wheel, 'brass', { id: 5 })
  g.cylinder(p(3, 7.46, -4.54), 1.09, 0.076, wheel, 'ivory', { id: 5, light: 0.95 })
  for (let j = 0; j < 12; j++)
    g.point(...p(3 + 0.95 * Math.sin(j * 0.524), 7.46 + 0.95 * Math.cos(j * 0.524), -4.42), '·', 'coal', 1, 5)
  for (const a of [(w.hour * Math.PI) / 6, w.hour * Math.PI * 2])
    line(p(3, 7.46, -4.38), p(3 + 0.81 * Math.sin(a), 7.46 + 0.81 * Math.cos(a), -4.38), 'coal')
  for (const k of [-1, 1]) {
    line(p(-7 + k * 1.35, 0, -5), p(-7 + k * 1.35, 4, -5))
    line(p(-7 - k * 1.35, 0, -5), p(-7 + k * 1.35, 4, -5))
    g.cylinder(p(-7, 5.5 + k * 1.1, -6), 1.81, 0.095, vertical, 'iron', { id: 5 })
  }
  g.cylinder(p(-7, 5.5, -6), 1.74, 1.52, vertical, 'wood', { id: 5, ch: '|' })
  g.shape(5, p(-7, 7.61, -6), [2, 0.74, 2], axes, roof, { id: 5 })
  line(p(-7, 4.4, -5), p(-5, 3.8, -2.1), 'iron')
  line(p(-5, 3.8, -2.1), p(-5, 1.55, -2.1), 'brass', ':')
  for (let x = 1; x < 12; x += 5) {
    box(x, 0.92, -4.61, 1.12, 0.11, 0.34, 'wood')
    for (const k of [-1, 1]) line(p(x + 0.81 * k, 0.49, -4.61), p(x + 0.81 * k, 0.92, -4.61))
  }
  box(14, 1, -4, 1.14, 0.11, 0.63, 'iron')
  for (const k of [-1, 1]) {
    g.cylinder(p(14 + k * 0.76, 0.76, -3.45), 0.29, 0.09, wheel, 'coal', { id: 5 })
    box(14 + k * 0.46, 1.47, -4, 0.43, 0.4, 0.45, 'terracotta')
  }
  g.oval(p(14, 2, -4), [0.5, 0.31, 0.36], axes, 'sand', 0, 5)
  const boarding = sim.s.dwell > 0 ? clamp(1 - sim.s.dwell / (7 - sim.s.levels[3])) : 0
  const wave = sim.whistleAge < 3 || w.depot < -0.1
  const clear = clamp(Math.abs(w.depot) / 7 + boarding + +(sim.whistleAge < 2))
  const end = p(16 + 1.42 * Math.cos(clear), 5.2 + 1.42 * Math.sin(clear), -2.61)
  line(p(16, 0.44, -2.61), p(16, 5.45, -2.61), 'iron')
  line(p(16, 5.2, -2.61), end, 'crimson')
  g.point(...end, '●', clear > 0.55 ? 'signalGreen' : 'signalRed', 1, 5)
  for (let j = 0; j < 4; j++) {
    const x = 5.54 + j * 1.92
    traveler(g, p, j, x - (x + 13) * clamp(boarding * 1.36 - j * 0.12), t, boarding, wave)
  }
}
