import { AXES, UP, clamp, mix } from './renderer.js'
import { daylight } from './sky.js'
import { lobe } from './field.js'
export const regions = [
  'Atlantic Pine',
  'Appalachia',
  'Golden Plains',
  'Rockies',
  'Red Rock',
  'Sierra',
  'Pacific Cliffs',
]
export const borders = [0, 350, 750, 1350, 1950, 2450, 2750, 3000]
export const names = [
  'Port Alder',
  'Salt Point',
  'Mill Creek',
  'Blue Gap',
  'Laurel Fork',
  'Ash Hollow',
  'Prairie City',
  'Bison Bend',
  'Wheatland',
  'Cottonwood',
  'Summit Falls',
  'Silver Pass',
  'Eagle Rock',
  'Wind River',
  'Red Mesa',
  'Juniper',
  'Painted Arch',
  'Timber Run',
  'Sequoia',
  'Cypress Bay',
  'Pacific Terminus',
]
export const stations = names.map((name, i) => ({ name, mile: i * 150 }))
export const landmarks = [
  'Alder Light',
  'Deer hollow',
  'Bison herd',
  'Eagle aerie',
  'Sandstone arch',
  'Old growth',
  'Beacon Point',
]
export const direction = (s) => (s.legs % 2 ? -1 : 1)
export const nextStop = (s, step = 150) =>
  clamp((direction(s) > 0 ? Math.floor(s.miles / step) + 1 : Math.ceil(s.miles / step) - 1) * step, 0, 3000)
export const seasonOf = (s) => (s.seasonMode ? s.seasonMode - 1 : s.legs % 4)
export function hash(i, j = 0) {
  let a = Math.imul(i, 73856093) ^ Math.imul(j, 19349663)
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b)
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296
}
const heights = [50, 2500, 970, 9000, 5200, 3900, 180]
const ridges = [0.085, 0.22, 0.045, 0.38, 0.24, 0.29, 0.15]

export function route(s) {
  const mile = s.miles,
    dir = direction(s),
    pos = dir * 160 * mile
  let n = 0
  while (n < 6 && mile > borders[n + 1] - 20) n++
  const u = clamp((mile - borders[n] + 20) / 40),
    blend = u * u * (3 - 2 * u),
    prev = Math.max(0, n - 1)
  const region = blend > 0.5 ? n : prev,
    season = seasonOf(s)
  const ridge = mix(ridges[prev], ridges[n], blend)
  const height = mix(heights[prev], heights[n], blend)
  const grade = dir * ridge * (0.072 * Math.sin(mile * 0.31) + 0.036 * Math.sin(mile * 0.55))
  const elevation = Math.round(height * (1 - 0.14 * Math.cos(mile * 0.31) - 0.04 * Math.cos(mile * 0.55)))
  const station = Math.round(mile / 150),
    depot = (station * 150 - mile) * 160 * dir
  const overlook = (Math.round((mile - 75) / 150) * 150 + 75 - mile) * 160 * dir
  const bend = 0.0028 * Math.sin(mile * 1.38) + 0.0017 * Math.cos(mile * 0.8)
  const bridge = Math.abs((mile % 12) - 5) < 0.53 && Math.abs(depot) > 90
  const tunnel =
    (region === 3 || region === 5 || region === 1) &&
    Math.abs((mile % 14) - 8) < 0.76 &&
    Math.abs(depot) > 100 &&
    !bridge
  const front = hash(Math.floor(mile / 14), s.day + 8)
  const weather =
    season === 3
      ? 'Snow'
      : region === 4
        ? 'Clear'
        : front > 0.78
          ? ['Rain', 'Thunder', 'Leaves'][season]
          : front > 0.65
            ? 'Mist'
            : 'Clear'
  const light = daylight(s.hour, s.day)
  if (tunnel) light.night = 1
  return {
    region,
    prev,
    n,
    blend,
    ridge,
    grade,
    elevation,
    station,
    depot,
    overlook,
    bridge,
    tunnel,
    pos,
    mile,
    season,
    light,
    weather,
    hour: s.hour,
    calm: s.calm,
    dir,
    // Match the curvature at the engine without sending the last cars off a cubic tail.
    z(x) {
      const u = x / 22
      return 968 * bend * (1 - Math.cos(u)) + 1.15 * Math.sin(mile * 0.8) * (u - Math.sin(u))
    },
    y(x) {
      return grade * x + 0.0003 * Math.sin(mile * 0.42) * x * x
    },
  }
}
export function pose(w, x) {
  const z = w.z(x),
    y = w.y(x),
    a = Math.atan(w.z(x + 0.5) - w.z(x - 0.5)),
    b = Math.atan(w.y(x + 0.5) - w.y(x - 0.5))
  const c = Math.cos(a),
    d = Math.sin(a),
    e = Math.cos(b),
    f = Math.sin(b)
  const axes = [
    [c * e, f, d * e],
    [-c * f, e, -d * f],
    [-d, 0, c],
  ]
  function at(u, v, q) {
    return [x + u * c * e - v * c * f - q * d, y + u * f + v * e, z + u * d * e - v * d * f + q * c]
  }
  return { axes, at, vertical: [axes[1], axes[2], axes[0]], wheel: [axes[2], axes[0], axes[1]] }
}
const ground = ['grass', 'pine', 'prairieGold', 'rock', 'terracotta', 'pine', 'grass']
export function terrainH(x, z, w) {
  const d = Math.abs(z - w.z(x))
  if (w.bridge) return -9 + Math.min(7, Math.abs(z) * 0.12)
  if (d < 2.2) return w.y(x) - 0.16 - 0.11 * d
  if (((w.region === 0 || w.region === 6) && z < -5) || (Math.abs((w.mile % 8) - 4) < 0.4 && d > 6)) return -2
  return (
    w.y(x) -
    0.45 +
    Math.min(1, (d - 2.2) * 0.12) *
      (0.36 * Math.cos(x * 0.29 + w.pos * 0.29 + z * 0.32) + 0.24 * Math.sin(z * 0.53))
  )
}
export function scenery(g, w, t) {
  const [ex, ey, ez] = g.eye,
    { region, season, light } = w
  const cold = season === 3,
    mountain = region === 3,
    desert = region === 4
  const dark = light.night > 0.4 || w.tunnel || w.weather === 'Mist'
  const water = w.bridge ? -6 : -1.1
  for (let c = 0; c < g.cols; c++) {
    const a = Math.atan2(g.rx[c], -g.rz[c]) * 7 + w.pos * 0.003
    for (let layer = 0; layer < 3; layer++) {
      const peak = Math.abs(
        Math.sin(a * 0.56 + layer) +
          0.34 * Math.cos(a * 2.3) +
          0.17 * Math.sin(a * 7 + layer) +
          0.07 * Math.cos(a * 13),
      )
      const h = (0.66 - layer * 0.165) * w.ridge * (0.38 + 0.62 * peak)
      const top = desert ? Math.floor(h * 24) / 24 : h
      for (let r = 0, i = c; r < g.rows; r++, i += g.cols) {
        const y = g.ry[i]
        if (y > top) continue
        if (y < -0.044) break
        const k = hash(c, layer * 3 + r)
        if (k < 0.21) continue
        const snow = (mountain || cold) && y > top * 0.68 && layer === 0
        g.write(
          i,
          210 - layer * 48,
          y > top - 0.013 ? '^' : k > 0.86 ? '/' : k > 0.73 ? '\\' : k > 0.52 ? ':' : '.',
          snow ? 'snow' : desert ? 'terracotta' : layer === 0 ? 'mist' : layer === 1 ? 'slate' : 'pine',
          0.31 + k * 0.5 - layer * 0.06,
        )
      }
    }
  }

  for (let i = 0; i < g.depth.length; i++) {
    const dy = g.ry[i],
      dx = g.rx[i],
      dz = g.rz[i]
    if (w.tunnel) {
      const t1 = ((dz > 0 ? 5 : -5) - ez) / dz,
        t2 = dy > 0 ? (7 - ey) / dy : Infinity
      const d = Math.min(t1, t2)
      if (d > 0 && d < 95) {
        const x = ex + dx * d,
          y = ey + d * dy
        g.write(
          i,
          d,
          Math.abs((x + w.pos) % 5) < 0.22 ? '|' : hash(i >> 3) > 0.5 ? '#' : ':',
          'wood',
          x > 0 ? 0.85 : 0.45,
        )
      }
    }
    if (dy >= 0.02) continue
    const rate = dy - w.grade * dx
    if (rate >= -0.007) continue
    let d = (w.grade * ex - ey - 0.27) / rate
    for (let k = 0; k < 3; k++) {
      if (d <= 0.04 || d > 114) break
      const x = ex + dx * d,
        z = ez + dz * d
      d += (Math.max(water, terrainH(x, z, w)) - ey - d * dy) / rate
    }
    if (d <= 0.04 || d > 114) continue
    const x = ex + dx * d,
      z = ez + dz * d,
      local = x + w.pos
    const k = hash(Math.floor(local * 3), Math.floor(z * 3))
    const lateral = Math.abs(z - w.z(x))
    const cone = dark && x > 4 && lateral < (x - 3) * 0.28 ? clamp(1 - x / 34) : 0
    if (terrainH(x, z, w) < water) {
      const wave = Math.sin(4 * local + z * 8 + t * 2) + Math.cos(z * 15 - x - t)
      const glint = Math.abs(dx + 0.4 * dz + wave * 0.06) < 0.09
      const reflect = dark && x < 0 && x > -48 && Math.cos(x * 3.2 + wave) > 0.42
      g.write(
        i,
        d,
        glint ? '+' : reflect ? '=' : wave > 0.3 ? '~' : k > 0.5 ? '-' : '.',
        reflect ? 'warmWindow' : glint ? (light.night > 0.5 ? 'moon' : 'gold') : 'water',
        0.45 + k * 0.38,
      )
    } else {
      const mat =
        cone > 0.38
          ? 'warmWindow'
          : lateral < 2.2
            ? 'rock'
            : cold
              ? 'snow'
              : season === 2
                ? 'autumnGold'
                : ground[k < w.blend ? w.n : w.prev]
      const ch = k > 0.96 ? 'v' : k > 0.91 ? '"' : k > 0.78 ? ',' : k > 0.5 ? '.' : k > 0.36 ? '-' : ' '
      g.write(i, d, ch, mat, (0.29 + k * 0.38 + cone) * clamp(1 - d / 105, 0.25, 1))
    }
  }
  track(g, w, t, dark)
  props(g, w, t)
}

function track(g, w, t, dark) {
  const at = (x, y, z) => [x, w.y(x) + y, w.z(x) + z]
  const line = (a, b, m, l = 0.8, ch = '', id = 6) => g.seg3D(a, b, ch, m, l, id)
  for (let x = -84; x < 90; x += 3)
    for (const side of [-1, 1]) {
      const m = dark && x > 5 && x < 27 ? 'warmWindow' : 'railSteel'
      line(at(x, 0.06, side), at(x + 3, 0.06, side), m, 1)
      if (w.bridge) {
        line(at(x, -0.6, side * 1.4), at(x + 3, -0.6, side * 1.4), 'iron')
        const u = x - (w.pos % 3)
        line(at(u, 0, side * 1.4), at(u, -9, side * 1.4), 'wood', 0.9, '|', 5)
        line(at(u, -6, side * 1.4), at(u + 3, 0, side * 1.4), 'wood')
        line(at(u, 0, side * 1.4), at(u + 3, -6, side * 1.4), 'wood')
      }
    }
  for (let x = -60 - (w.pos % 0.89); x < 65; x += 0.89)
    line(at(x, -0.08, -1.55), at(x, -0.08, 1.55), dark && x > 5 && x < 23 ? 'brass' : 'wood', 0.65)
  if (w.tunnel) return
  for (let x = -80 - (w.pos % 20); x < 90; x += 20) {
    line(at(x, 0, -5), at(x, 6.2, -5), 'wood', 0.73, '|', 5)
    line(at(x, 5.6, -6), at(x, 5.6, -4), 'wood')
    for (let k = 0; k < 5; k++)
      line(
        at(x + k * 4, 5.8 - 0.49 * Math.sin(k * 0.628), -5),
        at(x + k * 4 + 4, 5.8 - 0.49 * Math.sin((k + 1) * 0.628), -5),
        'iron',
        0.4,
      )
  }
  const cross = (Math.round((w.mile - 6) / 15) * 15 + 6 - w.mile) * 160 * w.dir
  if (Math.abs(cross) < 55) {
    line(at(cross, 0, -2.4), at(cross, 4, -2.4), 'silver', 1, '|', 5)
    for (let n of [-1, 1]) {
      line(at(cross - n * 0.7, 3, -2.4), at(cross + n * 0.7, 4, -2.4), 'silver', 1, '', 5)
      g.point(...at(cross + 0.32 * n, 2.4, -2.4), '●', 'signalRed', Math.sin(7 * t) * n > 0 ? 1 : 0.22, 5)
    }
  }
  for (let x = -40 - (w.pos % 40); x < 55; x += 40) {
    line(at(x, 0, 2), at(x, 0.8, 2), 'wood')
    g.point(...at(x, 0.83, 2), '#', 'paper', 0.85, 5)
  }
}
const foliage = [
  lobe(0, 0, 0, 1, 1.35, 1),
  lobe(0.7, -0.3, 0, 0.8, 0.78, 0.7),
  lobe(-0.7, -0.22, 0, 0.75, 0.97, 0.75),
]
const pane = { mat: 'warmWindow', ch: '#', light: 1 },
  plank = { ch: '|' }
// A station sign is text in world space. Keep each letter depth-tested so
// passing cars and telegraph poles can obscure it, just like the depot itself.
function sign(g, at, label) {
  const point = new Float64Array(3)
  if (g.project(...at, point) < 0.1 || point[2] > 42) return
  const x = Math.round(point[0] - label.length / 2),
    y = Math.floor(point[1])
  if (x < 0 || x + label.length > g.cols) return
  for (let j = 0; j < label.length; j++) g.write(g.idx(x + j, y), point[2], label[j], 'ivory', 1, 5)
}
function props(g, w, t) {
  if (w.tunnel) return
  const { region: r, season } = w
  const wall = {
    id: 5,
    pattern: (f, u, v) => (f === 2 && Math.abs(v) < 0.7 && Math.cos(u * 2.4) > 0.12 ? pane : plank),
  }
  const at = (x, h, z) => [x, w.y(x) + h, w.z(x) + z]
  const line = (a, b, m = 'wood', id = 5) => g.seg3D(a, b, '', m, 0.91, id)
  if (Math.abs(w.depot) < 64) {
    const d = w.depot - 9,
      { at: p, axes: a, vertical } = pose(w, d)
    g.box(p(0, 0, -4), [12, 0.19, 2], a, 'wood', { id: 5 })
    g.box(p(0, 1.8, -5), [4.8, 1.7, 1.55], a, 'wood', wall)
    for (const k of [-1, 1])
      g.wedge(p(0, 4.04, -5 + k * 1.01), [5.6, 0.75, 1.04], a, 'crimson', 2 * k, { id: 5 })
    g.cylinder(p(-8, 4, -6), 1.5, 1.4, vertical, 'wood', wall)
    for (const k of [-1, 1]) line(p(-8 + k, 0, -5), p(-8 + k, 3, -5))
    g.box(p(2, 4.8, -5), [0.38, 1, 0.4], a, 'rock', { id: 5 })
    sign(g, p(1.45, 3.1, -3.32), names[w.station].toUpperCase())
    line(p(5, 0, -2.6), p(5, 3.6, -2.6))
    g.oval(p(5, 3.6, -2.6), [0.2, 0.28, 0.2], a, 'warmWindow', 0.4, 5)
  }

  if (Math.abs(w.overlook) < 45) {
    const { axes, at: p } = pose(w, w.overlook)
    g.box(p(0, 0.04, 5), [7, 0.16, 2.2], axes, 'wood', { id: 5 })
    for (let j = -6; j <= 6; j += 2) line(p(j, 0, 7), p(j, 1.4, 7))
    line(p(-6, 1.4, 7), p(6, 1.4, 7), 'brass')
    g.cylinder(p(2, 0.9, 6), 0.1, 0.84, UP, 'iron', { id: 5 })
    g.cylinder(p(2, 1.76, 6), 0.22, 0.48, [axes[2], axes[0], axes[1]], 'brass', { id: 5 })
  }
  if (w.bridge) return
  for (let j = -14; j <= 14; j++) {
    const i = Math.floor(w.pos / 5) + j,
      k = hash(i),
      x = i * 5 - w.pos,
      z = -(7 + hash(i, 18) * 31)
    const h = (2 + k * 6) * (r === 5 ? 2 : 1)
    if (Math.abs(x - w.depot + 9) < 10 || (r === 2 && k < 0.76)) continue
    if (r === 4) {
      g.oval(at(x, 0, z), [h * 0.55, h * 0.61, h * 0.5], AXES, 'terracotta', 0.03, 0, true)
      if (k > 0.61) line(at(x, 0, -5), at(x, 2, -5), 'pine', 0)
      continue
    }
    const m =
      season === 3
        ? 'snow'
        : season === 2 && r !== 5
          ? k > 0.5
            ? 'autumnRed'
            : 'autumnGold'
          : r === 2
            ? 'prairieGold'
            : 'pine'
    const p = at(x, 0, z)
    line(p, at(x, h, z), 'wood', 0)
    if ((r === 1 || r === 2) && k > 0.5)
      g.organic(at(x, h * 0.68, z), AXES, h * 0.28, [-1.6, -1.5, -1.4, 1.6, 1.5, 1.4], foliage, m, 0)
    else
      for (let u = 0; u < 12; u++) {
        const dy = h * (1 - u * 0.065),
          width = h * (u + 1) * 0.021
        g.seg3D(at(x - width, dy, z), at(x + width, dy, z), u % 2 ? '^' : 'A', m, 0.8 - u * 0.033, 0)
      }
  }
  const spacing = w.calm ? 1 : 2
  const x = (Math.round((w.mile - 0.06) / spacing) * spacing + 0.06 - w.mile) * 160 * w.dir
  if (Math.abs(x) > 56) return
  const p = (a, h, z = 0) => at(x + a, h, -9 + z)
  if (r === 0 || r === 6) {
    g.cylinder(p(0, 2.5), 0.93, 3.6, UP, 'paper', { id: 9 })
    g.cylinder(p(0, 4.1), 0.96, 0.41, UP, 'crimson', { id: 9 })
    g.cylinder(p(0, 6.45), 0.65, 0.42, UP, 'headlight', { id: 9, light: 0.75 + 0.25 * Math.sin(3 * t) })
    g.cylinder(p(0, 7), 1.08, 0.2, UP, 'crimson', { id: 9 })
    g.point(...p(2, Math.max(-1, Math.sin(t * 3) * 1.3 - 1)), '>', 'silver', 1, 9)
  } else if (r === 2) {
    g.box(p(4, 1.4), [2, 1.55, 1.5], AXES, 'crimson', { id: 9 })
    g.cylinder(p(7, 2), 0.95, 2.3, UP, 'silver', { id: 9 })
    line(p(0, 0), p(0, 5), 'wood', 9)
    for (let j = 0; j < 4; j++)
      line(p(0, 5), p(1.4 * Math.cos(t + j * 1.57), 5 + 1.4 * Math.sin(t + j * 1.57)), 'paper', 9)
  } else if (r === 4) {
    for (const k of [-1, 1]) g.oval(p(3 * k, 1), [1.6, 5, 2], AXES, 'terracotta', 0, 9, true)
    g.oval(p(0, 4.4), [4.5, 1.5, 1.8], AXES, 'terracotta', 0, 9, true)
  } else if (r === 5) {
    g.cylinder(p(0, 5), 1.4, 6, UP, 'wood', { id: 9 })
    g.organic(p(0, 11), AXES, 3, [-2, -2, -2, 2, 2, 2], foliage, 'pine', 9)
  } else if (r === 3) {
    for (let k of [-1, 1]) line(p(0, 6), p(2 * k, 6 + 0.6 * Math.sin(t * 3)), 'paper', 9)
  }
  if (r === 1 || r === 2)
    for (let n = -4; n < 0; n += 2) {
      const m = r === 1 ? 'wood' : 'coal'
      g.oval(p(n, 1, 4), [0.77, r === 1 ? 0.36 : 0.62, 0.43], AXES, m, 0.1, 9)
      g.oval(p(n + 0.69, 1.36, 4), [0.27, 0.38, 0.24], AXES, m, 0.1, 9)
      for (const k of [-1, 1]) line(p(n + 0.47 * k, 1, 4), p(n + 0.51 * k, 0, 4), m, 9)
    }
}
