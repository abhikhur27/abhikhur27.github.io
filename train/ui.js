import { clamp } from './renderer.js'
import { parts, engines, cars, prices, tools, seasons, times } from './progression.js'
import { regions, nextStop, stations, direction, seasonOf, route } from './continent.js'
import { notches, contract, reward } from './sim.js'

// Five-row cast lettering. The shadow and polished edge use the same glyph
// atlas as the engine so the sign stays registered even at fractional DPR.
const letters = {
  T: [31, 4, 4, 4, 4],
  R: [30, 17, 30, 18, 17],
  A: [14, 17, 31, 17, 17],
  I: [31, 4, 4, 4, 31],
  N: [17, 25, 21, 19, 17],
  G: [15, 16, 23, 17, 15],
  M: [17, 27, 21, 17, 17],
  E: [31, 16, 30, 16, 31],
  B: [30, 17, 30, 17, 30],
  H: [17, 17, 31, 17, 17],
  S: [15, 16, 14, 1, 30],
  "'": [4, 4, 0, 0, 0],
}
function logo(g, c, y, txt, scale, t, reduced) {
  const len = (txt.length * 6 - 1) * scale,
    x = c - Math.floor(len / 2)
  const glint = reduced ? -50 : ((t * 35) % (len + 130)) - 10
  for (let row = 0; row < 5; row++)
    for (let j = 0; j < txt.length; j++) {
      const bits = letters[txt[j]]?.[row] || 0
      for (let b = 0; b < 5; b++)
        if (bits & (16 >> b)) {
          const col = (j * 6 + b) * scale
          g.text(x + col, y + row + 1, '░'.repeat(scale), 'haze', 0.72)
          const shine = Math.abs(glint - col - row) < 2
          g.text(
            x + col,
            y + row,
            scale === 2 ? '██' : '█',
            shine ? 'ivory' : row === 4 ? 'warmWindow' : 'gold',
            1,
          )
        }
    }
}
const cameraNames = ['Tracking', 'Side', 'Rear', 'Orbit', 'Dome']
export class Interface {
  constructor(g) {
    this.g = g
    this.hits = []
    this.hover = ''
    this.focus = 0
    this.panel = ''
    this.page = 0
    this.tab = 0
    this.held = ''
    this.line = ''
  }
  open(panel) {
    this.panel = panel
    this.focus = 0
    this.hover = ''
    this.page = 0
    this.hits.length = 0
  }
  hit(x, y) {
    return this.hits.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)
  }
  select(delta) {
    this.focus = (this.focus + delta + this.hits.length) % Math.max(1, this.hits.length)
    this.hover = ''
    return this.hits[this.focus]?.label
  }
  box(x, y, w, h, mat = 'cyan') {
    this.g.text(x, y, '┌' + '─'.repeat(w - 2) + '┐', mat, 0.8)
    const empty = '│' + ' '.repeat(w - 2) + '│'
    for (let r = y + 1; r < y + h - 1; r++) this.g.text(x, r, empty, mat, 0.8)
    this.g.text(x, y + h - 1, '└' + '─'.repeat(w - 2) + '┘', mat, 0.8)
  }
  center(x, y, label, mat = 'ivory', l = 1) {
    this.g.text(x - Math.floor(label.length / 2), y, label, mat, l)
  }
  button(x, y, w, h, label, action, accent = false) {
    const on = this.hover ? this.hover === action : this.focus === this.hits.length && !!this.panel
    const down = action === this.held
    this.hits.push({ x, y, w, h, label, action })
    const s =
      label.length <= w - 4
        ? down
          ? '● ' + label + ' ●'
          : on
            ? '> ' + label + ' <'
            : accent
              ? '◆ ' + label + ' ◆'
              : '[ ' + label + ' ]'
        : label.slice(0, w)
    this.center(
      x + Math.floor(w / 2),
      y + Math.floor(h / 2),
      s,
      down ? 'signalGreen' : on || accent ? 'gold' : 'ivory',
    )
  }
  group(x, y, width, items, h = this.unit) {
    for (let j = 0; j < items.length; j++) {
      const a = Math.floor((width * j) / items.length),
        b = Math.floor((width * (j + 1)) / items.length)
      this.button(x + a, y, b - a, h, ...items[j])
    }
  }
  draw(app) {
    const g = this.g,
      s = app.sim.s
    this.hits.length = 0
    this.x = g.safeLeft
    this.y = g.safeTop
    this.w = g.cols - this.x - g.safeRight
    this.h = g.rows - this.y - g.safeBottom
    this.c = this.x + Math.floor(this.w / 2)
    this.unit = app.touch ? Math.ceil(44 / g.dy) : 3
    if (app.mode === 'INTRO') {
      this.center(this.c, this.y + this.h - 3, '[ Skip arrival ]', 'ivory')
      return
    }
    if (!this.panel) {
      if (!app.zen) this.hud(app)
    } else if (this.panel === 'menu') this.menu(app)
    else this.drawer(app, s)
    if (app.notice && app.until > app.t && !app.zen) {
      const label = app.notice.slice(0, this.w - 4)
      this.center(
        this.c,
        this.y + this.h - (this.panel ? 2 : this.unit * 2 + 6),
        ' ' + label + ' ',
        'signalGreen',
      )
    }
    this.focus = clamp(this.focus, 0, Math.max(0, this.hits.length - 1))
  }

  menu(app) {
    const { g, w, h, c, unit: u } = this,
      s = app.sim.s
    const wide = w >= 136,
      stack = w < 65,
      scale = wide ? 2 : 1
    const width = Math.min(w - 2, wide ? 130 : 70),
      x = c - Math.floor(width / 2),
      y = this.y + Math.max(1, Math.floor(h * 0.043))
    const tall = h > 62
    const big = wide && tall
    const height = 4 + 6 + (stack ? 6 : 0) + (big ? 6 : 1) + u + (app.hasSave ? 2 : 0) + (tall ? 2 : 0)
    this.box(x, y, width, height, 'gold')
    let r = y + 1 + (tall ? 1 : 0)
    if (big) {
      this.center(c - 38, r + 2, '───═══◆════━━━', 'gold')
      this.center(c + 38, r + 2, '━━━════◆═══───', 'gold')
      logo(g, c, r, "ABHI'S", 1, app.t, s.reduced)
      r += 6
    } else this.center(c, r++, "━━━  ABHI'S  ━━━", 'ivory')
    if (stack) {
      logo(g, c, r, 'TRAIN', 1, app.t, s.reduced)
      r += 6
      logo(g, c, r, 'GAME', 1, app.t, s.reduced)
    } else logo(g, c, r, 'TRAIN GAME', scale, app.t, s.reduced)
    r += 6
    this.center(c, r++, 'transcontinental ascii railway', 'cyan')
    if (tall) r++
    const money = app.receipt ? ' +$' + Math.floor(app.receipt.cash) : ''
    if (app.hasSave) {
      this.center(
        c,
        r++,
        regions[route(s).region] + ' · ' + Math.floor(s.miles) + ' mi · ' + seasons[seasonOf(s)] + money,
        'ivory',
      )
      r++
    }
    const items = app.hasSave
      ? [
          [width >= 66 ? 'Resume Journey' : 'Resume', 'resume', true],
          [width >= 66 ? 'New Journey' : 'New', 'reset'],
          ['Settings', 'settings'],
          ['Controls', 'help'],
        ]
      : [
          ['Play', 'play', true],
          ['Settings', 'settings'],
          ['Controls', 'help'],
        ]
    this.group(x + 1, r, width - 2, items)
  }

  hud(app) {
    const { x, y, w, h, c, unit: u, g } = this,
      s = app.sim.s,
      m = app.mode === 'FIRST_PERSON',
      r = y + h - 2 * u - 1
    const hour =
      String(Math.floor(s.hour)).padStart(2, '0') +
      ':' +
      String(Math.floor((s.hour % 1) * 60)).padStart(2, '0')
    this.box(x, y, w, u + 2)
    const info = regions[app.world.region] + ' · ' + s.miles.toFixed(1) + ' mi'
    g.text(
      x + 2,
      y + 1 + Math.floor(u / 2),
      info.slice(0, w - 4 - Math.max(16, 2 * Math.ceil(44 / g.dx))) +
        (w > 105 ? (direction(s) > 0 ? '    Westbound' : '    Eastbound') : '') +
        (w > 80 ? '    ' + hour + '    ' + seasons[app.world.season] + '    ' + app.world.weather : ''),
      'ivory',
    )
    const toolsWidth = Math.max(16, 2 * Math.ceil(44 / g.dx))
    this.group(x + w - toolsWidth - 1, y + 1, toolsWidth, [
      ['Z', 'zen'],
      ['FS', 'fs'],
    ])

    this.box(x, r - 3, w, 2 * u + 4)
    const detail = m
      ? 'On foot'
      : Math.round(s.speed) +
        ' mph · ' +
        (s.dwell ? 'Boarding' : notches[s.notch]) +
        ' · ' +
        Math.round(s.pressure) +
        ' psi'
    this.center(
      c,
      r - 2,
      detail +
        ' · $' +
        Math.floor(s.cash) +
        (w > 94
          ? '   ' +
            cameraNames[app.camera] +
            '   Coal ' +
            Math.round(s.coal) +
            '%   Water ' +
            Math.round(s.water) +
            '%'
          : ''),
      'gold',
    )
    g.text(x + 1, r - 1, '─'.repeat(w - 2), 'cyan', 0.6)
    const first = m
      ? [
          ['Smoke', 'smoke'],
          ['< Step', 'left'],
          ['Step >', 'right'],
          ['Return', 'out', true],
        ]
      : [
          ['Whistle', 'whistle'],
          ['Stoke', 'fire'],
          ['Speed', 'speed'],
          [s.notch ? 'Stop' : 'Step out', 'out', !s.notch],
        ]
    const second = m
      ? [
          ['Postcard', 'card'],
          ['Log', 'log'],
          ['Menu', 'menu'],
        ]
      : [
          ['Yard', 'yard'],
          ['Map', 'map'],
          ['Cam', 'camera'],
          ['Log', 'log'],
          ['Menu', 'menu'],
        ]
    this.group(x + 1, r, w - 2, first)
    this.group(x + 1, r + u, w - 2, second)
  }
  drawer(app, s) {
    const { w, h, unit: u, panel: p, g } = this
    const rows = [],
      buttons = [],
      lines = []
    let title = p.toUpperCase()
    if (p === 'settings') {
      rows.push(
        ['Sound: ' + (s.sound ? 'on' : 'off'), 'sound'],
        ['Music: ' + (s.music ? 'on' : 'off'), 'music'],
        ['Density: ' + ['Auto', 'High', 'Classic'][s.density], 'density'],
        ['Season: ' + ['Auto', ...seasons][s.seasonMode], 'season'],
        ['Sky speed: ' + times[s.skySpeed], 'sky'],
        ['Reduced motion: ' + (s.reduced ? 'on' : 'off'), 'reduce'],
        ['Fullscreen', 'fs'],
      )
    } else if (p === 'help') {
      title = 'CONTROLS'
      lines.push(
        'W S   Change throttle',
        'F     Stoke   Space  Whistle',
        'E     Stop, step out or return',
        'C     Smoke   A D    Walk',
        'Drag or arrows to look around',
        'Scroll or pinch to zoom',
        '1-4   Camera   V   Next view',
        'Y     Yard     T   Map',
        'J     Log      Z   Zen',
        'M     Sound    B   Music',
        'G     Density  Esc Menu',
        'Double tap sky for Zen mode',
        'Tap the train to stoke.',
        'Tap a landmark for a stamp.',
        'Whistle at crossings for tips.',
      )
    } else if (p === 'yard') {
      const tabs = ['Engines', 'Fittings', 'Workshop', 'Cars', 'Consist']
      title = 'RAIL YARD   $' + Math.floor(s.cash)
      buttons.push(['<', 'tab:-1'], [tabs[this.tab], 'tab:1'], ['>', 'tab:1'])
      if (!this.tab)
        engines.forEach(([name, cost], i) =>
          rows.push([
            name + (i === s.engine ? ' *' : s.engines.includes(i) ? '' : ' $' + cost),
            'engine:' + i,
          ]),
        )
      if (this.tab === 1)
        for (const k of Object.keys(parts).slice(1))
          rows.push([k + ': ' + parts[k][s[k]] + ' >', 'part:' + k])
      if (this.tab === 2)
        tools.forEach((name, i) =>
          rows.push([
            name + ' ' + s.levels[i] + (s.levels[i] === 4 ? ' MAX' : ' $' + 100 * (1 + s.levels[i]) ** 2),
            'level:' + i,
          ]),
        )
      if (this.tab === 3)
        cars.forEach((name, i) =>
          rows.push([
            (s.cars.includes(i) ? '- ' : '+ ') + name + (s.owned.includes(i) ? '' : ' $' + prices[i]),
            'car:' + i,
          ]),
        )
      if (this.tab === 4) {
        lines.push('Select a car to move it forward.')
        s.cars.forEach((id, i) => rows.push([i + 1 + '. ' + cars[id], 'move:' + i]))
        if (!s.cars.length) lines.push('Attach a car in Cars.')
      }
    } else if (p === 'map') {
      title = 'COAST TO COAST'
      const wld = app.world,
        job = s.contract || contract(s)
      const map = '━'.repeat(28).split('')
      for (const k of [4, 5, 14, 15, 16, 22, 24]) map[k] = '▲'
      map[Math.round((s.miles / 3000) * 27)] = '●'
      lines.push(
        'ATL ' + map.join('') + ' PAC',
        regions[wld.region] + ' · ' + Math.floor(s.miles) + ' mi',
        wld.elevation + ' ft · ' + wld.weather + ' · ' + seasons[wld.season],
        'Next: ' + stations[nextStop(s) / 150].name,
        'Overlook: mi ' +
          clamp(
            75 +
              150 * (direction(s) > 0 ? Math.floor((s.miles + 75) / 150) : Math.ceil((s.miles - 225) / 150)),
            75,
            2925,
          ),
        (s.contract ? 'On board: ' : 'Job: ') + cars[job.car] + ' to mi ' + job.to + ' +$' + reward(job.car),
      )
      rows.push(
        ['Station stops: ' + (s.stops ? 'on' : 'off'), 'stops'],
        ['Scenic stops: ' + (s.views ? 'on' : 'off'), 'views'],
        [s.contract ? 'Cancel job' : 'Accept job', 'job'],
      )
      if (s.legs) rows.push(['Free roam: next station', 'roam'])
    } else if (p === 'log') {
      title = "CONDUCTOR'S JOURNAL"
      const cards = s.cards,
        card = cards[this.page]
      if (!card) lines.push('No postcards yet.', 'Tap a landmark or stop at a depot.')
      else {
        lines.push(
          regions[card.region] + '   MI ' + card.mile,
          seasons[card.season] + ' · ' + card.weather + ' · ' + card.hour + ':00',
          card.hour > 18 || card.hour < 6 ? ' *     .   )      *    .   ' : '       \\ | /     ~~~       ',
          [
            '   /|    ~~~~    A  A  A',
            '    /\\_/\\  /\\    A  A  /\\',
            '  |#|     |X|     ||   v v',
            '  /\\   /^^\\    /\\_/^^^\\  ',
            '   __   /^^\\    __   |+|',
            '  /A\\  /A\\  /A\\  /A\\',
            '    ___/|    ~~~   ~~~~',
          ][card.region],
          '  ___  ___  ___   __[]_D__',
          ' |___||___||___|=|_o__o_o_\\',
          '═══════════════════════════',
          card.note,
        )
        rows.push(['Earlier', 'earlier'], ['Later', 'later'])
      }
    } else if (p === 'reset') {
      title = 'NEW JOURNEY'
      lines.push('Replace this train and its journal?')
      rows.push(['Keep current train', 'close'], ['Start from mile 0', 'new'])
    } else if (p === 'receipt') {
      title = 'DISPATCH RECEIPT'
      const rec = app.receipt
      lines.push(
        rec.hours.toFixed(2) + ' hours on the rails',
        rec.miles.toFixed(1) + ' miles traveled',
        '$' + Math.floor(rec.cash) + ' earned',
      )
      rows.push(['Continue', 'close'])
    }

    const split = (p === 'log' && w >= 38) || (w >= 96 && p !== 'yard' && rows.length > 4)
    const width = Math.min(w - 2, split ? 76 : 44)
    const x = w >= 96 && p === 'yard' ? this.x + 1 : this.c - Math.floor(width / 2)
    const c = x + Math.floor(width / 2),
      spacing = lines.length * 2 + 4 + u * (rows.length + 1) <= h - 3 ? 2 : 1
    const fixed = 4 + lines.length * spacing + (buttons.length ? u : 0) + u
    const cols = split ? 2 : 1,
      capacity = Math.max(1, Math.floor((h - 3 - fixed) / u)) * cols
    const total = p === 'log' ? 1 : Math.ceil(rows.length / capacity)
    if (p !== 'log') this.page = clamp(this.page, 0, Math.max(0, total - 1))
    const shown = rows.slice(
      p === 'log' ? 0 : this.page * capacity,
      p === 'log' ? rows.length : (this.page + 1) * capacity,
    )
    const height = fixed + Math.ceil(shown.length / cols) * u
    const y = this.y + (p === 'yard' && w < 96 ? 1 : Math.max(0, Math.floor((h - height - 2) / 2)))
    this.box(x, y, width, height)
    this.center(c, y + 1, title, 'gold')
    let r = y + 3
    if (buttons.length) {
      this.group(x + 1, r, width - 2, buttons)
      r += u
    }
    for (const line of lines) {
      this.center(c, r, line.slice(0, width - 2))
      r += spacing
    }
    for (let i = 0; i < shown.length; i += cols) {
      this.group(x + 1, r, width - 2, shown.slice(i, i + cols))
      r += u
    }
    this.group(
      x + 1,
      r,
      width - 2,
      total > 1
        ? [
            ['Back', 'close'],
            ['< Page', 'prev'],
            ['Page >', 'next'],
          ]
        : [['Back', 'close']],
    )
  }
}
