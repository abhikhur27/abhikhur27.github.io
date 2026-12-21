export const engines = [
  ['4-4-0 American', 0, 2, 2, 0, 0.87, 75],
  ['2-8-0 Consolidation', 300, 1, 4, 0, 0.72, 78],
  ['4-6-2 Pacific', 650, 2, 3, 1, 0.94, 92],
  ['4-6-4 Hudson', 1200, 2, 3, 2, 0.98, 105],
  ['4-8-4 Northern', 2200, 2, 4, 2, 0.9, 115],
  ['4-8-8-4 Big Boy', 3800, 2, 8, 2, 0.79, 125],
]
export const parts = {
  engine: engines.map((e) => e[0]),
  stack: ['Diamond', 'Shotgun', 'Balloon', 'Twin exhaust'],
  pilot: ['Slatted wood', 'Iron tubes', 'Snowplow'],
  lamp: ['Oil lantern', 'Carbide', 'Dual Mars', 'Markers'],
  whistle: ['Steamboat', 'Freight 3', 'Southern 5', 'Hancock 6', 'Nathan AirChime'],
  paint: ['Midnight', 'Santa Fe', 'Daylight', 'Pullman', 'Hudson slate', 'Empire Builder'],
}
export const cars = [
  'Coal Tender',
  'Coach',
  'RPO Mail',
  'Sleeper',
  'Dining',
  'Vista Dome',
  'Boxcar',
  'Tanker',
  'Lumber',
  'Caboose',
]
export const prices = [0, 0, 120, 200, 230, 320, 130, 190, 150, 100]
export const tools = ['Superheater', 'Stoker', 'Valve gear', 'Air brakes', 'Tender capacity']
export const seasons = ['Spring', 'Summer', 'Autumn', 'Winter']
export const times = ['Normal', 'Fast', 'Real-time', 'Paused']
export const KEY = 'abhi.train.v1'
export function fresh() {
  return {
    version: 1,
    miles: 0,
    legs: 0,
    paidMiles: 0,
    visited: [0],
    completed: [],
    planned: null,
    heritage: 0,
    skipped: false,
    cash: 400,
    speed: 0,
    notch: 2,
    hour: 18.4,
    pressure: 70,
    day: 0,
    coal: 100,
    water: 100,
    engine: 0,
    stack: 0,
    pilot: 0,
    lamp: 0,
    whistle: 1,
    paint: 0,
    cars: [0, 1],
    owned: [0, 1],
    engines: [0],
    levels: [0, 0, 0, 0, 0],
    cards: [],
    contract: null,
    stops: true,
    views: false,
    dwell: 0,
    calm: 0,
    sound: true,
    music: false,
    density: 0,
    seasonMode: 0,
    skySpeed: 0,
    reduced: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    savedAt: 0,
  }
}
const integer = (x, max) => Number.isInteger(x) && x >= 0 && x <= max
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || ![0, 1].includes(raw.version)) return null
  const s = fresh()
  if (raw.version === 0) raw = { ...raw, cash: raw.fares ?? raw.cash }
  for (const [k, max] of Object.entries({
    miles: 3000,
    paidMiles: 1e12,
    cash: 1e12,
    speed: 200,
    pressure: 100,
    hour: 24,
    day: 1e6,
    coal: 100,
    water: 100,
    dwell: 30,
    calm: 30,
    savedAt: Date.now(),
  }))
    if (Number.isFinite(raw[k]) && raw[k] >= 0 && raw[k] <= max) s[k] = raw[k]
  for (const [k, max] of Object.entries({
    legs: 1e6,
    heritage: 1e6,
    notch: 3,
    seasonMode: 4,
    skySpeed: 3,
    density: 2,
    ...Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.length - 1])),
  }))
    if (integer(raw[k], max)) s[k] = raw[k]
  for (const k of ['sound', 'music', 'reduced', 'stops', 'views', 'skipped'])
    if (typeof raw[k] === 'boolean') s[k] = raw[k]
  const list = (k, n) => (Array.isArray(raw[k]) ? raw[k].filter((v) => integer(v, n)) : [])
  s.engines = [...new Set([0, ...list('engines', 5)])]
  if (!s.engines.includes(s.engine)) s.engine = 0
  s.owned = [...new Set([0, 1, ...list('owned', 9)])]
  if (Array.isArray(raw.cars)) s.cars = [...new Set(list('cars', 9).filter((c) => s.owned.includes(c)))]
  if (Array.isArray(raw.levels))
    s.levels = s.levels.map((v, i) => (integer(raw.levels[i], 4) ? raw.levels[i] : v))
  s.cards = Array.isArray(raw.cards)
    ? raw.cards
        .filter(
          (c) =>
            c &&
            integer(c.region, 6) &&
            integer(c.season, 3) &&
            integer(c.mile, 3000) &&
            integer(c.hour, 23) &&
            typeof c.note === 'string' &&
            c.note.length <= 64 &&
            typeof c.weather === 'string' &&
            c.weather.length < 20,
        )
        .slice(0, 100)
    : []
  s.visited = [...new Set([0, ...list('visited', 40)])]
  s.completed = [...new Set(list('completed', 40))]
  if (
    integer(raw.planned, 3000) &&
    raw.planned % 75 === 0 &&
    (raw.planned - s.miles) * (s.legs % 2 ? -1 : 1) > 0
  )
    s.planned = raw.planned
  const job = raw.contract
  if (
    job &&
    integer(job.to, 3000) &&
    job.to % 150 === 0 &&
    [2, 6, 7, 8].includes(job.car) &&
    s.cars.includes(job.car)
  )
    s.contract = { to: job.to, car: job.car }
  return s
}

export function load() {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY)))
  } catch {
    return null
  }
}
export function save(s) {
  try {
    s.savedAt = Date.now()
    localStorage.setItem(KEY, JSON.stringify(s))
    return true
  } catch {
    return false
  }
}
export function equip(s, kind, id) {
  const collection = kind === 'engine' ? s.engines : s.owned
  const price =
    kind === 'level'
      ? 100 * (1 + s.levels[id]) ** 2
      : collection.includes(id)
        ? 0
        : kind === 'engine'
          ? engines[id][1]
          : prices[id]
  if (kind === 'level' && s.levels[id] === 4) return 'Fully upgraded'
  if (price > s.cash) return 'Need $' + Math.ceil(price - s.cash) + ' more'
  if (kind === 'car' && s.contract?.car === id) return 'Deliver your contract first'
  s.cash -= price
  if (kind === 'level') s.levels[id]++
  else {
    if (!collection.includes(id)) collection.push(id)
    if (kind === 'engine') s.engine = id
    else if (s.cars.includes(id)) s.cars.splice(s.cars.indexOf(id), 1)
    else s.cars.push(id)
  }
  return kind === 'level'
    ? 'Upgrade fitted'
    : kind === 'engine'
      ? engines[id][0]
      : cars[id] + (s.cars.includes(id) ? ' coupled' : ' detached')
}
