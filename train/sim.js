import { engines } from './progression.js'
import { route, nextStop, direction, places, stations, landmarks } from './continent.js'
import { clamp } from './renderer.js'

export const notches = ['Stop', 'Scenic', 'Cruise', 'Express']
export const offset = (s) => s.legs * 3000 + (s.legs % 2 ? 3000 - s.miles : s.miles)
function visit(s) {
  const id = s.miles / 75
  if (!s.visited.includes(id)) s.visited.push(id)
}
export function canWalk(s) {
  return s.speed === 0 && !!places[s.miles / 75]
}
export function jump(s, mile) {
  if (!places[mile / 75]) return false
  // Reverse at the buffer stop, never dispatch an arrival for a jump.
  if ((mile === 3000 && direction(s) > 0) || (mile === 0 && direction(s) < 0)) s.legs++
  Object.assign(s, {
    miles: mile,
    speed: 0,
    dwell: 0,
    notch: 0,
    planned: null,
    contract: null,
    skipped: true,
  })
  visit(s)
  return true
}
export function postcard(s, note, w = route(s)) {
  s.cards.unshift({
    note,
    region: w.region,
    season: w.season,
    mile: Math.round(s.miles),
    weather: w.weather,
    hour: Math.floor(s.hour),
  })
  s.cards.length = Math.min(s.cards.length, 100)
}
export function contract(s) {
  const car = [2, 8, 6, 7][Math.floor(nextStop(s) / 150) % 4]
  return { car, to: nextStop(s) }
}
export function reward(car) {
  return car === 2 ? 175 : 300
}
function advanceClock(s, dt) {
  if (s.skySpeed === 2) {
    const d = new Date(),
      local = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
    if (local < 1 && s.hour > 23) s.day++
    s.hour = local
    return
  }
  const h = s.hour + dt * [1 / 120, 1 / 12, 1 / 3600, 0][s.skySpeed]
  s.day += Math.floor(h / 24)
  s.hour = h % 24
}
function arrive(s, w, events) {
  const station = stations[Math.round(s.miles / 150)]
  const terminus = s.miles === 0 || s.miles === 3000
  let tip = s.cars.includes(2) ? 35 : 0
  if (s.contract?.to === s.miles) {
    tip += reward(s.contract.car)
    s.contract = null
  }
  if (!s.notch || s.stops || s.speed < 22 || terminus) {
    tip += s.cars.includes(4) ? 120 : 60
    s.coal = s.water = 100
    s.dwell = 7 - s.levels[3]
    s.speed = 0
  }
  s.cash += tip
  postcard(s, station.name, w)
  const completed = terminus && !s.skipped
  if (terminus) {
    s.legs++
    s.skipped = false
  }
  if (completed) s.heritage++
  events?.('station', station.name + ' +$' + tip + (completed ? '  Heritage bonus +10%' : ''))
}
export function advance(s, dt, w, events, stoked = false) {
  advanceClock(s, dt)
  if (s.dwell > 0) {
    s.dwell = Math.max(0, s.dwell - dt)
    return 0
  }
  const engine = engines[s.engine]
  const hill = (w.grade * 380) / (1 + s.levels[0] * 0.3 + s.engine * 0.15)
  const power = stoked ? 1.17 : 0.93 + s.pressure * 0.001
  const cruise = [0, 15, 45, engine[6] + s.levels[0] * 6][s.notch]
  const target = cruise ? Math.max(cruise * 0.6, cruise * power - hill) : 0
  const a = target < s.speed ? 14 + s.levels[3] * 3 : 5 + s.levels[2]
  const speed = s.speed
  s.speed += clamp(target - speed, -dt * a, dt * a)
  s.pressure = clamp(s.pressure + ((stoked ? 100 : 74 - hill) - s.pressure) * Math.min(1, dt * 0.15), 0, 100)
  if (s.speed === 0 && speed === 0) return 0
  const dir = direction(s),
    next = nextStop(s, s.views || s.planned != null ? 75 : 150)
  const step = Math.min(Math.abs(s.miles - next), ((speed + s.speed) * 0.5 * dt) / 1200)
  const night = s.hour >= 18 || s.hour < 6
  let fare = 1.5 + (s.cars.includes(1) ? 1 : 0) + (s.cars.includes(5) && s.notch === 1 ? 2 : 0)
  if (s.cars.includes(3) && night) fare *= 2
  if (s.cars.includes(9)) fare *= 1 + s.cars.length * 0.04
  s.cash +=
    fare *
    step *
    (stoked ? 1.6 : 1) *
    (s.calm > 0 && s.notch === 1 ? 1.2 : 1) *
    (1 + s.heritage * 0.1) *
    (1 + s.levels[1] * 0.025)
  s.calm = Math.max(0, s.calm - step)
  s.coal = Math.max(0, s.coal - step * 0.37)
  s.water = Math.max(0, s.water - step * 0.49)
  s.paidMiles += step
  s.miles += dir * step
  if (Math.abs(s.miles - next) < 1e-8) {
    s.miles = next
    const requested = s.planned === next
    if (requested) {
      s.notch = 0
      s.planned = null
    }
    if (next % 150 === 0) {
      visit(s)
      arrive(s, w, events)
    } else {
      visit(s)
      s.speed = 0
      s.dwell = 10
      const name = places[next / 75].name
      postcard(s, name, w)
      events?.('station', name)
    }
  }
  return step * 160
}

export function offline(s, elapsed) {
  if (!Number.isFinite(elapsed) || elapsed < 60 || !s.notch) return null
  const seconds = Math.min(elapsed, (4 + s.levels[4] * 5) * 3600)
  const start = s.paidMiles,
    before = s.cash
  // Headless dispatch: run the same stop and revenue rules in bounded chunks.
  for (let left = seconds; left > 0; left -= 5) advance(s, Math.min(5, left), route(s))
  return { hours: seconds / 3600, miles: s.paidMiles - start, cash: s.cash - before }
}
const pool = (n) => Array.from({ length: n }, () => ({ age: 99, life: 0 }))
export class Simulation {
  constructor(s, sound, notify) {
    this.s = s
    this.sound = sound
    this.notify = notify
    this.angle =
      this.stoke =
      this.drag =
      this.drags =
      this.cool =
      this.distance =
      this.exhale =
      this.smokeClock =
      this.whistling =
        0
    this.smoke = pool(110)
    this.birds = pool(21)
    this.sparks = pool(30)
    this.whistleAge = 99
    this.montage = null
    this.starAt = -1
    this.crossing = -1
    this.sighting = -1
  }
  fire() {
    if (this.stoke > 6) return
    this.stoke = 12 + this.s.levels[1] * 4
    this.s.pressure = 100
    this.s.coal = Math.max(0, this.s.coal - 1)
    this.sound.hiss()
    this.notify('Fresh coal  +60% fares')
  }
  whistle(down, w) {
    if (!down) {
      this.whistling = false
      this.sound.release()
      return
    }
    if (this.whistling) return
    this.whistleAge = 0
    this.whistling = true
    this.sound.whistle(this.s.whistle, w)
    const crossing = Math.round((this.s.miles - 6) / 15)
    const key = this.s.legs * 1000 + crossing
    if (Math.abs(crossing * 15 + 6 - this.s.miles) < 0.44 && key !== this.crossing) {
      this.s.cash += 28
      this.crossing = key
      this.notify('Crossing clear  +$28')
    }
    for (let j = 0; j < (this.s.reduced ? 3 : 12); j++)
      Object.assign(this.birds[j], {
        age: 0,
        life: 5,
        x: (Math.abs(w.depot) < 23 ? w.depot + 5 : Math.round(w.pos / 20) * 20 - w.pos) + j * 0.31,
        y: 5.4 + Math.random() * 0.65,
        z: -5 + Math.random() * 0.7,
      })
  }

  spot(id, w, t) {
    const key = this.s.legs * 10000 + Math.round(this.s.miles / 2)
    if (id === 10 ? this.starAt > t : this.sighting === key) return
    if (id === 10) this.starAt = t + 2
    else this.sighting = key
    this.s.cash += 40
    const name = id === 10 ? 'Shooting star' : landmarks[w.region]
    postcard(this.s, name, w)
    this.notify(name + '  +$40')
    this.sound.bell()
  }
  inhale() {
    if (this.montage != null || this.drag > 0 || this.cool > 0) return
    this.drag = 0.1
    this.sound.inhale()
  }
  breathe() {
    if (!this.drag) return
    this.drag = 0
    this.exhale = 1.9
    this.cool = 0.7
    this.sound.breath()
    if (++this.drags >= 6) this.montage = 0
  }
  update(dt, w, riding, t) {
    const s = this.s
    this.whistleAge += dt
    if (this.montage != null && this.montage < 1) {
      this.montage = Math.min(1, this.montage + dt / (s.reduced ? 9 : 6))
      if (this.montage === 1) {
        s.hour = 21
        s.calm = 30
        const id = s.miles / 75
        if (!s.completed.includes(id)) s.completed.push(id)
        postcard(s, 'Sunset · ' + places[id].name, route(s))
        this.event?.('stamp', 'Conductor’s Calm · +20% scenic fares')
      }
    }
    const old = s.speed
    if (riding) {
      const dx = advance(s, dt, w, this.event, this.stoke > 0)
      this.distance += dx
      const angle = this.angle
      this.angle += dx / engines[s.engine][5]
      this.sound.update(w, s, t, angle, this.angle, this.distance, this.stoke)
      if (old > 1 && s.speed < 1) this.sound.hiss()
    }
    this.stoke = Math.max(0, this.stoke - dt)
    this.cool = Math.max(0, this.cool - dt)
    this.exhale = Math.max(0, this.exhale - dt)
    if (this.drag > 0) {
      this.drag += dt
      if (this.drag > 2.7) this.breathe()
    }
    const speed = (riding ? s.speed : 0) / 7.5
    this.smokeClock -= dt
    if (this.smokeClock <= 0) {
      this.smokeClock = (s.reduced ? 0.22 : 0.086) / (1 + speed * 0.1)
      const p = this.smoke.find((p) => p.age > p.life)
      if (p) Object.assign(p, { age: 0, life: 3.8, x: 0, y: 0, z: 0, drift: Math.random() - 0.5 })
    }
    for (const p of this.smoke)
      if (p.age <= p.life) {
        p.age += dt
        p.x -= (speed + 0.55 + p.drift) * dt
        p.y += dt * (1.8 + p.drift)
        p.z += dt * (p.drift + 0.36 * Math.cos(t))
      }
    for (const p of this.birds)
      if (p.age <= p.life) {
        p.age += dt
        p.y += dt * 1.7
        p.x -= dt * (speed + 1)
        p.z += dt * 1.5
      }
    for (const p of this.sparks) {
      if (p.age > p.life) {
        if (!s.reduced && Math.random() < 0.04)
          Object.assign(p, {
            age: 0,
            life: 1 + Math.random(),
            x: Math.random() * 16 - 8,
            y: Math.random() * 3,
            z: Math.random() * 6 - 3,
          })
      } else {
        p.age += dt
        p.y += dt * 0.5
        p.x -= speed * dt
      }
    }
  }
}
