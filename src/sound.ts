// All sound is synthesised locally. No device permission or audio downloads.
export class Sound {
  private ctx?: AudioContext
  private out?: GainNode
  private motor?: OscillatorNode
  private motorLevel?: GainNode
  muted = false
  private next = 0
  enable() {
    if (!window.AudioContext) return
    if (this.ctx) {
      void this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext())
    const out = (this.out = c.createGain())
    out.connect(c.destination)
    out.gain.value = this.muted ? 0 : 0.32
    const sea = c.createBuffer(1, c.sampleRate * 4, c.sampleRate),
      d = sea.getChannelData(0)
    let color = 0
    for (let i = 0; i < d.length; i++) {
      color = 0.984 * color + 0.016 * (Math.random() * 2 - 1)
      d[i] = color * (0.35 + 0.28 * Math.sin((2 * Math.PI * i) / d.length))
    }
    const surf = c.createBufferSource()
    surf.buffer = sea
    surf.loop = true
    surf.connect(out)
    surf.start()
    this.motor = c.createOscillator()
    this.motorLevel = c.createGain()
    this.motorLevel.gain.value = 0
    this.motor.type = 'triangle'
    this.motor.connect(this.motorLevel)
    this.motorLevel.connect(out)
    this.motor.start()
  }
  toggle() {
    this.muted = !this.muted
    if (this.out) this.out.gain.value = this.muted ? 0 : 0.32
  }
  private note(hz: number, delay = 0, duration = 1.2, volume = 0.14) {
    const c = this.ctx
    if (!c || !this.out) return
    const a = c.createOscillator(),
      g = c.createGain(),
      at = c.currentTime + delay
    a.type = 'triangle'
    a.frequency.value = hz
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(volume, at + 0.018)
    g.gain.exponentialRampToValueAtTime(0.00001, at + duration)
    a.connect(g)
    g.connect(this.out)
    a.start(at)
    a.stop(at + duration)
  }
  chime() {
    ;[293.66, 440, 554.37, 659.25].forEach((f, i) => this.note(f, i * 0.14, 2))
  }
  horn() {
    this.note(220, 0, 0.85, 0.32)
    this.note(293.66, 0.03, 0.85, 0.24)
  }
  update(driving: boolean, speed: number) {
    if (!this.ctx || !this.motor || !this.motorLevel) return
    const t = this.ctx.currentTime
    this.motor.frequency.setTargetAtTime(44 + Math.abs(speed) * 3.5, t, 0.1)
    this.motorLevel.gain.setTargetAtTime(driving ? 0.12 : 0, t, 0.05)
    if (t > this.next) {
      this.next = t + 16
      ;[220, 329.63, 349.23, 415.3, 329.63, 293.66, 220].forEach((f, i) => this.note(f, i * 0.54, 2, 0.054))
    }
  }
}
