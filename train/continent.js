import { AXES, UP, clamp, mix } from './renderer.js'
import { daylight } from './sky.js'
import { landscape } from './wild.js'
import { depot } from './depot.js'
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
const overlooks = [
  'Alder Lighthouse Bluff',
  'Granite Inlet',
  'Blue Ridge Gap',
  'Laurel Hollow',
  'Dogwood Creek',
  'Wheatgrass Run',
  'Prairie Windmill Rest',
  'Bison Grassland',
  'Cottonwood Creek',
  'Snowcap Pass',
  'Eagle Gorge Trestle',
  'High Divide',
  'Alpine Lake',
  'Sagebrush Bend',
  'Painted Canyon Rim',
  'Sandstone Steps',
  'Redwood Cathedral',
  'Fern Falls',
  'Pacific Sunset Cliffs',
  'Beacon Cove',
]
export const places = Array.from({ length: 41 }, (_, id) => ({
  mile: id * 75,
  scenic: !!(id % 2),
  name: id % 2 ? overlooks[id >> 1] : names[id / 2],
}))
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
  const stopX = Math.abs(depot) < Math.abs(overlook) ? depot : overlook
  let span = spanAt(mile, dir, 12, 5, 60)
  // The named trestle sits just past the platform, outside the fenced apron.
  const eagle = dir * (1575 * 160 + 91)
  if (Math.abs(eagle - pos) < Math.abs(span.center - pos))
    span = { start: eagle - 60, center: eagle, end: eagle + 60 }
  // Every fifth mile of a twelve-mile section has a crossing; the
  // mountain bore is offset three miles so it never intersects a bridge.
  const bore = [1, 3, 5].includes(region) ? spanAt(mile, dir, 12, 8, 54) : null
  const onDeck = Math.abs(pos - span.center) <= 60
  const inside = !!bore && Math.abs(pos - bore.center) <= 54
  const coast = mix(+(prev === 0 || prev === 6), +(n === 0 || n === 6), blend)
  const arid = mix(+(prev === 4), +(n === 4), blend)
  const amplitude = mix(relief[prev], relief[n], blend)
  const cut = 6 + 0.43 * amplitude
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
  if (bore) light.night = Math.max(light.night, smooth((59 - Math.abs(pos - bore.center)) / 11))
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
    span,
    bore,
    inside,
    onDeck,
    stopX,
    arid,
    amplitude,
    coast,
    cut,
    water: mix(
      -cut + 1.8,
      -1.32 + 0.15 * (season === 0),
      coast * smooth((Math.abs(pos - span.center) - 90) / 155),
    ),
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
const relief = [2.8, 6.5, 1.85, 11, 9, 9, 5]
const smooth = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
export const shoreZ = (X) =>
  -17 + 5 * Math.sin(0.066 * X) + 2.4 * Math.sin(0.18 * X) + 0.9 * Math.cos(0.38 * X)
function spanAt(mile, dir, period, phase, half) {
  const mid = (Math.round((mile - phase) / period) * period + phase) * 160
  const center = dir * mid
  return { start: center - half, end: center + half, center }
}
// The train is the origin for rendering only. Features repeat in track metres.
// Keep a one-metre strip of longitudinal samples, shared by all ground rays.
const lanes = Array.from({ length: 6 }, () => new Float64Array(401))
let current
function sample(w) {
  current = w
  const [track, grade, shore, rolling, rock, river] = lanes
  for (let i = 0; i <= 400; i++) {
    const x = i - 200,
      X = x + w.pos
    track[i] = w.z(x)
    grade[i] = w.y(x)
    shore[i] = shoreZ(X)
    rolling[i] = Math.sin(0.062 * X) * 0.34 + 0.19 * Math.cos(0.194 * X)
    rock[i] = smooth(0.5 + Math.sin(0.083 * X))
    river[i] = Math.max(w.span.start - X, X - w.span.end)
  }
}
function lerp(lane, j, f) {
  return lane[j] + f * (lane[j + 1] - lane[j])
}
export function terrainH(X, z, w) {
  if (current !== w) sample(w)
  const x = X - w.pos,
    p = clamp(x + 200, 0, 399.999),
    j = p | 0,
    f = p - j
  const track = lerp(lanes[0], j, f),
    base = lerp(lanes[1], j, f),
    lat = z - track,
    d = Math.abs(lat)
  const ramp = lerp(lanes[5], j, f)
  const gorge = smooth((-ramp + Math.sin(z * 0.26) * 5 * smooth((d - 2) / 9)) / 18)
  const shoulder = smooth((d - 1.55) / 1.75)
  const ballast = base - 0.15 - 0.36 * shoulder
  if (d < 2.3) return ballast - w.cut * gorge
  const hills =
    lerp(lanes[3], j, f) +
    0.35 * Math.cos(0.11 * z + 0.035 * X) +
    0.11 * Math.cos(0.36 * z - 0.2 * X) +
    0.05 * Math.sin(0.85 * z + 0.53 * X)
  const rise = smooth((d - 6) / 31)
  const crest = w.amplitude * (0.66 + hills) * rise
  const step = crest * 0.51,
    k = Math.floor(step)
  let h =
    ballast +
    smooth((d - 2.3) / 1.5) * (hills * 0.9 + mix(crest, 1.96 * (k + smooth((step - k - 0.36) * 4)), w.arid))
  if (w.coast > 0) {
    const beach = lat - lerp(lanes[2], j, f),
      rock = lerp(lanes[4], j, f)
    const cliff = mix(smooth((beach + 3) / 10), smooth((beach + 1.2) / 3), rock)
    h = mix(h, mix(w.water - 0.8, h + rock * 0.66, cliff), w.coast * smooth((d - 2.3) / 4))
  }
  const apron = smooth((24 - Math.abs(x - w.stopX)) / 6) * smooth((16 - d) / 3)
  h = mix(h, ballast, apron)
  return mix(h, mix(ballast, base + 0.26 * hills, smooth((d - 2.3) / 3)) - w.cut, gorge)
}
function panorama(g, w) {
  const cold = w.season === 3,
    fall = w.season === 2,
    dry = w.region === 4
  const fog = w.weather === 'Mist',
    dark = w.light.night
  const previous = [0, 0, 0, 0]
  for (let c = 0; c < g.cols; c++) {
    const a = Math.atan2(g.rx[c], -g.rz[c])
    let bottom = g.rows - 1
    // Each layer paints just its exposed strip, from the valley up.
    for (let l = 3; l >= 0; l--) {
      const u = a + w.pos * (0.00015 + 0.00014 * l)
      const ridge =
        Math.sin(5 * u + l * 3) +
        0.44 * Math.sin(11 * u - l) +
        0.18 * Math.cos(27 * u + l) +
        0.065 * Math.sin(79 * u)
      const rough = hash(Math.round(u * 160), l)
      let h = (0.78 + 0.24 * ridge) * w.ridge * (1 - 0.32 * l)
      if (w.region === 1) h *= 0.88
      if (w.arid > 0) h = mix(h, 0.038 * Math.floor(h * 26) + 0.004 * rough, w.arid)
      if (w.coast > 0) h *= 1 - w.coast * smooth((Math.cos(4 * u) + 0.2) * 1.4) * 0.98
      if (l === 2) h += 0.022 * rough
      if (l === 3) h = 0.012 + 0.005 * ridge + (fog ? 0.022 : 0)
      const slope = h - previous[l]
      previous[l] = h
      const mat =
        l === 3
          ? w.light.dusk > 0.4
            ? 'haze'
            : 'mist'
          : dry
            ? l
              ? 'terracotta'
              : 'autumnRed'
            : l === 0
              ? 'mist'
              : l === 1
                ? 'slate'
                : cold
                  ? 'snow'
                  : fall
                    ? rough < 0.5
                      ? 'autumnRed'
                      : 'autumnGold'
                    : w.region === 2
                      ? 'prairieGold'
                      : 'pine'
      while (bottom >= 0 && g.ry[bottom * g.cols + c] < -0.021) bottom--
      while (bottom >= 0) {
        const i = bottom * g.cols + c,
          y = g.ry[i]
        if (y > h) break
        const k = hash(c, bottom >> 1),
          peak = h - y < 1.04 / g.f
        const snow =
          !l && (cold || w.region === 3 || w.region === 5) && y > 0.14 && y > h * (0.69 + 0.2 * rough)
        const ch =
          l === 3
            ? k > 0.63
              ? '-'
              : '.'
            : l === 2 && !dry
              ? 'mn^A:.'[Math.floor(k * 6)]
              : peak
                ? dry
                  ? '_'
                  : slope > 0.005
                    ? '/'
                    : slope < -0.005
                      ? '\\'
                      : '^'
                : dry
                  ? '=:-.'[bottom % 4]
                  : k > 0.67
                    ? slope > 0
                      ? '/'
                      : '\\'
                    : k > 0.34
                      ? ':'
                      : '.'
        g.write(
          i,
          285 - l * 9,
          ch,
          snow ? 'snow' : mat,
          (snow ? 0.88 : l === 3 ? 0.49 : 0.32 + 0.14 * l + 0.18 * k + (slope > 0 ? 0.14 : 0)) *
            (1 - 0.48 * dark),
        )
        bottom--
      }
    }
  }
}

export function scenery(g, w, t, sim) {
  const [ex, ey, ez] = g.eye
  const cold = w.season === 3,
    dark = w.light.night > 0.4 || w.inside || w.weather === 'Mist'
  sample(w)
  panorama(g, w)
  const level = w.grade * ex - 0.2 - ey
  const ocean = w.coast > 0.5
  for (let i = 0; i < g.rx.length; i++) {
    const dy = g.ry[i],
      dx = g.rx[i],
      dz = g.rz[i]
    if (dy >= 0) continue
    const rate = dy - w.grade * dx
    let d = rate < -0.00001 ? level / rate : 420
    if (d > 0.04 && d <= 125) {
      for (let pass = 0; pass < 3; pass++) {
        const h = Math.max(w.water, terrainH(w.pos + ex + dx * d, ez + dz * d, w))
        // Damping keeps a ray grazing a steep hill from bouncing across the valley.
        d += clamp((h - ey - d * dy) / rate, -0.48 * d, 0.65 * d) * 0.8
        if (d > 125) break
      }
    }
    if (d <= 0.04 || d > 125) {
      const far = clamp(d <= 0.04 ? 420 : d, 125, 420),
        fade = smooth((420 - far) / 295),
        k = hash(i)
      const sea = ocean && dz < 0
      g.write(
        i,
        far,
        sea ? '~' : k > 0.8 ? '-' : k > 0.57 ? ':' : '.',
        k > fade ? 'mist' : sea ? 'water' : ground[w.region],
        0.36 + 0.22 * fade,
      )
      continue
    }
    const x = ex + dx * d,
      X = x + w.pos,
      z = ez + dz * d
    const k = hash(Math.floor(X * 3), Math.floor(z * 3)),
      lat = z - w.z(x),
      dist = Math.abs(lat)
    const h = terrainH(X, z, w),
      bank = h - w.water
    const glow = dark && x > 4 && dist < (x - 3) * 0.28 ? clamp(1 - x / 34) : 0
    if ((bank < 0.28 && dist > 2.3) || bank < 0) {
      const wave = Math.sin(2.8 * X + z * 6 + t * 2) + Math.cos(z * 12 - X - t)
      const foam = bank > -0.23 + wave * 0.085
      const glint = Math.abs(dx + 0.4 * dz + wave * 0.06) < 0.09
      const reflect = dark && x < 0 && x > -48 && Math.cos(x * 3.2 + wave) > 0.42
      const ice = cold && !ocean
      g.write(
        i,
        d,
        foam
          ? wave > 0
            ? '≈'
            : '~'
          : glint
            ? '+'
            : reflect
              ? '='
              : ice
                ? '-'
                : wave > 0.3
                  ? '~'
                  : k > 0.5
                    ? '-'
                    : '.',
        foam ? 'steam' : reflect ? 'warmWindow' : glint ? (dark ? 'moon' : 'gold') : ice ? 'glass' : 'water',
        0.48 + k * 0.48,
      )
    } else {
      const beach = (ocean && lat < 0 && lat - shoreZ(X) < 4.5) || bank < 1.2
      const wheat = w.region === 2 && dist > 3
      let mat =
        glow > 0.35
          ? 'warmWindow'
          : dist < 2.3
            ? 'rock'
            : cold
              ? 'snow'
              : beach
                ? Math.sin(0.083 * X) > 0
                  ? 'slate'
                  : 'sand'
                : w.season === 2
                  ? 'autumnGold'
                  : ground[k < w.blend ? w.n : w.prev]
      let ch = beach
        ? k > 0.75
          ? ','
          : k > 0.5
            ? ':'
            : '.'
        : wheat
          ? Math.sin(t * 1.8 + X * 0.41 + z * 0.8) > 0.3
            ? '/'
            : 'i'
          : k > 0.94
            ? 'v'
            : k > 0.83
              ? '"'
              : k > 0.67
                ? ','
                : k > 0.42
                  ? '.'
                  : k > 0.23
                    ? '-'
                    : ':'
      if (!w.season && !beach && dist > 2.8 && k > 0.953) {
        ch = k > 0.98 ? '*' : 'o'
        mat = k > 0.98 ? 'plum' : 'gold'
      }
      g.write(i, d, ch, mat, (0.32 + k * 0.46 + glow) * clamp(1 - d / 165, 0.4, 1))
    }
  }
  track(g, w, t, dark)
  landscape(g, w, t, sim)
  depot(g, w, t, sim)
}

function track(g, w, t, dark) {
  const at = (x, y, z) => [x, w.y(x) + y, w.z(x) + z]
  const line = (a, b, m, l = 0.8, ch = '', id = 6) => g.seg3D(a, b, ch, m, l, id)
  for (let x = -150; x < 170; ) {
    const end = Math.min(170, x + (Math.abs(x) > 60 ? 10 : 3))
    for (const side of [-1, 1])
      line(
        at(x, 0.06, side),
        at(end, 0.06, side),
        dark && x > 5 && x < 27 ? 'warmWindow' : 'railSteel',
        1 - 0.69 * smooth((Math.abs(x) - 60) / 110),
      )
    x = end
  }
  const start = w.span.start - w.pos,
    end = w.span.end - w.pos
  if (start < 170 && end > -150) {
    const steel = w.region !== 3 && w.region !== 5
    for (const edge of [start, end]) {
      const { at: p, axes } = pose(w, edge)
      const sign = edge === start ? 1 : -1
      g.box(p(0, -2.7, 0), [1.4, 2.56, 2.3], axes, 'rock', {
        id: 5,
        pattern: (_, u, v) => (Math.abs(v % 0.6) < 0.09 ? mortar : null),
      })
      for (const side of [-1, 1])
        g.wedge(p(sign * 3, -2.7, side * 2), [3, 2.6, 0.31], axes, 'slate', sign, { id: 5 })
    }
    for (let x = start; x < end; x += 6) {
      const b = Math.min(x + 6, end)
      for (const side of [-1, 1]) {
        const z = side * 1.52,
          m = steel ? 'iron' : 'wood'
        line(at(x, -0.54, z), at(b, -0.54, z), 'iron', 1)
        line(at(x, 0.16, z), at(b, 0.16, z), 'wood')
        line(at(x, -0.4, z), at(x, -w.cut, z), m, 1)
        line(at(x, -0.4, z), at(b, -w.cut + 0.4, z), m)
        line(at(b, -0.4, z), at(x, -w.cut + 0.4, z), m)
        if (steel) {
          line(at(x, 2.7, z), at(b, 2.7, z), 'iron')
          line(at(x, 0.1, z), at(b, 2.7, z), 'railSteel')
          line(at(b, 0.1, z), at(x, 2.7, z), 'iron')
        }
      }
    }
  }
  if (w.bore) {
    const a = w.bore.start - w.pos,
      b = w.bore.end - w.pos
    if (a < 160 && b > -160) {
      for (const edge of [a, b]) {
        const { at: p, axes } = pose(w, edge)
        for (const side of [-1, 1]) g.box(p(0, 2.2, side * 4.5), [1, 2.56, 1.3], axes, 'rock', { id: 5 })
        for (let j = 0; j <= 14; j++) {
          const theta = (j * Math.PI) / 14
          g.box(
            p(0, 4 + 3.98 * Math.sin(theta), 3.98 * Math.cos(theta)),
            [1, 0.71, 0.78],
            axes,
            j % 2 ? 'rock' : 'slate',
            { id: 5 },
          )
        }
      }
      for (let x = a; x < b; x += 6) {
        const { at: p, axes } = pose(w, x + 3)
        for (const k of [-1, 1])
          if (g.eye[2] * k < 3 || Math.abs(w.pos + g.eye[0] - w.bore.center) > 54)
            g.box(p(0, 3.4, 4.1 * k), [3.1, 3.8, 0.85], axes, 'coal', { id: 5, pattern: ribs })
        g.box(p(0, 8, 0), [3.12, 1.25, 4.8], axes, 'slate', { id: 5, pattern: ribs })
        g.point(...p(0, 4, -3.2), '*', 'warmWindow', 0.91, 5)
      }
    }
  }
  for (let x = -60 - (w.pos % 0.89); x < 65; x += 0.89)
    line(at(x, -0.08, -1.55), at(x, -0.08, 1.55), dark && x > 5 && x < 23 ? 'brass' : 'wood', 0.65)

  for (let x = -80 - (w.pos % 20); x < 90; x += 20) {
    if (Math.abs(x - w.stopX) < 23 || inBore(w, x)) continue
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
    if (Math.abs(x - w.stopX) < 20) continue
    line(at(x, 0, 2), at(x, 0.8, 2), 'wood')
    g.point(...at(x, 0.83, 2), '#', 'paper', 0.85, 5)
  }
}

const mortar = { ch: '─', mat: 'coal' },
  rib = { ch: '|', mat: 'wood' }
function ribs(_, u) {
  return Math.abs(u) > 2.75 ? rib : null
}
export function inBore(w, x) {
  return w.bore && x + w.pos > w.bore.start && x + w.pos < w.bore.end
}
