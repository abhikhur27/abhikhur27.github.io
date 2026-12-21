import { clamp } from './renderer.js'
import { seasons, times, cars } from './progression.js'
import { regions, nextStop, seasonOf, route, places } from './continent.js'
import { canWalk, notches, contract, reward } from './sim.js'
import { goal, drawMap, pick, tally } from './atlas.js'
import { yard } from './yard.js'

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
    this.destination = 0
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
    if (app.mode === 'FIRST_PERSON' && app.sim.montage != null && app.sim.montage < 1) return
    if (app.mode === 'INTRO') {
      this.center(this.c, this.y + this.h - 3, '[ Skip arrival ]', 'ivory')
      return
    }
    if (!this.panel) {
      if (!app.zen) this.hud(app)
    } else if (this.panel === 'menu') this.menu(app)
    else if (this.panel === 'yard') yard(this, app, s)
    else if (this.panel === 'map') drawMap(this, app, s)
    else this.drawer(app, s)
    if (this.panel !== 'yard' && app.notice && app.until > app.t && !app.zen) {
      const label = app.notice.slice(0, this.w - 4)
      this.center(
        this.c,
        this.y + this.h - (this.panel ? this.unit + 2 : (this.w >= 163 ? 1 : 2) * this.unit + 6),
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
    const height = 6 + 6 + (stack ? 6 : 0) + (big ? 6 : 1) + u + (app.hasSave ? 2 : 0) + (tall ? 2 : 0)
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
    r += 7
    this.center(c, r++, ('Journey Goals · ' + s.heritage + ' Heritage').slice(0, width - 2), 'gold')
    this.center(c, r++, tally(s).slice(0, width - 2), 'cyan')
    if (tall)
      this.center(c, r++, (app.hasSave ? goal(s) : 'Ride 3,000 mi or explore the map').slice(0, width - 2))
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
    this.group(x + 1, r, width - 2, [
      [
        app.hasSave ? (width >= 66 ? 'Resume Journey' : 'Resume') : 'Play',
        app.hasSave ? 'resume' : 'play',
        true,
      ],
      ['USA Map', 'map'],
      ['Settings', 'settings'],
      ['Controls', 'help'],
    ])
  }

  pick(x, y) {
    pick(this, x, y)
  }
  hud(app) {
    const { g, x, y, w, h, c, unit: u } = this
    const { sim, walker: foot, touch } = app,
      s = sim.s,
      world = app.world
    const label = (key, txt) => (touch ? txt : key + ' ' + txt)
    if (app.mode === 'FIRST_PERSON') {
      if (sim.montage != null && sim.montage < 1) return
      const spot = places[s.miles / 75].name
      const r = y + h - u - 1
      if (foot.seated) {
        const done = sim.montage === 1
        this.box(x, r - 2, w, u + 3, 'gold')
        if (done) {
          this.center(c, r - 1, 'Postcard saved · Calm +20%', 'gold')
          this.button(x + 1, r, w - 2, u, 'Return to Train', 'out', true)
        } else {
          this.center(c, r - 1, spot + ' · ' + (6 - sim.drags) + ' left', 'gold')
          this.group(x + 1, r, w - 2, [
            [label('C', 'SMOKE'), 'smoke', !!sim.drag],
            [label('E', 'Stand Up'), 'out'],
          ])
        }
        return
      }
      const cue = touch ? 'Left stick walk · Drag look · Tap bench' : 'WASD Walk · Drag Look · E Sit / Board'
      this.center(c, y + 1, ' ' + (foot.guide ? 'Walking to ' + spot : cue).slice(0, w - 2) + ' ', 'gold')
      if (foot.guide) return
      const sw = touch ? Math.ceil(93 / g.dx) : 0,
        sh = touch ? Math.ceil(93 / g.dy) : 0
      if (touch) {
        const top = y + h - sh
        this.box(x, top, sw, sh, 'gold')
        g.text(x, top, '╭' + '─'.repeat(sw - 2) + '╮', 'gold')
        g.text(x, top + sh - 1, '╰' + '─'.repeat(sw - 2) + '╯', 'gold')
        this.center(x + Math.floor(sw / 2), top + 1, '↑', 'cyan')
        this.center(x + Math.floor(sw / 2), top + sh - 2, '↓', 'cyan')
        g.text(x + 1, top + Math.floor(sh / 2), '←', 'cyan')
        g.text(x + sw - 2, top + Math.floor(sh / 2), '→', 'cyan')
        g.text(
          x + Math.floor(sw * (0.5 + foot.stickX * 0.31)),
          top + Math.floor(sh * (0.5 + foot.stickY * 0.31)),
          '●',
          'ivory',
        )
        this.hits.push({ x, y: top, w: sw, h: sh, label: 'Walk', action: 'stick' })
      }
      this.box(x + sw, r - 1, w - sw, u + 2)
      this.group(x + sw + 1, r, w - sw - 2, [
        foot.near ? [label('E', 'Sit Down'), 'out', true] : ['Walk to Vista', 'guide', true],
        [!touch && !foot.near ? 'E Board' : 'Board', 'out:board'],
        ['Map', 'map'],
      ])
      return
    }
    const hour =
      String(Math.floor(s.hour)).padStart(2, '0') +
      ':' +
      String(Math.floor((s.hour % 1) * 60)).padStart(2, '0')
    const next = nextStop(s, 75),
      place = places[next / 75],
      remaining = Math.abs(next - s.miles)
    const distance = remaining < 1 ? remaining.toFixed(2) : Math.ceil(remaining)
    const where = regions[world.region] + ' · mi ' + Math.floor(s.miles)
    const soon = remaining <= 2,
      stop = canWalk(s)
    const arrival = place.name + ' in ' + distance + ' mi'
    const money = '$' + Math.floor(s.cash)
    const clock = hour + ' · ' + seasons[world.season] + ' ' + world.weather
    const toolW = Math.max(16, Math.ceil(44 / g.dx) * 2)
    const wide = w >= 163
    const r = y + h - (wide ? 1 : 2) * u - 1
    this.box(x, y, w, u + 2)
    const row = y + 1 + Math.floor(u / 2)
    if (wide) {
      g.text(x + 2, row, where + '/3000   ' + arrival + '    ' + clock + '    ' + money)
      g.text(x + w - toolW - 49, row, ('Goal · ' + goal(s)).slice(0, 46), 'gold')
    } else {
      const content = w - toolW - 4
      g.text(x + 2, row - 1, (where + '  ' + money).slice(0, content))
      g.text(x + 2, row, (w >= 65 ? arrival : distance + ' mi to next stop').slice(0, content), 'cyan')
      g.text(x + 2, row + 1, clock.slice(0, content))
      this.center(c, y + u + 2, ' ' + ('Goal · ' + goal(s)).slice(0, w - 2) + ' ', 'gold')
    }
    this.group(x + w - toolW - 1, y + 1, toolW, [
      ['ZEN', 'zen'],
      ['FS', 'fs'],
    ])
    const first = [
      [label('Space', 'Whistle'), 'whistle'],
      [label('F', 'Stoke'), 'fire'],
      [label('W/S', 'Speed'), 'speed'],
    ]
    const second = [
      [label('Y', 'Yard'), 'yard'],
      [label('T', 'Map'), 'map'],
      [label('V', 'Cam'), 'camera'],
      [label('J', w < 56 ? 'Log' : 'Journal'), 'log'],
      [label('Esc', 'Menu'), 'menu'],
    ]
    if (stop) first.push([label('E', 'Step Out'), 'out', true])
    else if (soon)
      first.push([
        w < 68 ? 'Stop here' : label('E', place.scenic ? 'Stop at Overlook' : 'Stop at Station'),
        'out',
        true,
      ])
    else if (s.notch) first.push(['Brake', 'brake'])
    else if (!s.speed) first.push(['Depart', 'speed', true])
    this.box(x, r - 3, w, (wide ? 1 : 2) * u + 4)
    let info =
      '[' +
      '■'.repeat(s.notch) +
      '□'.repeat(3 - s.notch) +
      '] ' +
      (s.dwell ? 'Boarding' : notches[s.notch]) +
      ' ' +
      Math.round(s.speed) +
      ' mph · ' +
      Math.round(s.pressure) +
      ' psi'
    if (w >= 93)
      info +=
        '     ' +
        cameraNames[app.camera] +
        '   Coal ' +
        Math.round(s.coal) +
        '%   Water ' +
        Math.round(s.water) +
        '%'
    this.center(c, r - 2, info, 'gold')
    g.text(x + 1, r - 1, '─'.repeat(w - 2), 'cyan', 0.65)
    if (wide) this.group(x + 1, r, w - 2, first.concat(second))
    else {
      this.group(x + 1, r, w - 2, first)
      this.group(x + 1, r + u, w - 2, second)
    }
    const crossing = (s.miles - 6) / 15
    const tip = soon
      ? 'Approaching ' + place.name + ' · Stop to step out'
      : Math.abs(crossing - Math.round(crossing)) < 0.05
        ? 'Hold Space / Whistle at crossings for +$28'
        : ''
    if (tip && app.until <= app.t) this.center(c, r - 5, ' ' + tip.slice(0, w - 2) + ' ', 'gold')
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
        ['New Journey', 'reset'],
      )
    } else if (p === 'options') {
      title = 'JOURNEY GOALS'
      const job = s.contract || contract(s)
      lines.push(tally(s), goal(s))
      rows.push(
        ['Stations: ' + (s.stops ? 'on' : 'off'), 'stops'],
        ['Views: ' + (s.views ? 'on' : 'off'), 'views'],
        ['Season: ' + seasons[seasonOf(s)], 'season'],
        [s.contract ? 'Cancel delivery' : 'Take ' + cars[job.car] + ' +$' + reward(job.car), 'job'],
      )
    } else if (p === 'help') {
      title = 'CONTROLS'
      lines.push(
        'W S   Change throttle',
        'F     Stoke   Space  Whistle',
        'E     Request stop or step out',
        'WASD  Walk · E sit or board',
        'C     Smoke while seated',
        'T     Map · ← → select a stop',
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
      if (h < u + lines.length + 4) lines.splice(11, lines.length - 11)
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

    const split =
      ((p === 'log' || p === 'options') && w >= 38) || (w >= 96 && p !== 'yard' && rows.length > 4)
    const width = Math.min(w - 2, split ? 76 : 44)
    const x = this.c - Math.floor(width / 2)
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
    const y = this.y + Math.max(0, Math.floor((h - height - 2) / 2))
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
        : [[app.touch ? 'Back' : 'Back · Esc', 'close']],
    )
  }
}
