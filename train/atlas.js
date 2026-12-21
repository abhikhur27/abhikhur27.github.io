import { regions, stations, places, nextStop, route } from './continent.js'
import { seasons, cars } from './progression.js'
import { contract, reward, canWalk } from './sim.js'
import { mix, clamp } from './renderer.js'

export function goal(s) {
  if (s.contract)
    return (
      'Deliver ' +
      cars[s.contract.car] +
      ' to ' +
      stations[s.contract.to / 150].name +
      ' +$' +
      reward(s.contract.car)
    )
  if (s.planned != null) return 'Stop at ' + places[s.planned / 75].name
  if (canWalk(s)) return 'Step out for a sunset postcard'
  if (!s.notch) return 'Raise throttle to depart'
  if (s.calm > 0) return 'Calm: +20% Scenic · ' + Math.ceil(s.calm) + ' mi'
  if (!s.completed.length) return 'Visit ' + places[nextStop(s, 75) / 75].name + ' for a postcard'
  if (!s.owned.includes(3))
    return s.cash < 200 ? 'Save $200 for a Sleeper' : 'Fit a Sleeper for double night fares'
  return s.skipped ? 'Start a fresh crossing at the coast' : 'Finish the crossing for +10% fares'
}
export function tally(s) {
  return (
    s.visited.filter((id) => id % 2 === 0).length +
    '/21 stations · ' +
    s.completed.filter((id) => id % 2).length +
    '/20 views · ' +
    s.cards.length +
    ' cards'
  )
}
const coast = [
  [5, 0],
  [8, 4],
  [8, 1],
  [12, 4],
  [22, 6],
  [33, 7],
  [49, 7],
  [50, 4],
  [51, 8],
  [57, 10],
  [61, 13],
  [56, 16],
  [55, 20],
  [60, 19],
  [63, 14],
  [69, 14],
  [66, 19],
  [68, 23],
  [64, 30],
  [69, 27],
  [72, 30],
  [78, 22],
  [83, 21],
  [88, 16],
  [91, 16],
  [94, 4],
  [97, 4],
  [99, 14],
  [96, 16],
  [93, 24],
  [95, 26],
  [90, 27],
  [86, 32],
  [84, 39],
  [82, 43],
  [83, 48],
  [80, 50],
  [82, 54],
  [78, 60],
  [75, 67],
  [76, 75],
  [80, 88],
  [79, 96],
  [76, 94],
  [73, 87],
  [72, 80],
  [69, 78],
  [67, 80],
  [62, 77],
  [58, 80],
  [61, 83],
  [56, 83],
  [53, 80],
  [50, 82],
  [45, 88],
  [46, 96],
  [42, 94],
  [38, 84],
  [35, 80],
  [33, 84],
  [30, 81],
  [26, 72],
  [22, 71],
  [21, 73],
  [15, 69],
  [12, 65],
  [8, 64],
  [8, 60],
  [4, 53],
  [2, 44],
  [3, 42],
  [0, 34],
  [1, 27],
  [3, 20],
  [5, 8],
  [4, 3],
  [5, 0],
]
const path = [
  [92, 22],
  [84, 31],
  [78, 33],
  [70, 44],
  [64, 43],
  [60, 37],
  [54, 40],
  [46, 39],
  [37, 46],
  [32, 43],
  [27, 50],
  [19, 55],
  [14, 50],
  [10, 41],
  [5, 42],
]
const regionsAt = [39, 35, 29, 21, 13, 7, 1]
const tags = ['Pacific', 'Sierra', 'Red Rock', 'Rockies', 'Plains', 'Appalachia', 'Atlantic']
const icons = { Clear: 'o', Rain: '///', Snow: '*', Leaves: '%', Thunder: 'Z', Mist: '~' }
function trace(g, x, y, b, c, m, ch) {
  const steps = Math.max(1, Math.abs(x - b), Math.abs(y - c))
  for (let k = 0; k <= steps; k++)
    g.text(Math.round(mix(x, b, k / steps)), Math.round(mix(y, c, k / steps)), ch, m, 0.84)
}
function atlas(ui, s, x, y, width, height) {
  const g = ui.g,
    X = (v) => x + Math.round((v * (width - 1)) / 100),
    Y = (v) => y + Math.round((v * (height - 1)) / 100)
  for (let i = 1; i < coast.length; i++) {
    const [a, b] = coast[i - 1],
      [c, d] = coast[i],
      dx = (c - a) * width,
      dy = (d - b) * height
    trace(
      g,
      X(a),
      Y(b),
      X(c),
      Y(d),
      'cyan',
      Math.abs(dx) > 2 * Math.abs(dy)
        ? '─'
        : Math.abs(dy) > 1.6 * Math.abs(dx)
          ? '│'
          : dx * dy < 0
            ? '╱'
            : '╲',
    )
  }
  if (width > 66) {
    for (const [a, b, label, m] of [
      [15, 14, 'Sierra', 'pine'],
      [31, 18, 'ROCKIES', 'ivory'],
      [47, 26, 'GOLDEN PLAINS', 'gold'],
      [73, 54, 'Appalachia', 'pine'],
      [22, 63, 'Red Rock', 'haze'],
      [88, 62, 'Atlantic', 'cyan'],
      [6, 77, 'Pacific', 'cyan'],
      [59, 23, '≈≈  ≈', 'water'],
      [59, 26, '≈   ≈≈', 'water'],
    ])
      ui.center(X(a), Y(b), label, m)
  }
  for (let j = 0; j < 12; j++) {
    g.text(X(21 + j * 0.94), Y(12 + j * 3.52), '▲', 'silver', 0.6)
    if (j < 7) g.text(X(10 + j * 0.95), Y(18 + j * 4), '^', 'pine', 0.9)
    if (j < 5) g.text(X(20 + j * 1.42), Y(58), '▄', 'terracotta')
  }
  const nodes = (ui.nodes = [])
  for (let j = 0; j <= 40; j++) {
    const u = (j / 40) * (path.length - 1),
      k = Math.min(u | 0, path.length - 2)
    const c = X(mix(path[k][0], path[k + 1][0], u - k)),
      r = Y(mix(path[k][1], path[k + 1][1], u - k))
    if (j) trace(g, nodes[j - 1].c, nodes[j - 1].r, c, r, 'gold', '·')
    nodes.push({ c, r })
  }
  for (let j = 0; j < 41; j++) {
    const { c, r } = nodes[j]
    g.text(c, r, s.visited.includes(j) ? '◆' : '○', j % 2 ? 'ivory' : 'gold')
  }
  const job = nodes[s.contract?.to / 75],
    node = nodes[ui.destination],
    train = nodes[Math.round(s.miles / 75)]
  if (job) g.text(job.c, job.r, '★', 'plum')
  g.text(train.c, train.r, '●', 'signalGreen')
  g.text(node.c, node.r - 1, '▼', 'gold')
  g.text(node.c, node.r + 1, '▲', 'gold')
  ui.chart = { x, y, width, height }
}
export function pick(ui, x, y) {
  const b = ui.chart
  if (!b || x < b.x || x > b.x + b.width || y < b.y || y > b.y + b.height) return
  let best = Infinity
  ui.nodes.forEach(({ c, r }, j) => {
    const d = ((x - c - 0.5) * ui.g.dx) ** 2 + ((y - r - 0.5) * ui.g.dy) ** 2
    if (d < best) {
      best = d
      ui.destination = j
    }
  })
}

export function drawMap(ui, app, s) {
  const { unit: u, g, x, y, w, h, c } = ui
  const wide = w >= 117,
    narrow = w < 68
  const item = places[ui.destination],
    preview = route({ ...s, miles: item.mile })
  const job = s.contract || contract(s)
  const dispatch =
    (s.contract ? 'Cancel ' : 'Take ') +
    cars[job.car] +
    ' to ' +
    stations[job.to / 150].name +
    ' +$' +
    reward(job.car)
  const status =
    regions[preview.region] +
    ' · ' +
    preview.elevation +
    ' ft · ' +
    seasons[preview.season] +
    ' ' +
    icons[preview.weather] +
    ' ' +
    preview.weather
  const chartW = wide ? w - 53 : Math.min(w - 6, 139)
  const tx = wide ? x + 3 : c - Math.floor(chartW / 2)
  ui.box(x, y, w, h, 'cyan')
  const left = wide ? x + w - 48 : x + 2,
    width = wide ? 46 : w - 4,
    mid = left + Math.floor(width / 2)
  const compact = narrow && w < 60
  const regionRows = compact || chartW < 66 ? 2 : 1
  const infoRows = wide ? 0 : 10 + 5 * u
  if (!wide && h < infoRows + 16 + u * regionRows) {
    // Leave the route usable even with a 22-row landscape grid.
    const height = h - 6 - 2 * u
    ui.center(c, y + 1, (item.name + ' · ' + item.mile + ' mi').slice(0, w - 2), 'gold')
    atlas(ui, s, x + 2, y + 2, w - 4, height)
    const r = y + h - 1 - 2 * u
    ui.center(c, r - 2, 'Scenic Jump · No fares earned', 'gold')
    ui.center(c, r - 1, 'Cancels job and crossing bonus', 'plum')
    const a = Math.ceil(44 / g.dx)
    ui.button(x + 1, r, a, u, '←', 'step:1')
    ui.button(x + 1 + a, r, w - 2 - 2 * a, u, 'Fast Travel Here', 'jump', true)
    ui.button(x + w - 1 - a, r, a, u, '→', 'step:-1')
    ui.group(x + 1, r + u, w - 2, [
      ['Map options', 'options'],
      ['Back', 'close'],
    ])
    return
  }
  const budget = h - infoRows - 7 - u * regionRows,
    chartH = Math.min(budget, Math.round(chartW * 0.36))
  const top = y + 3 + Math.max(0, Math.floor((budget - chartH) * 0.4))
  const label = (r, txt, m = 'ivory') => ui.center(mid, r, txt.slice(0, width), m)
  ui.center(tx + Math.floor(chartW / 2), y + 1, 'COAST TO COAST   ·   3,000 MI', 'gold')
  atlas(ui, s, tx, top, chartW, chartH)
  const legend =
    chartW >= 60
      ? '● Train    ◆ Visited    ○ Stop    ★ Job    ▼ Selected'
      : '● Here · ◆ Seen · ○ Stop · ★ Job'
  ui.center(tx + Math.floor(chartW / 2), top + chartH, legend, 'cyan')
  const tabs = tags.map((tag, i) => [tag, 'place:' + regionsAt[i], preview.region === 6 - i])
  const ty = top + chartH + 2
  if (regionRows === 1) ui.group(tx, ty, chartW, tabs)
  else {
    ui.group(tx, ty, chartW, tabs.slice(0, 4))
    ui.group(tx, ty + u, chartW, tabs.slice(4))
  }
  let row = wide ? y + 1 + Math.floor(Math.max(0, h - 12 - u * 5) / 6) : ty + u * regionRows
  const gap = wide
    ? Math.max(0, Math.floor((h - u * 5 - 12) / 4))
    : Math.max(1, Math.floor((budget - chartH) / 5))
  label(row++, item.name + ' · ' + item.mile + ' mi', 'gold')
  label(row++, status, 'cyan')
  if (wide && h > 53) row += 3
  const controls = Math.max(Math.ceil(44 / g.dx), Math.min(14, Math.floor(width / 5)))
  ui.button(left, row, controls, u, '←', 'step:1')
  ui.button(left + controls, row, width - 2 * controls, u, 'Fast Travel Here', 'jump', true)
  ui.button(left + width - controls, row, controls, u, '→', 'step:-1')
  row += u
  label(row++, 'Scenic Jump · No fares earned', 'gold')
  label(row++, 'Cancels jobs and skips this leg’s bonus', 'plum')
  row += gap
  label(row++, 'Journey Goals · ' + s.heritage + ' Heritage', 'gold')
  label(row++, tally(s))
  label(row++, goal(s), 'cyan')
  if (gap >= 2) {
    row++
    const remaining = nextStop(s, 75)
    label(
      row++,
      'mi ' +
        Math.floor(s.miles) +
        ' / 3,000 · ' +
        Math.ceil(Math.abs(remaining - s.miles)) +
        ' mi to ' +
        places[remaining / 75].name,
    )
  }
  row += gap
  ui.group(left, row, width, [
    ['Stations: ' + (s.stops ? 'on' : 'off'), 'stops'],
    ['Views: ' + (s.views ? 'on' : 'off'), 'views'],
    [compact ? 'Season' : seasons[preview.season], 'season'],
  ])
  row += u
  ui.button(left, row, width, u, dispatch, 'job')
  row += u
  if (wide && h > 53) {
    label(y + h - 4 - u, 'Select a stop or use ← →', 'cyan')
    label(y + h - 3 - u, 'Choose a season before you jump.')
  }
  ui.button(left, y + h - 1 - u, width, u, app.touch ? 'Back' : 'Back · Esc', 'close')
}
