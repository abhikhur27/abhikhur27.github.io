import { clamp } from './renderer.js'
const keys = {
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  f: 'fire',
  e: 'out',
  c: 'smoke',
  ' ': 'whistle',
  v: 'camera',
  Tab: 'camera',
  y: 'yard',
  t: 'map',
  j: 'log',
  z: 'zen',
  m: 'sound',
  b: 'music',
  g: 'density',
  Escape: 'menu',
  h: 'help',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  1: 'cam:0',
  2: 'cam:1',
  3: 'cam:2',
  4: 'cam:3',
}
export function bind(app, signal) {
  const { g, ui } = app,
    canvas = g.canvas
  const active = new Map(),
    held = new Map()
  const listen = (target, event, handler) => target.addEventListener(event, handler, { signal })
  const cell = (e) => [e.clientX / g.dx, e.clientY / g.dy]
  const release = (action) => {
    if (action === 'stick') app.walker.stickX = app.walker.stickY = 0
    if (action === 'whistle') app.sim.whistle(false)
    if (action === 'smoke') app.sim.breathe()
    ui.held = ''
  }
  listen(window, 'keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    if (!e.repeat) app.unlock()
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (app.mode === 'INTRO') {
      app.skip = true
      e.preventDefault()
      return
    }
    if (
      !ui.panel &&
      app.mode === 'FIRST_PERSON' &&
      ['a', 'd', 's', 'w', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)
    ) {
      app.walker.keys.add(k)
      e.preventDefault()
      return
    }
    if (ui.panel === 'map' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      e.preventDefault()
      app.act('place:' + (ui.destination + (k === 'ArrowLeft' ? 1 : -1)))
      return
    }
    if (ui.panel && ['Tab', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(k)) {
      e.preventDefault()
      app.speak(ui.select(e.shiftKey || k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : 1))
      return
    }
    const action = ui.panel && (k === 'Enter' || k === ' ') ? ui.hits[ui.focus]?.action : keys[k]
    if (!action) return
    e.preventDefault()
    if (e.repeat && !['left', 'right', 'up', 'down'].includes(action)) return
    held.set(k, action)
    app.act(action)
  })
  listen(window, 'keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
    app.walker.keys.delete(k)
    release(held.get(k))
    held.delete(k)
  })
  listen(canvas, 'contextmenu', (e) => e.preventDefault())
  listen(canvas, 'wheel', (e) => {
    e.preventDefault()
    if (!ui.panel) app.zoom = clamp(app.zoom * Math.exp(0.001 * e.deltaY), 0.48, 2.4)
  })
  function stick(e, b) {
    app.walker.stickX = clamp((e.clientX / g.dx - b.x - b.w * 0.5) / (b.w * 0.35), -1, 1)
    app.walker.stickY = clamp((e.clientY / g.dy - b.y - b.h * 0.5) / (b.h * 0.35), -1, 1)
  }
  let last = -1,
    dist = 0
  const span = () => {
    const [a, b] = active.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  listen(canvas, 'pointerdown', (e) => {
    app.unlock()
    canvas.setPointerCapture(e.pointerId)
    if (app.mode === 'INTRO') {
      app.skip = true
      return
    }
    const [x, y] = cell(e),
      button = ui.hit(x, y)
    const p = { x: e.clientX, y: e.clientY, drag: false, action: button?.action }
    active.set(e.pointerId, p)
    if (p.action === 'stick') {
      p.bounds = button
      stick(e, button)
      return
    }
    if (active.size === 2 && app.mode !== 'FIRST_PERSON') {
      dist = span()
      for (const q of active.values()) q.drag = true
      return
    }
    if (button) {
      ui.held = p.action
      if (['whistle', 'smoke'].includes(p.action)) app.act(p.action)
    }
  })
  listen(canvas, 'pointermove', (e) => {
    const p = active.get(e.pointerId)
    if (!p) {
      if (e.pointerType === 'mouse') {
        ui.hover = ui.hit(...cell(e))?.action || ''
        canvas.style.cursor = ui.hover ? 'pointer' : 'default'
      }
      return
    }
    if (p.action === 'stick') {
      stick(e, p.bounds)
      return
    }
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (!p.drag && Math.abs(dx) + Math.abs(dy) < 4) return
    p.x = e.clientX
    p.y = e.clientY
    p.drag = true
    if (ui.panel || p.action) return
    if (active.size === 2 && app.mode !== 'FIRST_PERSON') {
      const d = span()
      if (d && dist) app.zoom = clamp((app.zoom * dist) / d, 0.48, 2.4)
      dist = d
    } else app.orbit(dx * 0.009, dy * 0.007)
  })

  function end(e) {
    const p = active.get(e.pointerId)
    if (!p) return
    active.delete(e.pointerId)
    release(p.action)
    if (e.type !== 'pointerup' || p.drag) return
    const [x, y] = cell(e)
    if (p.action) {
      if (p.action === ui.hit(x, y)?.action && !['smoke', 'whistle'].includes(p.action)) app.act(p.action)
      return
    }
    if (ui.panel === 'map') ui.pick(x, y)
    if (ui.panel) return
    const i = g.idx(x, y),
      id = g.ids[i]
    if (app.sim.montage != null) return
    if (id === 11) app.act(app.walker.near ? 'out' : 'guide')
    else if (id === 1 || id === 2) app.act('fire')
    else if (id === 9 || id === 10) app.sim.spot(id, app.world, app.t)
    else if (app.t - last < 0.4) {
      app.act('zen')
      last = -1
    } else last = app.t
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(canvas, type, end)
  listen(window, 'blur', () => {
    for (const a of held.values()) release(a)
    for (const p of active.values()) release(p.action)
    app.walker.keys.clear()
    held.clear()
    active.clear()
  })
}
export async function fullscreen(notify) {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen()
    else notify('Use Add to Home Screen for fullscreen')
  } catch {
    notify('Fullscreen unavailable here')
  }
}
