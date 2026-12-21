import { AXES, UP, clamp, mix } from './renderer.js'
import { hash, terrainH, inBore, shoreZ } from './continent.js'
import { lobe } from './field.js'
const crown = [
  lobe(0, 0.16, 0, 0.86, 1.1, 1),
  lobe(0.71, -0.27, 0, 0.68, 0.83, 0.68),
  lobe(-0.67, -0.14, 0.07, 0.75, 0.84, 0.8),
]
const bounds = [-1.5, -1.2, -1, 1.5, 1.4, 1]
const screen = new Float64Array(3)
const bark = { ch: '|' },
  groove = { ch: ':' }
function trunk(_, u, v) {
  return Math.sin(18 * v) > 0 ? bark : groove
}
function tree(g, w, x, y, z, h, k, kind) {
  const winter = w.season === 3
  const line = (a, b, m = 'wood', ch = '') => g.seg3D(a, b, ch, m, 0.85, 0)
  const p = (dx, v, dz = 0) => [x + dx * h, y + v * h, z + dz * h]
  const color =
    w.season === 2
      ? k > 0.66
        ? 'autumnRed'
        : k > 0.33
          ? 'autumnGold'
          : 'prairieGold'
      : w.season === 0
        ? k < 0.2
          ? 'paper'
          : 'grass'
        : 'pullmanGreen'
  if (kind === 'pine' || kind === 'giant') {
    const big = kind === 'giant'
    g.cylinder(p(0, 0.29), h * (big ? 0.048 : 0.029), 0.34 * h, UP, big ? 'terracotta' : 'wood', {
      pattern: trunk,
    })
    for (let j = 0; j < 4; j++) {
      const r = (big ? 0.18 : 0.26) * h * (1 - 0.155 * j)
      const level = big ? 0.585 + 0.098 * j : 0.395 + 0.157 * j
      g.shape(5, p(0, level), [r, h * (big ? 0.155 : 0.21), r], AXES, k < 0.4 ? 'pullmanGreen' : 'pine', {
        frost: winter,
      })
    }
  } else if (kind === 'cactus') {
    g.cylinder(p(0, 0.46), 0.084 * h, 0.51 * h, UP, 'pine', { pattern: trunk })
    for (const side of [-1, 1]) {
      const v = side < 0 ? 0.36 : 0.51
      line(p(0, v), p(0.22 * side, v + 0.07), 'grass')
      g.cylinder(p(0.216 * side, v + 0.2), 0.054 * h, 0.16 * h, UP, 'grass', { ch: '|' })
    }
    g.oval(p(0.35, 0), [0.24 * h, 0.14 * h, 0.17 * h], AXES, k < 0.5 ? 'grass' : 'terracotta', 0, 0, true)
  } else {
    const bent = kind === 'coast',
      willow = kind === 'willow',
      lean = bent ? 0.27 : willow ? 0.13 : 0
    const angle = Math.atan(lean * 1.6),
      a = Math.sin(angle),
      b = Math.cos(angle)
    g.cylinder(
      p(lean * 0.5, 0.31),
      h * 0.038,
      0.36 * h,
      [
        [a, b, 0],
        [b, -a, 0],
        [0, 0, 1],
      ],
      'wood',
    )
    for (let j = -2; j <= 2; j++) {
      const v = 0.72 + 0.16 * Math.cos(j),
        u = lean + j * 0.114
      line(p(lean * 0.66, 0.44), p(u, v))
      if (winter && !bent)
        for (const d of [-1, 1]) line(p(u, v), p(u + d * 0.085, v + 0.13), 'wood', d > 0 ? '/' : '\\')
    }
    if (winter && !bent) return
    if (bent) {
      for (let j = 0; j < 3; j++)
        g.oval(
          p(0.24 + j * 0.15, 0.78 + 0.05 * Math.sin(j * 3.8)),
          [0.25 * h, 0.13 * h, 0.21 * h],
          AXES,
          winter ? 'snow' : 'pine',
        )
    } else {
      if (g.project(x, y, z, screen) > 28) {
        g.oval(p(lean, 0.74), [0.29 * h, 0.31 * h, 0.23 * h], AXES, color)
        g.oval(p(lean - 0.15, 0.65), [0.18 * h, 0.23 * h, 0.16 * h], AXES, color)
      } else g.organic(p(lean, 0.76), AXES, 0.236 * h, bounds, crown, color, 0)
      if (willow)
        for (let n = 0; n < 15; n++) {
          const u = 0.29 * Math.cos(n * 1.73),
            v = 0.21 * Math.sin(n * 1.73)
          line(p(lean + u, 0.72, v), p(lean + u + 0.034, 0.12 + 0.28 * hash(n), v), color, '|:;'[n % 3])
        }
    }
  }
}
function thicket(g, w, x, y, z, h, k) {
  const d = g.project(x, y, z, screen)
  if (d < 5) return
  const c = Math.floor(screen[0]),
    row = Math.floor(screen[1]),
    rows = Math.min(26, Math.ceil((h * g.f) / d))
  const mat =
    w.season === 3 ? 'snow' : w.season === 2 && k < 0.7 ? (k < 0.31 ? 'autumnRed' : 'autumnGold') : 'pine'
  for (let j = 0; j < rows; j++) {
    const width = Math.round((j / rows) * rows * 0.27)
    for (let i = -width; i <= width; i++)
      g.write(
        g.idx(c + i, row - rows + j),
        d,
        j === 0 ? '^' : i < 0 ? '/' : i === 0 ? 'A' : '\\',
        mat,
        0.26 + 0.29 * k - (0.14 * i) / (width + 1),
      )
  }
}
function grove(g, w, t) {
  for (let band = 0; band < 6; band++) {
    const near = band < 2 || band === 5
    const step = band === 5 ? 15 : near ? 5 : 3.7
    for (let i = Math.floor((w.pos - 69) / step); i * step < w.pos + 70; i++) {
      const k = hash(i, band + 8),
        X = step * (i + k * 0.8),
        x = X - w.pos
      const z = w.z(x) + (band === 5 ? 11 + k * 13 : -(6.7 + band * 10 + hash(i, band + 17) * 10))
      if (inBore(w, x) || (Math.abs(w.stopX - x) < (band === 5 ? 26 : 19) && Math.abs(z) < 18)) continue
      const density = 0.56 + 0.24 * Math.sin(0.071 * X + 0.088 * z) + 0.21 * Math.cos(0.143 * X - 0.136 * z)
      const r = hash(i, band + 4) < w.blend ? w.n : w.prev
      if (Math.abs(w.stopX - x) < 17 && band > 0 && band < 5 && k > 0.29) continue
      if (k > density * (band === 5 ? 0.35 : r === 2 ? 0.23 : r === 4 ? 0.44 : 1.13)) continue
      const y = terrainH(X, z, w)
      if (y < w.water + 0.15) continue
      const h = (4.1 + 6.7 * hash(i, band + 224)) * (r === 5 ? 2.21 : r === 4 ? 0.48 : 1)
      const d = g.project(x, y + h * 0.45, z, screen)
      if (d < 2 || Math.abs(screen[0] - g.cols * 0.5) > g.cols * 0.5 + (g.fx * h * 0.5) / d) continue
      if (band === 5 && (d < 6 || Math.abs(screen[0] - g.cols * 0.5) < g.cols * 0.39 + (g.fx * h * 0.3) / d))
        continue
      if (!near || d > 45) {
        if (r !== 4) thicket(g, w, x, y * 0.48, z, h * 0.76, k)
        else g.oval([x, y, z], [2, h * 0.41, 2], AXES, 'terracotta', 0, 0, true)
        continue
      }
      const type =
        r === 5
          ? 'giant'
          : r === 4
            ? 'cactus'
            : r === 0 || r === 6
              ? 'coast'
              : y < w.water + 1.9 || r === 2
                ? 'willow'
                : r === 3 || hash(i, band) < 0.28
                  ? 'pine'
                  : 'oak'
      tree(g, w, x, y, z, h, hash(i, band + 38), type)
    }
  }
}

function shore(g, w, t) {
  for (let i = Math.floor(w.pos / 8) - 8; i <= w.pos / 8 + 8; i++) {
    const X = i * 8,
      x = X - w.pos,
      z = w.z(x),
      k = hash(i, 13)
    if (w.coast > 0.5) {
      const sea = shoreZ(X) + z
      if (k > 0.41)
        g.oval([x, w.water - 0.39, sea - k * 7], [k * 1.8, k * 1.43, k * 1.4], AXES, 'rock', 0.06, 0, true)
      if (k > 0.83) g.oval([x, w.water - 1, sea - k * 26], [2, 3 + k * 4, 2.6], AXES, 'slate', 0.06, 0, true)
      if (k < 0.16) {
        const p = [x, w.water + 0.13 * Math.sin(t), sea - 19]
        g.oval(p, [1.9, 0.38, 0.64], AXES, 'crimson')
        g.wedge([x + 0.86, p[1] + 1.88, p[2]], [0.88, 1.9, 0.1], AXES, 'paper', 1)
        g.seg3D(p, [x, p[1] + 4.2, p[2]], '|', 'wood', 1)
      }
    }
    if (Math.abs(x - w.stopX) < 20 || inBore(w, x)) continue
    const d = z - 3 - k * 2,
      h = terrainH(X, d, w)
    if (h < w.water) continue
    if (w.region === 2) {
      g.seg3D([x, h, d], [x, h + 1.2, d], '|', 'wood', 0.87)
      g.seg3D([x, h + 0.8, d], [x + 8, w.y(x + 8) + 0.54, w.z(x + 8) - 4], '', 'wood', 0.83)
    } else if (k > 0.7)
      g.oval([x, h, d], [0.68, 0.48, 0.51], AXES, w.region === 4 ? 'terracotta' : 'rock', 0.05, 0, true)
    else if (k < 0.26) g.cylinder([x, h + 0.16, d], 0.18, 1.48, AXES, 'wood')
    else
      for (let j = 0; j < 8; j++)
        g.point(x + j * 0.17, h + 0.12 + 0.3 * hash(j), d, 'vif'[j % 3], 'grass', 0.81)
  }
}
function fauna(g, w, t, age) {
  const r = w.region,
    autumn = w.season === 2,
    coast = w.coast > 0.5
  const migrated = !w.season || autumn
  const clock = w.reduced ? t * 0.28 : t
  const wing = Math.sin(clock * (coast ? 3 : 1.3))
  for (let j = 0; j < (migrated ? 9 : coast ? 4 : 2); j++) {
    const index = j % 2 ? -(j + 1) / 2 : j / 2
    const x = 15 * Math.sin(clock * 0.14) - Math.abs(index) * 2.5
    const z = -33 + index * 2.9 + 6 * Math.cos(clock * 0.14)
    const y = 13 + 0.8 * Math.sin(clock * 0.3 + j * 0.3)
    const flap = Math.sin(clock * 3 + j * 0.43)
    const ch = (migrated ? flap : wing) > 0.3 ? '\\v/' : (migrated ? flap : wing) < -0.55 ? '/^\\' : '---'
    for (let k = 0; k < 3; k++)
      g.point(x + (k - 1) * 0.64, y, z, ch[k], coast || k === 1 ? 'ivory' : 'brass', 0.95, r === 3 ? 9 : 0)
  }
  if (age > 5 && Math.abs(w.stopX) > 23) {
    const x = Math.round(w.pos / 20) * 20 - w.pos
    for (let j = 0; j < 4; j++) g.point(x + j * 0.41, 6.03 + w.y(x), w.z(x) - 5, 'v', 'ivory', 0.91)
  }
  const step = w.calm ? 44 : 78
  const origin = Math.round((w.pos - 13) / step) * step + 13 - w.pos
  if (coast || w.onDeck) {
    const u = (clock % 6) / 6
    const x = origin + u * 6,
      z = coast ? w.z(x) + shoreZ(x + w.pos) - 6 : -6
    if (u < 0.48 && terrainH(x + w.pos, z, w) < w.water) {
      const y = w.water + Math.sin(u * 6.54) * 1.9
      g.oval([x, y, z], coast ? [0.83, 0.29, 0.34] : [0.36, 0.12, 0.14], AXES, 'silver', 0.32, 8)
      g.point(x - 0.77, y - 0.12, z, '<', 'silver', 1, 8)
      for (let j = 0; j < 6; j++) g.point(x - j * 0.19, w.water + hash(j) * 0.5, z, '*', 'steam', 0.92, 8)
    }
  } else if ([1, 2, 3, 5].includes(r)) {
    const bison = r === 2,
      sheep = r === 3,
      alert = age < 4
    for (let j = 0; j < (bison ? 5 : 2); j++) {
      const x = origin - j * 2.31 + (alert ? age * 3 : Math.sin(clock * 0.31 + j)),
        z = w.z(x) - 6 - j * 1.83 - (alert ? age * 2 : 0)
      if (Math.abs(x - w.depot) < 17) continue
      const floor = terrainH(x + w.pos, z, w)
      if (floor < w.water) continue
      const y = floor + (alert ? 0.55 * Math.abs(Math.sin(age * 6)) : 0)
      const head = alert ? 1.74 : 1.13 + 0.48 * Math.sin(clock + j)
      const mat = sheep ? 'paper' : bison ? 'coal' : 'wood'
      const p = (u, v) => [x + u, y + v, z]
      g.oval(p(0, 1), [bison ? 1.1 : 0.82, bison ? 0.64 : 0.39, 0.41], AXES, mat, 0.08, 9)
      g.oval(p(0.79, head), [0.34, 0.39, 0.32], AXES, mat, 0.1, 9)
      for (const side of [-1, 1]) {
        g.seg3D(p(side * 0.48, 1), p(side * 0.48 + 0.17 * Math.sin(clock * 2), 0), '|', mat, 1, 9)
        g.seg3D(
          p(0.78, head + 0.22),
          p(0.79 + 0.28 * side, head + (bison ? 0.4 : 0.72)),
          sheep ? 'o' : 'Y',
          'sand',
          1,
          9,
        )
      }
    }
  }
  if (w.season === 1 && w.light.noon < 0.27)
    for (let j = 0; j < 23; j++)
      g.point(
        origin * 0.5 + Math.sin(j) * 11 + 0.4 * Math.sin(clock + j),
        1 + 0.85 * Math.cos(clock + j),
        -4 - (j % 5),
        '·',
        'gold',
        0.65 + 0.35 * Math.sin(clock * 2 + j),
      )
}

export function landscape(g, w, t, sim) {
  const r = w.region
  grove(g, w, t)
  shore(g, w, t)
  fauna(g, w, t, sim.whistleAge)
  const at = (x, h, z) => [x, w.y(x) + h, w.z(x) + z]
  const line = (a, b, m, id) => g.seg3D(a, b, '', m, 0.91, id)
  const spacing = w.calm ? 1 : 2
  let x = (Math.round((w.mile - 0.06) / spacing) * spacing + 0.06 - w.mile) * 160 * w.dir
  if (Math.abs(w.overlook) < 56) x = w.overlook + 11
  if (Math.abs(x - w.depot) < 22 || Math.abs(x) > 56) return
  const p = (a, h, z = 0) => at(x + a, h, -9 + z)
  if (r === 1 && Math.abs(w.overlook) < 56) {
    tree(g, w, x, -0.36, w.z(x) - 8, 9, 0.84, 'oak')
    tree(g, w, x + 5, -0.38, w.z(x + 5) - 10, 6, 0.24, 'willow')
  } else if (r === 0 || r === 6) {
    g.cylinder(p(0, 2.5), 0.93, 3.6, UP, 'paper', { id: 9 })
    g.cylinder(p(0, 4.1), 0.96, 0.41, UP, 'crimson', { id: 9 })
    g.cylinder(p(0, 6.45), 0.65, 0.42, UP, 'headlight', { id: 9, light: 0.75 + 0.25 * Math.sin(3 * t) })
    g.cylinder(p(0, 7), 1.08, 0.2, UP, 'crimson', { id: 9 })
    g.point(...p(2, Math.max(-1, Math.sin(t * 3) * 1.3 - 1)), '>', 'silver', 1, 9)
  } else if (r === 2) {
    g.box(p(4, 1.4), [2, 1.55, 1.5], AXES, 'crimson', { id: 9 })
    for (const side of [-1, 1]) g.wedge(p(4, 3.38, side * 0.8), [2.2, 0.65, 0.82], AXES, 'slate', 2 * side)
    g.cylinder(p(7, 2), 0.95, 2.3, UP, 'silver', { id: 9 })
    line(p(0, 0), p(0, 5), 'wood', 9)
    for (let j = 0; j < 4; j++)
      line(p(0, 5), p(1.4 * Math.cos(t + j * 1.57), 5 + 1.4 * Math.sin(t + j * 1.57)), 'paper', 9)
  } else if (r === 4) {
    tree(g, w, x - 3, -0.4, w.z(x - 3) - 4, 4.12, 0.63, 'cactus')
    for (const k of [-1, 1]) g.oval(p(3 * k, 1), [1.6, 5, 2], AXES, 'terracotta', 0, 9, true)
    g.oval(p(0, 4.4), [4.5, 1.5, 1.8], AXES, 'terracotta', 0, 9, true)
  } else if (r === 5) {
    for (let j = 0; j < 64; j++) {
      const h = (j * 0.47 - ((t * 6) % 8) + 8) % 8
      g.point(...p(4 + Math.sin(j) * 1.6, h, -12), '|', 'water', 0.94)
      g.point(...p(4 + Math.cos(j) * 2, 0.45 * Math.sin(j + t), -11), '~', 'steam', 0.9)
    }
    g.cylinder(p(0, 5), 1.4, 6, UP, 'wood', { id: 9 })
    g.organic(p(0, 11), AXES, 3, [-2, -2, -2, 2, 2, 2], crown, 'pine', 9)
  } else if (r === 3) {
    for (let k of [-1, 1]) line(p(0, 6), p(2 * k, 6 + 0.6 * Math.sin(t * 3)), 'paper', 9)
  }
}
