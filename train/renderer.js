import { field } from './field.js'
export const RAMP = '.,:;i1tfLCG08#@'
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a, b, t) => a + (b - a) * t
export const TAU = 2 * Math.PI
export const AXES = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
export const UP = [AXES[1], AXES[2], AXES[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const BASE = {
  iron: 0x92a6c0,
  brass: 0xffbd50,
  coal: 0x51576a,
  crimson: 0xee5139,
  silver: 0xe6f4ff,
  daylightOrange: 0xff7026,
  pullmanGreen: 0x4bb18a,
  pine: 0x4d9787,
  autumnRed: 0xef6235,
  autumnGold: 0xffae37,
  grass: 0xa6be69,
  prairieGold: 0xe0b654,
  rock: 0x898da8,
  terracotta: 0xd35e38,
  snow: 0xe5f3ff,
  water: 0x459fbe,
  sand: 0xffce91,
  wood: 0xbc8051,
  railSteel: 0xb2ccd5,
  smoke: 0xb6afbd,
  steam: 0xfff3db,
  mist: 0x87a8cb,
  ash: 0x9699a3,
  skin: 0xd89065,
  paper: 0xffeed0,
  slate: 0x6081ab,
  glass: 0x6fcccc,
}
const luminous = {
  firebox: 0xff801b,
  ember: 0xff3e14,
  headlight: 0xfff7ba,
  warmWindow: 0xffba56,
  signalRed: 0xff4530,
  signalGreen: 0x73ffac,
  moon: 0xc2deff,
  gold: 0xffbe63,
  haze: 0xff864e,
  aurora: 0x42ffc8,
  starGold: 0xffdf8f,
  ivory: 0xffeacc,
  cyan: 0x95d8db,
  plum: 0xe68aa3,
}
Object.assign(BASE, luminous)
const chars = [
  ...new Set(
    Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)).concat([
      ...'×’■□≈┌─┐│└┘├┤┬┴┼━●○◆◇★▲▼·→←↑↓█▓▒░▄▀▌▐╱╲╭╮╯╰═╦╩╬',
    ]),
  ),
]
const scratch = new Float64Array(3),
  local = new Float64Array(3),
  dir = new Float64Array(3),
  normal = new Float64Array(3)
const halfCylinder = [0, 0, 0],
  halfOrganic = [0, 0, 0]
const outlineable = new Uint8Array(128)
for (const ch of 'itfLCG08#') outlineable[ch.charCodeAt(0)] = 1
function edge(depth, ids, i, j) {
  return +(depth[j] - depth[i] > (ids[j] === ids[i] ? 0.65 : 0.04))
}
export class Grid {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.atlas = document.createElement('canvas')
    this.ink = []
    this.mats = {}
    this.tones = new Uint32Array(Object.keys(BASE).length * 256)
    this.a = new Float64Array(3)
    this.b = new Float64Array(3)
    this.resize(true)
  }
  resize(high, auto = false) {
    const { width: W, height: H } = this.canvas.getBoundingClientRect(),
      mobile = W < 680
    this.W = W
    this.H = H
    const width = Math.max(
      mobile ? (high ? 6.2 : 7.8) : high ? 4.8 : 6.2,
      W / (high ? (auto && W > 1100 ? 182 : 210) : 156),
      H / (high ? 160 : 124),
    )
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    this.cw = Math.max(5, Math.round(width * dpr))
    this.ch = Math.round(this.cw * (high ? 1.68 : 1.78))
    const { cw, ch, canvas, atlas } = this
    canvas.width = Math.max(cw, Math.round(W * dpr))
    canvas.height = Math.max(ch, Math.round(H * dpr))
    this.ctx.imageSmoothingEnabled = false
    this.cols = Math.floor(canvas.width / cw)
    this.rows = Math.floor(canvas.height / ch)
    this.f = Math.min(this.rows * 1.25, this.cols * 0.92)
    this.fx = (this.f * ch) / cw
    const pad = getComputedStyle(document.querySelector('#safe'))
    this.dx = cw / dpr
    this.dy = ch / dpr
    for (const side of ['Top', 'Right', 'Bottom', 'Left'])
      this['safe' + side] = Math.ceil(
        parseFloat(pad['padding' + side]) / (side === 'Top' || side === 'Bottom' ? this.dy : this.dx),
      )
    this.frame = this.ctx.createImageData(canvas.width, canvas.height)
    this.pixels = new Uint32Array(this.frame.data.buffer)
    atlas.width = cw * chars.length
    atlas.height = ch
    const ac = atlas.getContext('2d', { willReadFrequently: true })
    ac.font = Math.round(cw * 1.56) + 'px Consolas,"Cascadia Mono",ui-monospace,monospace'
    ac.textAlign = 'center'
    ac.textBaseline = 'middle'
    ac.fillStyle = '#fff'
    chars.forEach((c, i) => ac.fillText(c, (i + 0.5) * cw, ch * 0.51, cw))
    const data = ac.getImageData(0, 0, atlas.width, ch).data
    chars.forEach((c, j) => {
      const off = [],
        alpha = []
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const a = Math.round(data[4 * (y * atlas.width + j * cw + x) + 3] / 17)
          if (a) {
            off.push(y * canvas.width + x)
            alpha.push(a)
          }
        }
      this.ink[c.charCodeAt(0)] = { off: Uint32Array.from(off), alpha: Uint8Array.from(alpha) }
    })
    const n = this.cols * this.rows
    for (const name of ['depth', 'rx', 'ry', 'rz']) this[name] = new Float32Array(n)
    this.ids = new Uint8Array(n)
    this.glyphs = new Uint16Array(n)
    this.styles = new Uint16Array(n)
    this.camKey = ''
  }
  palette(light, region, season) {
    const { noon, dusk, night } = light
    const key = [Math.round(noon * 16), Math.round(dusk * 12), Math.round(night * 16), region, season].join(
      ':',
    )
    if (this.lightKey === key) return
    this.lightKey = key
    let j = 0
    for (const [name, rgb] of Object.entries(BASE)) {
      this.mats[name] = j * 16
      for (let l = 0; l < 16; l++) {
        const v = l / 15,
          gloss = Math.max(0, v - 0.83) ** 2 * 5
        const [r, g, b] = [16, 8, 0].map((shift, i) => {
          const base = (rgb >> shift) & 255
          if (name in luminous) return base * (0.2 + 0.8 * v)
          const tint = 1 - night * [0.42, 0.23, -0.08][i] - dusk * [-0.09, 0.09, 0.18][i]
          return Math.min(255, base * (0.25 + v * 0.99) * tint + gloss * 240 + night * [2, 4, 15][i])
        })
        for (let a = 1; a < 16; a++) {
          const k = a / 15
          this.tones[j * 256 + l * 16 + a] =
            (255 << 24) | (Math.round(b * k) << 16) | (Math.round(g * k) << 8) | Math.round(r * k)
        }
      }
      j++
    }
  }
  begin(eye, yaw, pitch, center, world) {
    this.eye = eye
    this.cy = this.rows * center
    this.light = world.light
    this.palette(world.light, world.region, world.season)
    this.depth.fill(Infinity)
    this.ids.fill(0)
    this.glyphs.fill(0)
    const key = yaw + ':' + pitch + ':' + center
    if (key === this.camKey) return
    this.camKey = key
    const a = Math.cos(yaw),
      b = Math.sin(yaw),
      s = Math.sin(pitch),
      c = Math.cos(pitch)
    this.fwd = [-b * c, -s, -a * c]
    this.up = [-b * s, c, -a * s]
    this.right = [a, 0, -b]
    for (let y = 0, i = 0; y < this.rows; y++)
      for (let x = 0; x < this.cols; x++, i++) {
        const u = (x + 0.5 - this.cols / 2) / this.fx,
          v = (this.cy - y - 0.5) / this.f
        this.rx[i] = a * u - b * (c + s * v)
        this.ry[i] = c * v - s
        this.rz[i] = -b * u - a * (c + s * v)
      }
  }
  idx(x, y) {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows ? Math.floor(y) * this.cols + Math.floor(x) : -1
  }
  write(i, t, ch, mat, l, id = 0) {
    if (i < 0 || t <= 0.025 || t >= this.depth[i]) return
    this.depth[i] = t
    this.ids[i] = id
    this.glyphs[i] = ch.charCodeAt(0)
    this.styles[i] = this.mats[mat] + clamp(Math.round(l * 15), 0, 15)
  }
  text(x, y, txt, mat = 'ivory', l = 1) {
    if (y < 0 || y >= this.rows) return
    const style = this.mats[mat] + clamp(Math.round(l * 15), 0, 15)
    for (let j = 0; j < txt.length && x + j < this.cols; j++)
      if (x + j >= 0) {
        const i = y * this.cols + x + j
        this.glyphs[i] = txt.charCodeAt(j)
        this.styles[i] = style
      }
  }
  project(x, y, z, out = scratch) {
    x -= this.eye[0]
    y -= this.eye[1]
    z -= this.eye[2]
    const f = this.fwd,
      r = this.right,
      u = this.up,
      t = (out[2] = f[0] * x + f[1] * y + f[2] * z)
    out[0] = this.cols * 0.5 + (this.fx * (r[0] * x + r[2] * z)) / t
    out[1] = this.cy - (this.f * (u[0] * x + u[1] * y + u[2] * z)) / t
    return t
  }
  point(x, y, z, ch, mat, l, id) {
    if (this.project(x, y, z) > 0.025)
      this.write(this.idx(scratch[0], scratch[1]), scratch[2], ch, mat, l, id)
  }
  seg3D(p, q, ch, mat, l, id) {
    const a = this.a,
      b = this.b
    this.project(p[0], p[1], p[2], a)
    this.project(q[0], q[1], q[2], b)
    if (a[2] < 0.04 && b[2] < 0.04) return
    if (a[2] < 0.04 || b[2] < 0.04) {
      const f = (0.04 - a[2]) / (b[2] - a[2])
      this.project(mix(p[0], q[0], f), mix(p[1], q[1], f), mix(p[2], q[2], f), a[2] < 0.04 ? a : b)
    }
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const x0 = -a[0] / (dx || 1e-9),
      x1 = (this.cols - a[0]) / (dx || 1e-9),
      y0 = -a[1] / (dy || 1e-9),
      y1 = (this.rows - a[1]) / (dy || 1e-9)
    const lo = Math.max(0, Math.min(x0, x1), Math.min(y0, y1)),
      hi = Math.min(1, Math.max(x0, x1), Math.max(y0, y1))
    if (lo > hi) return
    const n = Math.ceil((hi - lo) * Math.max(Math.abs(dx), Math.abs(dy))) || 1
    const glyph =
      ch ||
      (Math.abs(dx) > Math.abs(dy) * 2.5
        ? '─'
        : Math.abs(dy) > Math.abs(dx) * 1.3
          ? '|'
          : dx * dy > 0
            ? '\\'
            : '/')
    for (let j = 0; j <= n; j++) {
      const f = mix(lo, hi, j / n)
      this.write(this.idx(a[0] + dx * f, a[1] + dy * f), 1 / mix(1 / a[2], 1 / b[2], f), glyph, mat, l, id)
    }
  }

  box(p, h, a, m, o) {
    this.shape(0, p, h, a, m, o)
  }
  cylinder(p, r, len, a, m, o) {
    halfCylinder[0] = len
    halfCylinder[1] = halfCylinder[2] = r
    this.shape(1, p, halfCylinder, a, m, o)
  }
  wedge(p, h, a, m, slope = 0, o) {
    this.shape(2, p, h, a, m, o, slope)
  }
  oval(p, h, a, m, gloss = 0.15, id = 0, facets = false) {
    this.shape(3, p, h, a, m, { gloss, id, facets })
  }
  organic(p, a, scale, box, parts, m, id) {
    for (let i = 0; i < 3; i++) halfOrganic[i] = Math.max(-box[i], box[i + 3]) * scale
    this.shape(4, p, halfOrganic, a, m, { parts, id, scale })
  }
  // One conservative screen rectangle and one slab test shared by every primitive.
  // Local x runs along a cylinder, y is up, z points to the near rail.
  shape(type, p, h, axes, material, opts = {}, slope = 0) {
    const X = axes[0],
      Y = axes[1],
      Z = axes[2],
      ex = this.eye[0] - p[0],
      ey = this.eye[1] - p[1],
      ez = this.eye[2] - p[2]
    let x0 = this.cols,
      x1 = 0,
      y0 = this.rows,
      y1 = 0,
      front = 0
    for (let k = 0; k < 8; k++) {
      const u = k & 1 ? h[0] : -h[0],
        v = k & 2 ? h[1] : -h[1],
        w = k & 4 ? h[2] : -h[2]
      if (
        this.project(
          p[0] + X[0] * u + Y[0] * v + Z[0] * w,
          p[1] + X[1] * u + Y[1] * v + Z[1] * w,
          p[2] + X[2] * u + Y[2] * v + Z[2] * w,
        ) > 0.025
      ) {
        front++
        x0 = Math.min(x0, scratch[0])
        x1 = Math.max(x1, scratch[0])
        y0 = Math.min(y0, scratch[1])
        y1 = Math.max(y1, scratch[1])
      }
    }
    if (!front) return
    if (front < 8) {
      x0 = y0 = 0
      x1 = this.cols
      y1 = this.rows
    }
    x0 = Math.max(0, Math.floor(x0))
    x1 = Math.min(this.cols, Math.ceil(x1))
    y0 = Math.max(0, Math.floor(y0))
    y1 = Math.min(this.rows, Math.ceil(y1))
    if (x0 >= x1 || y0 >= y1) return
    for (let k = 0; k < 3; k++) local[k] = axes[k][0] * ex + axes[k][1] * ey + axes[k][2] * ez
    const ox = local[0],
      oy = local[1],
      oz = local[2],
      ix = 1 / h[0] ** 2,
      iy = 1 / h[1] ** 2,
      iz = 1 / h[2] ** 2
    const light = this.light.dir
    for (let row = y0; row < y1; row++)
      for (let col = x0, i = row * this.cols + col; col < x1; col++, i++) {
        const rx = this.rx[i],
          ry = this.ry[i],
          rz = this.rz[i]
        let t = 0.026,
          far = this.depth[i],
          axis = 0
        for (let k = 0; k < 3; k++) {
          const a = axes[k],
            d = (dir[k] = a[0] * rx + a[1] * ry + a[2] * rz)
          const inv = 1 / (d || 1e-12),
            mid = -local[k] * inv,
            range = h[k] * Math.abs(inv)
          if (mid - range > t) {
            t = mid - range
            axis = k
          }
          far = Math.min(far, mid + range)
          if (far < t) break
        }
        if (far < t) continue
        let x = ox + t * dir[0],
          y = oy + t * dir[1],
          z = oz + t * dir[2]
        let nx = axis === 0 ? Math.sign(x) : 0,
          ny = axis === 1 ? Math.sign(y) : 0,
          nz = axis === 2 ? Math.sign(z) : 0
        if (type === 1 || type === 3) {
          const q = type === 3 ? ix : 0
          const A = dir[0] ** 2 * q + dir[1] ** 2 * iy + dir[2] ** 2 * iz,
            B = ox * dir[0] * q + oy * dir[1] * iy + oz * dir[2] * iz,
            C = ox * ox * q + oy * oy * iy + oz * oz * iz - 1
          const D = B * B - A * C
          if (D < 0) continue
          const root = Math.sqrt(D),
            enter = (-B - root) / (A || 1e-12)
          if (A < 1e-12 ? C > 0 : t > (-B + root) / A) continue
          if (enter > t - 1e-6 || type === 3) {
            t = Math.max(t, enter)
            if (t > far) continue
            x = ox + t * dir[0]
            y = oy + t * dir[1]
            z = oz + t * dir[2]
            nx = x * q
            ny = y * iy
            nz = z * iz
            axis = type === 1 ? 1 : 3
            if (opts.facets && y > 0.61 * h[1]) {
              if (dir[1] >= 0) continue
              t = (0.61 * h[1] - oy) / dir[1]
              if (t > far || t > (-B + root) / A) continue
              nx = nz = 0
              ny = 1
            }
          }
        } else if (type === 5) {
          // Truncated to the slab, the cone has its apex at y=h and foot at -h.
          const v = h[1] - oy,
            taper = iy * 0.25
          const A = dir[0] ** 2 * ix + dir[2] ** 2 * iz - dir[1] ** 2 * taper
          const B = ox * dir[0] * ix + oz * dir[2] * iz + v * dir[1] * taper
          const C = ox * ox * ix + oz * oz * iz - v * v * taper
          if ((A * t + 2 * B) * t + C > 0) {
            const D = B * B - A * C
            if (D < 0) continue
            const hit = Math.abs(A) < 1e-10 ? -C / (2 * B) : (-B - Math.sqrt(D)) / A
            if (!(hit >= t && hit <= far)) continue
            t = hit
            x = ox + t * dir[0]
            y = oy + t * dir[1]
            z = oz + t * dir[2]
            nx = x * ix
            ny = (h[1] - y) * taper
            nz = z * iz
          }
        } else if (type === 2) {
          const side = slope < 0 ? -1 : 1,
            k = Math.abs(slope) === 2 ? 2 : 0
          const cut = y / h[1] + (side * (k === 0 ? x : z)) / h[k]
          if (cut > 0) {
            const rate = dir[1] / h[1] + (side * dir[k]) / h[k]
            if (rate >= 0) continue
            t -= cut / rate
            if (t > far) continue
            nx = k === 0 ? side / h[0] : 0
            ny = 1 / h[1]
            nz = k === 2 ? side / h[2] : 0
            axis = 1
            x = ox + t * dir[0]
            y = oy + t * dir[1]
            z = oz + t * dir[2]
          }
        } else if (type === 4) {
          const parts = opts.parts,
            k = 1 / opts.scale,
            step = opts.scale / Math.sqrt(dot(dir, dir))
          let hit = false
          for (let j = 0; j < 48 && t <= far; j++) {
            x = (ox + t * dir[0]) * k
            y = (oy + t * dir[1]) * k
            z = (oz + t * dir[2]) * k
            const dist = field(parts, x, y, z)
            if (dist < 0.009) {
              hit = true
              break
            }
            t += dist * step
          }
          if (!hit) continue
          const e = 0.014
          nx = field(parts, x + e, y, z) - field(parts, x - e, y, z)
          ny = field(parts, x, y + e, z) - field(parts, x, y - e, z)
          nz = field(parts, x, y, z + e) - field(parts, x, y, z - e)
        }
        const scale = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz || 1)
        for (let k = 0; k < 3; k++) normal[k] = (nx * X[k] + ny * Y[k] + nz * Z[k]) * scale
        const diffuse = Math.max(0, dot(normal, light))
        const view = clamp(-(normal[0] * rx + normal[1] * ry + normal[2] * rz))
        let l =
          opts.light ??
          clamp(
            0.32 +
              0.4 * diffuse +
              0.14 * view +
              0.12 * normal[1] +
              (1 - view) ** 3 * 0.3 +
              (opts.gloss ?? 0.15) *
                Math.max(0, 2 * diffuse * view + light[0] * rx + light[1] * ry + light[2] * rz) ** 12,
          )
        let mat = material,
          ch = opts.ch
        if (type === 5) {
          const k = (i * 73 + row * 115) % 97
          ch = ny <= 0 ? ':' : k < 23 ? (nx > 0 ? '\\' : '/') : k < 44 ? '^' : k < 70 ? 't' : 'f'
          if (opts.frost && ny > 0 && k > 35) mat = 'snow'
          l *= 0.68 + k * 0.0039
        }
        if (opts.pattern) {
          const detail = opts.pattern(axis, axis === 0 ? z : x, axis === 1 ? z : y, normal, x, y, z)
          if (detail === false) continue
          if (detail) {
            mat = detail.mat || mat
            ch = detail.ch || ch
            l = detail.light ?? l
          }
        }
        this.write(i, t, ch || RAMP[Math.round(clamp(l) * 14)], mat, l, opts.id || 0)
      }
  }
  outline() {
    const { cols, rows, depth, ids, styles, glyphs } = this
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1, i = y * cols + 1; x < cols - 1; x++, i++) {
        const id = ids[i]
        if (!id || id === 8) continue
        const dx = edge(depth, ids, i, i + 1) - edge(depth, ids, i, i - 1),
          dy = edge(depth, ids, i, i + cols) - edge(depth, ids, i, i - cols)
        if (!dx && !dy) continue
        const tone = styles[i] & 15
        styles[i] += Math.min(15 - tone, id === 2 ? 3 : 2)
        if (tone < 12 && outlineable[glyphs[i]] && id !== 2)
          glyphs[i] = (dx && dy ? (dx === dy ? '/' : '\\') : dx ? '|' : dy > 0 ? '_' : '-').charCodeAt(0)
      }
  }
  flush() {
    const { pixels, cw, tones, ink, styles, glyphs } = this,
      stride = this.ch * this.canvas.width
    pixels.fill(0xff000000)
    for (let r = 0, i = 0; r < this.rows; r++)
      for (let c = 0, base = r * stride; c < this.cols; c++, i++, base += cw) {
        const glyph = ink[glyphs[i]]
        if (!glyph) continue
        const off = glyph.off,
          alpha = glyph.alpha,
          s = styles[i] * 16
        for (let p = 0; p < off.length; p++) pixels[base + off[p]] = tones[s + alpha[p]]
      }
    this.ctx.putImageData(this.frame, 0, 0)
  }
}
