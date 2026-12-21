const chimes = [
  [151],
  [196, 233, 294],
  [181, 228, 271, 342, 406],
  [165, 208, 247, 294, 330, 415],
  [311, 370, 415, 494, 622],
]
export class TrainAudio {
  constructor() {
    this.voices = 0
    this.held = []
    this.lastClack = 0
    this.chord = 0
    this.ambient = 0
  }
  unlock(s) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    if (!this.ctx) {
      const c = (this.ctx = new AC()),
        lim = c.createDynamicsCompressor()
      lim.threshold.value = -16
      lim.ratio.value = 5
      lim.connect(c.destination)
      this.master = c.createGain()
      this.master.connect(lim)
      this.music = c.createGain()
      this.music.connect(this.master)
      const noise = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate))
      const data = noise.getChannelData(0)
      let pink = 0
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1
        pink = pink * 0.95 + white * 0.05
        data[i] = pink * 1.45 + white * 0.46
      }
      this.echo = c.createDelay(2)
      this.feedback = c.createGain()
      this.echo.connect(this.feedback)
      this.feedback.connect(this.echo)
      this.feedback.connect(this.master)
      this.master.gain.value = 0
      this.music.gain.value = 0
      this.sync(s)
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }
  sync(s) {
    if (!this.ctx) return
    this.master.gain.setTargetAtTime(s.sound ? 0.64 : 0, this.ctx.currentTime, 0.02)
    this.music.gain.setTargetAtTime(s.music ? 0.36 : 0, this.ctx.currentTime, 0.05)
  }
  voice(
    freq,
    duration,
    gain,
    type = 'sine',
    delay = 0,
    bus = this.master,
    attack = 0.012,
    echo = false,
    hold = false,
  ) {
    const c = this.ctx
    if (!c || c.state === 'closed' || this.voices >= 48) return
    const start = c.currentTime + delay
    const env = c.createGain()
    let source
    if (['lowpass', 'highpass', 'bandpass'].includes(type)) {
      source = c.createBufferSource()
      source.buffer = this.noise
      source.loop = true
      const filter = c.createBiquadFilter()
      filter.type = type
      filter.frequency.value = freq
      filter.Q.value = 1.3
      source.connect(filter)
      filter.connect(env)
    } else {
      source = c.createOscillator()
      source.type = type
      source.frequency.value = freq
      source.connect(env)
    }
    env.connect(bus)
    if (echo) env.connect(this.echo)
    const v = env.gain
    v.setValueAtTime(0.00001, start)
    v.linearRampToValueAtTime(gain, start + attack)
    source.start(start)
    if (!hold) {
      v.exponentialRampToValueAtTime(0.00001, start + duration)
      source.stop(start + duration + 0.03)
    } else this.held.push({ source, v })
    this.voices++
    source.onended = () => {
      if (c === this.ctx) this.voices--
      env.disconnect()
      source.disconnect()
    }
    return source
  }
  whistle(id, w, seconds = 0, delay = 0) {
    if (!this.ctx) return
    const long = w.inside || w.region === 3 || w.region === 4
    const now = this.ctx.currentTime
    this.echo.delayTime.setTargetAtTime(long ? 0.38 : 0.16, now, 0.08)
    this.feedback.gain.setTargetAtTime(long ? 0.49 : 0.14, now, 0.06)
    if (!seconds && !w.inside)
      for (let i = 0; i < 3; i++) {
        const chirp = this.voice(2050 + i * 140, 0.12, 0.014, 'sine', 0.25 + i * 0.16)
        if (chirp) chirp.frequency.exponentialRampToValueAtTime(3000, now + 0.35 + i * 0.16)
      }
    for (const f of chimes[id]) {
      const src = this.voice(
        f,
        seconds,
        0.13 / Math.sqrt(chimes[id].length),
        'triangle',
        delay,
        this.master,
        0.07,
        true,
        !seconds,
      )
      src?.frequency.setValueAtTime(f * 0.971, now + delay)
      src?.frequency.linearRampToValueAtTime(f, now + delay + 0.09)
    }
    this.voice(1500, seconds, 0.055, 'bandpass', delay, this.master, 0.04, true, !seconds)
  }
  release() {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    for (const { source, v } of this.held) {
      v.cancelScheduledValues(now)
      v.setTargetAtTime(0, now, 0.063)
      source.stop(now + 0.36)
    }
    this.held = []
  }
  bell() {
    const carrier = this.voice(822, 1.82, 0.12)
    if (carrier) {
      const mod = this.ctx.createOscillator(),
        depth = this.ctx.createGain()
      mod.frequency.value = 1230
      depth.gain.value = 285
      mod.connect(depth)
      depth.connect(carrier.frequency)
      mod.start()
      mod.stop(this.ctx.currentTime + 0.5)
    }
    this.voice(1324, 0.84, 0.054)
  }
  hiss() {
    this.voice(2800, 1.3, 0.22, 'highpass')
  }
  inhale() {
    for (let j = 0; j < 9; j++) this.voice(5300 + Math.random() * 1600, 0.053, 0.026, 'bandpass', j * 0.08)
  }
  breath() {
    this.voice(620, 1.6, 0.15, 'lowpass', 0, this.master, 0.21)
  }

  update(w, s, t, last, angle, dist, boost) {
    if (!this.ctx || !s.sound) return
    if (Math.floor((last * 2) / Math.PI) !== Math.floor((angle * 2) / Math.PI)) {
      this.voice(720, 0.19, 0.13, 'bandpass')
      this.voice(82 - w.grade * 600 - (boost ? 12 : 0), 0.12, 0.094)
    }
    const joint = Math.floor(dist / 5)
    if (joint !== this.lastClack) {
      this.lastClack = joint
      for (const d of [0, 0.062 + 0.003 * s.cars.length])
        this.voice(1850, 0.095, 0.14, 'bandpass', d, this.master, 0.002, w.inside)
      if (w.onDeck) this.voice(95, 0.32, 0.18, 'lowpass')
    }
    if (t >= this.ambient) {
      this.ambient = t + 1.55
      const rain = w.weather === 'Rain' || w.weather === 'Thunder',
        coast = w.region === 0 || w.region === 6
      this.voice(
        rain ? 4800 : coast ? 610 : w.season === 3 ? 1050 : 380,
        3.6,
        rain ? 0.08 : 0.12,
        rain ? 'highpass' : 'bandpass',
        0,
        this.master,
        1.28,
      )
      if (w.light.night > 0.5) for (let j = 0; j < 3; j++) this.voice(3720, 0.092, 0.012, 'sine', j * 0.13)
      if (w.weather === 'Thunder' && Math.floor(t) % 17 < 2) this.voice(93, 2, 0.5, 'lowpass')
    }
    if (s.music && t >= this.chord) {
      this.chord = t + 4.5
      const root = (w.light.night > 0.5 ? 110 : 130.8) * [1, 1.333, 1.122, 0.89][Math.floor(t / 4.5) % 4]
      for (const k of [1, 1.5, 2, 2.51, 3.75]) {
        this.voice(root * k, 6, 0.09, 'triangle', 0.04 * k, this.music, 0.24)
        this.voice(root * k + 1.4, 5, 0.07, 'sine', 0.04 * k, this.music, 0.1)
      }
    }
  }
  close() {
    this.release()
    this.ctx?.close().catch(() => {})
    this.ctx = null
    this.voices = 0
  }
}
