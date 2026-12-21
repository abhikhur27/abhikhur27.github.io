import { clamp, TAU } from './renderer.js'
let seed = 37591
function rand() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}
const stars = Array.from({ length: 3600 }, (_, j) => {
  const a = rand() * TAU,
    u = j < 1800 ? rand() : Math.sin(a * 2) * 0.37 + 0.27 + (rand() + rand() - 1) * 0.21
  const r = Math.sqrt(1 - u * u)
  return [Math.sin(a) * r, u, Math.cos(a) * r, rand(), rand() * TAU]
})
export function daylight(hour, day) {
  const angle = ((hour - 6) * TAU) / 24,
    alt = Math.sin(angle)
  const night = clamp((0.04 - alt) * 4),
    dusk = clamp(1 - Math.abs(alt) * 2.8)
  const az = Math.cos(angle) * 1.03
  return {
    night,
    dusk,
    noon: clamp(alt),
    phase: ((day + 8) % 29) / 29,
    dir: [-Math.sin(az) * Math.cos(angle), Math.abs(alt), Math.cos(az) * Math.cos(angle)],
    az,
    alt,
  }
}

export function sky(g, w, t, reduced) {
  const { night, dusk, phase, alt } = w.light
  const [ex, ey, ez] = g.eye
  const storm = w.weather === 'Thunder' && !reduced && t % 17 < 0.13
  if (night > 0)
    for (let j = 0; j < stars.length; j++) {
      const p = stars[j]
      if (p[1] < 0) continue
      const l = night * (0.42 + 0.42 * p[3] + 0.14 * Math.sin(t * 2 + p[4]))
      g.point(
        ex + p[0] * 600,
        ey + p[1] * 600,
        ez + p[2] * 600,
        p[3] > 0.974 ? '+' : j > 1800 ? '.' : '*',
        j % 7 ? 'moon' : 'starGold',
        l,
      )
    }
  const az = w.sunset != null ? -0.31 : -0.55 * Math.cos(((w.hour - 6) * TAU) / 24)
  const sx = Math.sin(az),
    sz = -Math.cos(az)
  const sunY =
    w.sunset != null ? (night > 0.48 ? 0.39 : 0.49 - 1.09 * w.sunset) : Math.abs(alt) * 0.66 + 0.045
  const disc = night > 0.48 ? 'moon' : dusk > 0.63 ? 'haze' : 'starGold'
  const wind = t * 0.025 + (w.sunset || 0) * (reduced ? 0.33 : 2.9)
  for (let c = 0; c < g.cols; c++) {
    const scan = Math.atan2(g.rx[c], -g.rz[c]),
      a = scan * 9 + wind
    const cloud = Math.sin(a) + 0.48 * Math.sin(3 * a) + 0.23 * Math.cos(7 * a)
    const band = 0.33 + 0.057 * Math.sin(a * 0.5) + 0.04 * Math.cos(2 * a)
    const aurora = 0.41 + 0.1 * Math.sin(a + wind) + 0.14 * Math.cos(a * 0.27)
    for (let i = c; i < g.rx.length; i += g.cols) {
      const y = g.ry[i]
      if (y < -0.05) break
      const d = Math.sqrt(g.rx[i] ** 2 + g.rz[i] ** 2),
        h = y / d
      const x = (g.rx[i] * sz - g.rz[i] * sx) / d
      const rad = g.rx[i] * sx + g.rz[i] * sz > 0 ? Math.sqrt(x * x + (h - sunY) ** 2) : 3
      const grain = ((i * 137 + c * 43) % 211) / 211
      if (rad < 0.068) {
        const shadow =
          night > 0.48 && Math.hypot(x + (phase - 0.5) * 0.2, h - sunY) < 0.06 && Math.abs(phase - 0.5) > 0.22
        g.write(i, 320, shadow ? ' ' : rad < 0.052 ? '@' : '#', disc, 1)
      } else if (Math.abs(h - band) < cloud * 0.042 && grain > 0.19) {
        g.write(
          i,
          310,
          grain > 0.8 ? '~' : grain > 0.6 ? '=' : '-',
          storm ? 'ivory' : dusk > 0.48 ? 'plum' : 'mist',
          0.32 + grain * 0.47,
        )
      } else if (
        w.season === 3 &&
        w.region !== 4 &&
        night > 0.55 &&
        h > aurora &&
        h < aurora + 0.18 &&
        grain > 0.4
      ) {
        g.write(i, 390, grain > 0.75 ? '|' : ':', grain > 0.6 ? 'aurora' : 'cyan', 0.84 - (h - aurora) * 4)
      } else if (dusk > 0.18 && h < 0.45 && grain > 0.05 + h * 1.69 && w.sunset != null)
        g.write(
          i,
          395,
          grain > 0.89 ? '=' : grain > 0.59 ? '-' : '.',
          h < 0.1 ? 'ember' : h < 0.25 ? 'haze' : 'plum',
          dusk * (1 - h),
        )
      else if (rad < 0.22 && grain > rad * 4.6)
        g.write(i, 413, grain > 0.69 ? ':' : '.', disc, 0.78 - rad * 2)
      else if (h < 0.23 && grain > 0.17 + h * 2.6)
        g.write(i, 430, grain > 0.83 ? '-' : '.', dusk > 0.45 ? 'haze' : 'mist', 0.25 + 0.59 * grain - h)
    }
  }
  const star = t % (w.calm ? 8 : 26)
  if (night > 0.6 && star < 1.7 && !reduced)
    for (let i = 0; i < 10; i++) {
      const c = Math.floor(g.cols * (0.27 + star * 0.33)) - i,
        r = Math.floor(g.rows * (0.1 + star * 0.11) - i * 0.29)
      g.write(g.idx(c, r), 260, i ? '-' : '*', 'starGold', 1 - i * 0.09, 10)
    }
  if (w.inside) return
  if (w.weather === 'Snow' || w.weather === 'Rain' || w.weather === 'Thunder' || w.weather === 'Leaves') {
    const fast = w.weather === 'Rain' || w.weather === 'Thunder'
    for (let j = 0; j < (reduced ? 22 : 90); j++) {
      const x = (j * 17 + Math.sin(t + j) * 2 + g.cols + t * (fast ? 5 : 1)) % g.cols,
        y = (j * 43 + t * (fast ? 34 : 6) * (1 + (j % 3) * 0.17)) % g.rows
      g.write(
        g.idx(x, y),
        0.8 + (j % 15),
        fast ? '/' : w.weather === 'Snow' ? '*' : "'",
        fast ? 'mist' : w.weather === 'Snow' ? 'snow' : 'autumnRed',
        0.55 + (j % 4) * 0.1,
        8,
      )
    }
  }
}
