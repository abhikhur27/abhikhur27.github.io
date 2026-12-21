import { clamp } from './renderer.js'
import { parts, engines, cars, prices, tools } from './progression.js'
const carPerks = [
  'Carries coal behind the engine',
  '+$1 on every mile',
  '+$35 per station · mail jobs',
  '2× fares after dark',
  '+$60 at serviced stations',
  '+$2 per Scenic mile · Dome view',
  'Hauls freight · $300 jobs',
  'Hauls oil · $300 jobs',
  'Hauls timber · $300 jobs',
  '+4% per attached car',
]
const effects = [
  '+6 mph · climb faster',
  '+4s boost · +2.5% fares',
  'Accelerate 1 mph/s faster',
  'Brake faster · board 1s sooner',
  '+5 hours of offline travel',
]
const fittings = {
  stack: 'Exhaust profile',
  pilot: 'Front guard',
  lamp: 'Headlight style',
  paint: 'Engine and coach livery',
}
const chords = [
  'Low steamboat call',
  'Three-note freight chord',
  'Five-note Southern call',
  'Rich six-note brass chord',
  'Air horn chord',
]
function price(s, cost, active, owned) {
  return active
    ? 'EQUIPPED'
    : owned
      ? 'OWNED'
      : cost > s.cash
        ? 'NEED $' + Math.ceil(cost - s.cash)
        : 'BUY $' + cost
}
export function yard(ui, app, s) {
  const { g, w, h, x, y, unit: u, tab } = ui
  const wide = w >= 104,
    width = wide ? Math.min(76, Math.floor(w * 0.51) + 5) : w
  const panelH = wide ? h : Math.max(4 * u + 6, Math.floor(h * 0.58))
  const rows = []
  if (!tab)
    engines.forEach(([name, cost, , drivers, , , mph], i) =>
      rows.push([
        name,
        mph + ' mph · ' + drivers + ' driving axles',
        price(s, cost, s.engine === i, s.engines.includes(i)),
        'engine:' + i,
      ]),
    )
  if (tab === 1)
    for (const key of Object.keys(parts).slice(1))
      rows.push([
        key.toUpperCase() + ' · ' + parts[key][s[key]],
        key === 'whistle' ? chords[s.whistle] : fittings[key],
        'CHANGE',
        'part:' + key,
      ])
  if (tab === 2)
    tools.forEach((name, i) =>
      rows.push([
        name + ' ' + s.levels[i] + '/4',
        effects[i],
        s.levels[i] === 4 ? 'MAX' : price(s, 100 * (1 + s.levels[i]) ** 2),
        'level:' + i,
      ]),
    )
  if (tab === 3)
    cars.forEach((name, i) =>
      rows.push([
        name,
        carPerks[i],
        price(s, prices[i], s.cars.includes(i), s.owned.includes(i)),
        'car:' + i,
      ]),
    )
  if (tab === 4)
    s.cars.forEach((n, i) =>
      rows.push([
        i + 1 + '. ' + cars[n],
        i ? 'Move forward one place' : 'Move to the rear',
        'MOVE',
        'move:' + i,
      ]),
    )
  const titles =
    width < 54
      ? ['Engines', 'Parts', 'Boosts', 'Cars', 'Order']
      : ['Engines', 'Parts', 'Upgrades', 'Carriages', 'Consist']
  ui.box(x, y, width, panelH)
  ui.center(x + Math.floor(width / 2), y + 1, 'RAIL YARD    $' + Math.floor(s.cash), 'gold')
  ui.group(
    x + 1,
    y + 2,
    width - 2,
    titles.map((name, i) => [name, 'tab:' + i, i === tab]),
  )
  const stride = Math.max(4, u)
  const capacity = Math.max(1, Math.floor((panelH - 6 - 2 * u) / stride))
  const total = Math.max(1, Math.ceil(rows.length / capacity))
  ui.page = clamp(ui.page, 0, total - 1)
  let r = y + 3 + u
  if (!rows.length) g.text(x + 3, r, 'Attach a car in Carriages.')
  for (const [name, description, status, action] of rows.slice(
    ui.page * capacity,
    (ui.page + 1) * capacity,
  )) {
    const highlight = ui.hover ? ui.hover === action : ui.focus === ui.hits.length
    const active = status === 'EQUIPPED'
    ui.hits.push({
      x: x + 1,
      y: r,
      w: width - 2,
      h: stride,
      action,
      label: name + ' · ' + description + ' · ' + status,
    })
    const yy = r + Math.floor((stride - 2) / 2)
    g.text(x + 1, yy, (highlight ? '> ' : '  ') + name, highlight ? 'gold' : 'ivory')
    g.text(
      x + width - status.length - 4,
      yy,
      '[' + status + ']',
      active ? 'signalGreen' : highlight ? 'gold' : status.startsWith('NEED') ? 'plum' : 'cyan',
    )
    g.text(x + 3, yy + 1, description.slice(0, width - 5), 'cyan', 0.88)
    r += stride
  }
  const bottom = y + panelH - u - 1
  if (app.t < app.until)
    ui.center(x + Math.floor(width / 2), bottom - 1, app.notice.slice(0, width - 4), 'signalGreen')
  ui.group(
    x + 1,
    bottom,
    width - 2,
    total > 1
      ? [
          [app.touch ? 'Back' : 'Back · Esc', 'close'],
          ['← ' + (ui.page + 1) + '/' + total, 'prev'],
          ['Next →', 'next'],
        ]
      : [[app.touch ? 'Back' : 'Back · Esc', 'close']],
  )
}
