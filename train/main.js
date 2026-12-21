import { Grid, clamp, mix } from './renderer.js'
import { sky } from './sky.js'
import { route, scenery, places, nextStop } from './continent.js'
import { train, hand, dimensions, carCenter } from './train.js'
import { fresh, load, save, parts, equip, cars } from './progression.js'
import { Walker } from './walk.js'
import { Simulation, offline, contract, postcard, jump, canWalk } from './sim.js'
import { TrainAudio } from './audio.js'
import { Interface } from './ui.js'
import { bind, fullscreen } from './input.js'
const STEP = 1 / 60
const g = new Grid(document.querySelector('canvas')),
  sound = new TrainAudio(),
  ui = new Interface(g)
const live = document.querySelector('#live')
const saved = load(),
  initial = saved || fresh()
const app = {
  g,
  ui,
  mode: 'INTRO',
  touch: matchMedia('(pointer:coarse)').matches,
  t: 0,
  until: 0,
  hasSave: !!saved,
  zen: false,
  camera: 0,
  zoom: 1,
  yaw: 0.74,
  pitch: 0.19,
  walker: new Walker(),
  skip: false,
  depart: 0,
  slow: false,
  speak(text) {
    if (text) live.textContent = text
  },
  unlock() {
    sound.unlock(this.sim.s)
  },
  notify(msg) {
    app.notice = msg
    app.until = app.t + 3
    app.speak(msg)
  },

  persist() {
    if (app.hasSave && !save(app.sim.s)) app.notify('Storage unavailable. Keep this tab open.')
  },
  install(s) {
    this.sim = new Simulation(s, sound, this.notify)
    this.world = route(s)
    this.sim.event = (type, msg) => {
      sound.bell()
      if (type === 'stamp') this.speak(msg)
      else this.notify(msg)
      this.persist()
    }
  },
  orbit(x, y) {
    if (this.mode === 'FIRST_PERSON') {
      if (this.sim.montage == null) this.walker.turn(x, y)
    } else {
      if (this.camera !== 3) {
        this.yaw = cam.yaw
        this.pitch = cam.pitch
      }
      this.camera = 3
      this.yaw -= x
      this.pitch = clamp(this.pitch + y, 0.04, 1.12)
    }
  },
  open(panel) {
    this.walker.keys.clear()
    this.walker.stickX = this.walker.stickY = 0
    if (panel === 'map') ui.destination = Math.round(this.sim.s.miles / 75)
    ui.open(panel)
    this.speak(panel ? panel + ' open. Arrows to select, Enter to choose.' : 'Back on the line')
  },
  start(reset) {
    if (reset) {
      this.install(fresh())
      sound.sync(this.sim.s)
      this.receipt = null
      this.camera = 0
      this.zoom = 1
    }
    this.hasSave = true
    this.mode = 'RIDE'
    this.depart = this.t
    this.open(this.receipt ? 'receipt' : '')
    if (!this.sim.s.miles && !this.sim.s.paidMiles && this.sim.s.notch && !this.sim.s.skipped)
      this.sim.s.dwell = 6
    this.sim.whistle(false)
    const id = this.sim.s.whistle
    sound.whistle(id, this.world, 0.52)
    sound.whistle(id, this.world, 0.72, 0.39)
    sound.hiss()
    this.persist()
  },
  act(action) {
    const s = this.sim.s,
      fp = this.mode === 'FIRST_PERSON'
    const [kind, val] = action.split(':'),
      id = Number(val)
    if (fp && this.sim.montage != null && this.sim.montage < 1) return
    if (action === 'options') {
      ui.open('options')
      return
    }
    if (action === 'menu' && fp && this.sim.drag) {
      this.sim.breathe()
      if (this.sim.montage != null) return
    }
    if (action === 'menu' || action === 'close') {
      if (ui.panel === 'options') {
        ui.open('map')
        return
      }
      if (ui.panel === 'receipt') this.receipt = null
      if (ui.panel === 'menu' && this.mode === 'MENU') return
      this.open(ui.panel === 'menu' ? '' : ui.panel ? (this.mode === 'MENU' ? 'menu' : '') : 'menu')
      this.zen = false
      return
    }
    if (action === 'resume' || action === 'play' || action === 'new') {
      if (this.mode === 'MENU' || action === 'new') this.start(action === 'new')
      else this.open('')
      return
    }
    if (['settings', 'help', 'yard', 'map', 'log', 'reset'].includes(action)) {
      if (this.mode === 'MENU' && ['yard', 'log'].includes(action)) return
      if (fp && this.sim.drag) this.sim.breathe()
      if (fp && this.sim.montage != null && this.sim.montage < 1) return
      this.zen = false
      this.open(ui.panel === action ? (this.mode === 'MENU' ? 'menu' : '') : action)
      return
    }
    if (kind === 'sound' || kind === 'music') {
      s[kind] = !s[kind]
      sound.sync(s)
      this.notify(kind + ' ' + (s[kind] ? 'on' : 'off'))
    } else if (kind === 'density') {
      s.density = (s.density + 1) % 3
      this.slow = false
      resize()
    } else if (kind === 'fs') {
      fullscreen(this.notify)
      return
    } else if (kind === 'reduce') s.reduced = !s.reduced
    else if (kind === 'season') s.seasonMode = (s.seasonMode + 1) % 5
    else if (kind === 'sky') s.skySpeed = (s.skySpeed + 1) % 4
    else if (kind === 'tab') {
      ui.tab = id
      ui.page = ui.focus = 0
    } else if (kind === 'next' || kind === 'prev') {
      ui.page += kind === 'next' ? 1 : -1
      ui.focus = 0
    } else if (kind === 'earlier' || kind === 'later')
      ui.page = clamp(ui.page + (kind === 'earlier' ? 1 : -1), 0, s.cards.length - 1)
    else if (['engine', 'level', 'car'].includes(kind)) this.notify(equip(s, kind, id))
    else if (kind === 'part') {
      s[val] = (s[val] + 1) % parts[val].length
      if (val === 'whistle') sound.whistle(s.whistle, this.world, 1)
    } else if (kind === 'move') {
      const [piece] = s.cars.splice(id, 1)
      s.cars.splice(id ? id - 1 : s.cars.length, 0, piece)
    } else if (kind === 'stops' || kind === 'views') s[kind] = !s[kind]
    else if (kind === 'job') {
      if (s.contract) s.contract = null
      else {
        const job = contract(s)
        if (!s.cars.includes(job.car)) {
          this.notify('Attach ' + cars[job.car] + ' in the yard')
          return
        }
        s.contract = job
      }
    } else if (kind === 'place' || kind === 'step') {
      ui.destination = (id + places.length + (kind === 'step' ? ui.destination : 0)) % places.length
      this.speak(places[ui.destination].name)
      return
    } else if (kind === 'jump' && ui.panel === 'map') {
      jump(s, places[ui.destination].mile)
      this.sim.whistle(false)
      this.install(s)
      this.mode = 'RIDE'
      this.hasSave = true
      this.receipt = null
      this.camera = 0
      this.zoom = 1
      cam.ready = false
      this.open('')
      this.notify(places[ui.destination].name + ' · No fares earned')
    } else if (ui.panel) return
    else if (kind === 'zen') this.zen = !this.zen
    else if (kind === 'brake' && !fp) {
      s.notch = 0
      s.dwell = 0
      s.planned = null
    } else if (kind === 'guide' && fp && !this.walker.seated) {
      this.walker.guideTo(false)
    } else if (kind === 'out') {
      const walker = this.walker
      if (fp) {
        if (walker.guide) return
        if (walker.seated && this.sim.montage == null) {
          this.sim.breathe()
          if (this.sim.montage == null) {
            walker.seated = false
            walker.z = 10.1
          }
        } else if (!walker.seated && walker.near && val !== 'board') walker.guideTo(true)
        else {
          this.mode = 'RIDE'
          this.sim.drags = 0
          this.sim.montage = null
          this.sim.exhale = this.sim.cool = 0
          s.notch = this.lastNotch || 2
          s.dwell = 0
          this.sim.whistleAge = 0
          sound.whistle(s.whistle, this.world, 0.72)
          this.zen = false
        }
      } else if (canWalk(s)) {
        this.lastNotch = s.notch || 2
        this.mode = 'FIRST_PERSON'
        s.notch = 0
        s.dwell = 0
        s.planned = null
        walker.reset()
        this.zen = false
        this.until = 0
      } else {
        const mile = nextStop(s, 75)
        if (Math.abs(mile - s.miles) <= 2) {
          s.planned = mile
          if (!s.notch) s.notch = 1
          this.notify('Stopping at ' + places[mile / 75].name)
        } else this.notify('Step out at a stop · T opens the map')
      }
    } else if (kind === 'fire' && !fp) this.sim.fire()
    else if (kind === 'whistle') this.sim.whistle(true, this.world)
    else if (kind === 'smoke' && fp && this.walker.seated) this.sim.inhale()
    else if (kind === 'card') {
      postcard(s, 'A pause along the line')
      this.notify('Postcard saved')
    } else if (['left', 'right', 'up', 'down', 'speed'].includes(kind)) {
      const sign = kind === 'left' || kind === 'down' ? -1 : 1
      if (fp) return
      if (kind === 'left' || kind === 'right') this.orbit(-sign * 0.1, 0)
      else {
        s.notch = kind === 'speed' ? (s.notch + 1) % 4 : clamp(s.notch + sign, 0, 3)
        s.planned = null
        s.dwell = 0
      }
    } else if ((kind === 'camera' || kind === 'cam') && !fp) {
      this.camera = kind === 'cam' ? id : (this.camera + 1) % (s.cars.includes(5) ? 5 : 4)
      this.zoom = 1
    }
    if (this.camera === 4 && !s.cars.includes(5)) this.camera = 0
    if (ui.panel) ui.hits.length = 0
    this.persist()
  },
}
app.install(initial)
if (saved) {
  app.receipt = offline(saved, saved.savedAt ? (Date.now() - saved.savedAt) / 1000 : 0)
  app.persist()
}
const cam = { eye: [0, 0, 0], yaw: 0.8, pitch: 0.24, center: 0.56 }
let intro = initial.reduced ? 6 : 0
function camera(w, dt) {
  const s = app.sim.s,
    d = dimensions(s),
    wide = g.W / g.H > 1.15
  const range = (d.front - d.back) * (g.fx / g.cols)
  let yaw = 0.81 - 1.28 * clamp(1 - Math.abs(w.stopX) / 44),
    pitch = 0.041,
    dist = Math.max(g.H < 500 ? 28 : 19, range * 2.3),
    center = g.H < 500 ? 0.46 : 0.53,
    focus = [-0.35, 2.38, 0]
  const menu = app.mode === 'INTRO' || app.mode === 'MENU'

  if (menu) {
    const u = clamp(intro / 6),
      ease = u * u * (3 - 2 * u)
    yaw = 0.82 * (1 - ease)
    pitch = mix(0.27, 0.045, ease)
    dist = mix(Math.max(28, range * 3.75), Math.max(16.5, range * (wide ? 2.84 : 2.21)), ease)
    center = mix(0.53, wide ? 0.68 : 0.62, ease)
    focus = [(d.back + d.front) / 2 - (wide ? 2.34 : 1.1), 2.03, 0]
  } else if (ui.panel === 'yard') {
    yaw = 0.27
    pitch = 0.12
    dist = Math.max(20, range * 3)
    center = g.cols < 96 ? 0.755 : 0.46
    focus = [g.cols >= 104 ? -5.4 : 0, 2.3, 0]
  } else if (app.mode === 'FIRST_PERSON') {
    const foot = app.walker
    yaw = foot.look
    pitch = foot.tilt
    dist = 0
    focus = [foot.x, w.y(foot.x) + foot.height + foot.bob, w.z(foot.x) + foot.z]
    center = 0.52
  } else if (app.camera === 1) {
    yaw = 0
    pitch = 0.085
    dist = Math.max(16, range * 2.6)
    focus[0] = -1.9
    center = g.H < 500 ? 0.4 : 0.48
  } else if (app.camera === 2 || app.camera === 4) {
    const dome = app.camera === 4 && s.cars.includes(5)
    const x = s.cars.length ? carCenter(s, dome ? s.cars.indexOf(5) : s.cars.length - 1) : d.back
    focus = [x, w.y(x) + (dome ? 5.6 : 4.6), w.z(x)]
    yaw = ((dome ? -1 : 1) * Math.PI) / 2 - Math.atan(w.z(x + 0.5) - w.z(x - 0.5))
    pitch = 0.05
    dist = dome ? 0 : 1
  } else if (app.camera === 3) {
    yaw = app.yaw
    pitch = app.pitch
  }
  if (!menu && ui.panel !== 'yard') dist *= app.zoom
  const eye = [
    focus[0] + Math.sin(yaw) * Math.cos(pitch) * dist,
    focus[1] + Math.sin(pitch) * dist,
    focus[2] + Math.cos(yaw) * Math.cos(pitch) * dist,
  ]
  const blend =
    s.reduced || !cam.ready || app.mode === 'FIRST_PERSON' ? 1 : 1 - Math.exp(-dt * (menu ? 12 : 5))
  cam.ready = true
  for (let i = 0; i < 3; i++) cam.eye[i] = mix(cam.eye[i], eye[i], blend)
  cam.yaw += Math.atan2(Math.sin(yaw - cam.yaw), Math.cos(yaw - cam.yaw)) * blend
  cam.pitch = mix(cam.pitch, pitch, blend)
  cam.center = mix(cam.center, center, blend)
  g.begin(cam.eye, cam.yaw, cam.pitch, cam.center, w)
}
let accumulator = 0,
  last = 0,
  raf = 0,
  slowTime = 0,
  mean = 16,
  nextSave = 15,
  hiddenMark = 0
function resize() {
  const mode = app.sim.s.density
  g.resize(mode === 1 || (!mode && !app.slow), !mode)
  cam.ready = false
}
function frame(now) {
  const raw = last ? now - last : 16.67,
    dt = clamp(raw * 0.001, 0, 0.075)
  last = now
  mean = mean * 0.96 + 0.04 * raw
  slowTime = mean > 1000 / 54 ? slowTime + dt : 0
  if (slowTime > 1.15 && !app.slow && !app.sim.s.density) {
    app.slow = true
    resize()
  }
  app.t += dt
  if (app.mode === 'INTRO') {
    intro = Math.min(6, intro + dt * (app.skip ? 18 : 1))
    if (intro === 6) {
      app.mode = 'MENU'
      app.open('menu')
      sound.bell()
      sound.hiss()
    }
  }
  const menu = app.mode === 'INTRO' || app.mode === 'MENU'
  const s = app.sim.s
  const scene = menu
    ? {
        ...s,
        miles: -((1 - intro / 6) ** 2) * 0.37,
        legs: 0,
        day: 0,
        hour: 17.16,
        speed: 46 * (1 - intro / 6),
      }
    : s
  const fp = app.mode === 'FIRST_PERSON',
    sunset = app.sim.montage
  const w = (app.world = route(fp && sunset != null ? { ...s, hour: 15.8 + sunset * 5.2 } : scene))
  w.walking = fp && !app.walker.seated
  w.sunset = sunset
  w.reduced = s.reduced
  accumulator += dt
  while (accumulator >= STEP) {
    if (menu) app.sim.angle += scene.speed * 0.19 * STEP
    if (fp && !ui.panel) app.walker.tick(STEP, s.reduced, app.sim)
    app.sim.update(STEP, w, app.mode === 'RIDE' && !ui.panel, app.t)
    accumulator -= STEP
  }
  camera(w, dt)
  sky(g, w, app.t, s.reduced)
  scenery(g, w, app.t, app.sim)
  train(g, w, app.sim, app.t)
  if (fp && app.walker.seated && ui.panel !== 'yard' && (sunset == null || sunset < 0.18))
    hand(g, app.sim, app.t)
  g.outline()
  ui.draw(app)
  g.flush()
  if (app.t >= nextSave) {
    app.persist()
    nextSave = app.t + 15
  }
  raf = requestAnimationFrame(frame)
}
function visibility() {
  cancelAnimationFrame(raf)
  last = 0
  if (document.hidden) {
    hiddenMark = Date.now()
    app.sim.whistle(false)
    app.persist()
    sound.ctx?.suspend().catch(() => {})
  } else {
    if (hiddenMark && app.mode === 'RIDE' && !ui.panel) {
      const receipt = offline(app.sim.s, (Date.now() - hiddenMark) / 1000)
      if (receipt) {
        app.receipt = receipt
        app.open('receipt')
        app.persist()
      }
    }
    hiddenMark = 0
    sound.ctx?.resume().catch(() => {})
    raf = requestAnimationFrame(frame)
  }
}
const observer = new ResizeObserver(resize)
function mount() {
  const controller = new AbortController()
  const { signal } = controller
  observer.observe(g.canvas)
  bind(app, signal)
  document.addEventListener('visibilitychange', visibility, { signal })
  window.addEventListener(
    'pagehide',
    () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      controller.abort()
      app.persist()
      sound.close()
    },
    { once: true },
  )
  resize()
  visibility()
}
window.addEventListener('pageshow', (e) => {
  if (e.persisted) mount()
})
mount()
