import { clamp, mix } from './renderer.js'
import { apron, seat } from './depot.js'
const ease = (u) => u * u * (3 - 2 * u)
const angle = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u
export class Walker {
  constructor() {
    this.keys = new Set()
    this.reset()
  }
  reset() {
    this.keys.clear()
    Object.assign(this, {
      x: 1,
      z: 6,
      vx: 0,
      vz: 0,
      stickX: 0,
      stickY: 0,
      bob: 0,
      step: 0,
      look: 0.21,
      tilt: 0.01,
      height: 1.88,
      seated: false,
      guide: null,
    })
  }
  get near() {
    return Math.hypot(seat.x - this.x, seat.z - this.z) < 1.9
  }
  guideTo(sit) {
    const { x, z, look, tilt, height } = this
    this.guide = {
      x,
      z,
      look,
      tilt,
      height,
      sit,
      elapsed: 0,
      duration: sit ? 0.85 : Math.max(0.62, Math.hypot(seat.x - x, seat.z - z) / 4.7),
    }
    this.vx = this.vz = this.bob = 0
  }
  turn(x, y) {
    if (this.guide) return
    this.look -= x
    this.tilt = clamp(this.tilt + y, -1.28, 1.2)
  }
  tick(dt, reduced, sim) {
    const path = this.guide
    if (path) {
      const f = clamp((path.elapsed += dt) / (reduced ? 0.22 : path.duration)),
        u = ease(f)
      this.x = mix(path.x, seat.x, u)
      this.z = mix(path.z, seat.z - 0.41, u)
      const face = Math.atan2(path.x - seat.x, path.z - seat.z)
      this.look =
        path.sit || reduced
          ? angle(path.look, 0.51, u)
          : angle(angle(path.look, face, ease(clamp(f * 3))), 0.51, ease(clamp(f * 2.7 - 1.7)))
      this.tilt = mix(path.tilt, -0.094, u)
      this.height = mix(path.height, path.sit ? 1.32 : 1.88, u)
      if (f === 1) {
        this.guide = null
        this.seated = path.sit
      }
      return
    }
    if (sim.montage != null) {
      this.look = angle(this.look, 0.51, dt * 4)
      this.tilt = mix(this.tilt, -0.139, dt * 4)
      return
    }
    const has = (k) => +this.keys.has(k)
    this.turn(
      (has('ArrowRight') - has('ArrowLeft')) * dt * 1.7,
      (has('ArrowDown') - has('ArrowUp')) * dt * 1.2,
    )
    if (this.seated) return
    const f = has('w') - has('s') - this.stickY,
      r = has('d') - has('a') + this.stickX
    const speed = 4.8 / Math.max(1, Math.hypot(r, f))
    const a = Math.cos(this.look),
      b = Math.sin(this.look)
    this.vx = mix(this.vx, (r * a - f * b) * speed, dt * 11)
    this.vz = mix(this.vz, (-r * b - f * a) * speed, dt * 11)
    const x = clamp(this.x + dt * this.vx, apron.left, apron.right),
      z = clamp(this.z + dt * this.vz, apron.near, apron.far)
    const dist = Math.hypot(x - this.x, z - this.z)
    this.step += dist * 2.5
    this.bob = reduced ? 0 : (0.008 * Math.sin(this.step) * dist) / dt
    this.height = mix(this.height, 1.88, dt * 9)
    this.x = x
    this.z = z
  }
}
