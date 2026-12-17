import './style.css'
import { makeWorld } from './world'
import { Sound } from './sound'
import { step } from './travel'
import { clamp, distance, stops, story } from './layout'
import { drawMap } from './map'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = el<HTMLCanvasElement>('scene'),
  panel = el<HTMLDialogElement>('panel'),
  audio = new Sound()
function run() {
  const world = makeWorld(canvas),
    { game, look } = world
  const keys = new Set<string>(),
    stick = el('stick'),
    held = { x: 0, y: 0 }
  let started = false,
    last = performance.now(),
    time = 0,
    lag = 0,
    hudAt = -1,
    toastUntil = 0,
    lookID = -1,
    stickID = -1
  let memories: string[] = []
  try {
    const stored = JSON.parse(localStorage.getItem('golden-hour.2') || '[]')
    if (Array.isArray(stored))
      memories = stored
        .filter((s) => typeof s === 'string' && s.startsWith('data:image/jpeg;base64,'))
        .slice(0, 3)
  } catch {}
  game.stage = memories.length
  const toast = (note: string) => {
    el('toast').textContent = note
    el('toast').hidden = false
    toastUntil = time + 3
  }
  function reset() {
    keys.clear()
    held.x = held.y = 0
    stickID = lookID = -1
    ;(stick.firstElementChild as HTMLElement).style.transform = ''
  }
  function face() {
    look.yaw = game.player.yaw
    look.pitch = distance(game.player, stops[2]) < 1 ? 0.36 : distance(game.player, stops[3]) < 1 ? -0.2 : 0.19
    look.manual = 0
    hudAt = -1
  }
  function begin() {
    if (started) return
    started = true
    reset()
    audio.enable()
    el('intro').hidden = true
    el('hud').hidden = false
    face()
    game.time = 0
  }
  function close() {
    panel.close()
    reset()
    hudAt = -1
    if (started && document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  function show(id: string, title: string) {
    reset()
    el('subject').textContent = title
    for (const s of panel.querySelectorAll('section')) s.hidden = s.id !== id
    panel.showModal()
    panel.scrollTop = 0
  }
  function settings() {
    el('resume').textContent = started ? 'Keep exploring' : 'Back'
    show('prefs', started ? 'Paused' : 'Settings')
  }
  function album() {
    const section = el('album')
    section.replaceChildren()
    if (!memories.length)
      section.innerHTML = '<p>Your first photo will appear here when you share a simit by the pier.</p>'
    memories.forEach((src, i) => {
      const article = document.createElement('article'),
        s = story[i]
      article.innerHTML = `<img alt="${s.place}"><small>${s.place}</small><strong>${s.title}</strong><p>${s.line}</p>`
      article.querySelector('img')!.src = src
      section.append(article)
    })
    if (memories.length === 3) {
      const b = document.createElement('button')
      b.textContent = 'Replay the walk'
      b.onclick = () => {
        if (!confirm('Start the walk again and clear the three saved photos?')) return
        game.stage = 0
        memories = []
        try {
          localStorage.removeItem('golden-hour.2')
        } catch {}
        game.travel(0)
        face()
        close()
      }
      section.append(b)
    }
    show('album', 'Memories')
  }
  function interact() {
    const old = game.mode,
      action = game.action
    if (!action) return
    const memory = game.interact()
    if (memory) {
      audio.chime()
      const img = world.postcard()
      memories.push(img)
      try {
        localStorage.setItem('golden-hour.2', JSON.stringify(memories))
      } catch {
        toast('Photos will stay for this session only.')
      }
      el<HTMLImageElement>('picture').src = img
      el('quote').textContent = '“' + memory.line + '”'
      el('continue').textContent = game.stage === 3 ? 'Explore freely' : 'Keep walking'
      show('moment', memory.title)
    } else if (game.mode !== old) {
      face()
      if (game.mode === 'Taxi' || game.mode === 'Motorboat') audio.horn()
    } else if (action === 'Stroke the cat') {
      audio.chime()
      toast('She leans into your hand.')
    }
    hudAt = -1
  }
  function map() {
    drawMap(el('atlas'), game)
    show('map', 'Istanbul')
  }
  const destinations = el('places')
  for (const [i, s] of stops.entries()) {
    const b = document.createElement('button')
    b.textContent = `${i + 1} · ${s.name}`
    b.onclick = () => {
      game.travel(i)
      face()
      close()
    }
    destinations.append(b)
  }
  for (const mode of ['Taxi', 'Motorboat'] as const) {
    const b = document.createElement('button')
    b.textContent = 'Pick up ' + mode.toLowerCase()
    b.onclick = () => {
      game.summon(mode)
      face()
      close()
    }
    destinations.append(b)
  }
  for (const [id, action] of Object.entries({
    start: begin,
    options: settings,
    resume: close,
    continue: close,
    close,
    mapBtn: map,
    radar: map,
    albumBtn: album,
    pauseBtn: settings,
    use: interact,
    mute: () => {
      audio.toggle()
      el('mute').textContent = audio.muted ? 'Off' : 'On'
    },
  }))
    el(id).onclick = () => {
      action()
      el(id).blur()
    }
  el('quality').onchange = () => {
    world.detail(el<HTMLSelectElement>('quality').value)
    world.draw(!started, time, 0)
  }
  for (const i of [0, 1])
    el('coat' + i).oninput = () => {
      world.coat(i, el<HTMLInputElement>('coat' + i).value)
      world.draw(!started, time, 0)
    }
  panel.oncancel = reset
  addEventListener('keydown', (e) => {
    if (panel.open) {
      if (
        (e.code === 'KeyM' && !el('map').hidden) ||
        (e.code === 'KeyJ' && !el('album').hidden) ||
        (!el('moment').hidden && ['KeyE', 'Space', 'Enter'].includes(e.code))
      ) {
        e.preventDefault()
        if (!e.repeat) close()
      }
      return
    }
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return
    if (!started) {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        begin()
      }
      return
    }
    keys.add(e.code)
    if (e.repeat) return
    if (e.code === 'KeyM') map()
    if (e.code === 'KeyJ') album()
    if (e.code === 'Escape') {
      // Don't let the native dialog consume this same key as a close request.
      e.preventDefault()
      settings()
    }
    if (['KeyE', 'Space'].includes(e.code)) {
      e.preventDefault()
      interact()
    }
    if (e.code === 'KeyH' && game.mode !== 'Walk') audio.horn()
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  addEventListener('blur', reset)
  document.onvisibilitychange = () => {
    reset()
    last = performance.now()
    if (document.hidden && started && !panel.open) settings()
  }
  let mx = 0,
    my = 0
  canvas.onpointerdown = (e) => {
    if (lookID !== -1) return
    lookID = e.pointerId
    mx = e.clientX
    my = e.clientY
    canvas.setPointerCapture(lookID)
  }
  canvas.onpointermove = (e) => {
    if (lookID !== e.pointerId) return
    look.yaw -= (e.clientX - mx) * 0.006
    look.pitch = clamp(look.pitch + (e.clientY - my) * 0.004, -0.22, 0.86)
    mx = e.clientX
    my = e.clientY
    look.manual = time + 2.25
  }
  canvas.onlostpointercapture = () => (lookID = -1)
  canvas.onwheel = (e) => {
    look.distance = clamp(look.distance + e.deltaY * 0.005, 2.6, 9)
  }
  stick.onpointerdown = (e) => {
    stickID = e.pointerId
    stick.setPointerCapture(stickID)
    move(e)
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== stickID) return
    const r = stick.getBoundingClientRect(),
      dx = e.clientX - (r.left + r.width / 2),
      dy = e.clientY - (r.top + r.height / 2),
      len = Math.max(37, Math.hypot(dx, dy))
    held.x = dx / len
    held.y = -dy / len
    ;(stick.firstElementChild as HTMLElement).style.transform = `translate(${held.x * 34}px,${-held.y * 34}px)`
  }
  stick.onpointermove = move
  stick.onlostpointercapture = () => {
    stickID = -1
    held.x = held.y = 0
    ;(stick.firstElementChild as HTMLElement).style.transform = ''
  }
  if (matchMedia('(pointer:coarse)').matches)
    el('controls').textContent =
      'Use the left stick to walk or steer. Push all the way to run. Drag anywhere else to look around. Approach a memory, vehicle or stop and tap the action when it appears.'
  const key = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
  function hud() {
    const p = game.player,
      g = game.goal,
      action = game.action
    if (g && !action) {
      const pt = world.pin(g, game.stage === 0 ? 3.6 : game.stage === 1 ? 1.65 : 3.1),
        d = el('diamond')
      d.hidden = !pt.visible
      d.style.left = pt.x + 'px'
      d.style.top = pt.y + 'px'
    } else el('diamond').hidden = true
    if (hudAt > time) return
    hudAt = time + 0.095
    el('place').textContent =
      (game.swim || (p.z > 0 && p.z < 156)
        ? 'Golden Horn'
        : p.z >= 156
          ? 'Eminönü'
          : p.z < -111
            ? 'Pera'
            : p.z < -32
              ? 'Galata'
              : 'Karaköy') + (g ? '   /   ' + Math.ceil(distance(g, p)) + ' m' : '')
    el('objective').textContent = g?.title ?? 'The afternoon is yours'
    el('route').textContent = g?.prompt ?? 'Three memories saved. Explore freely.'
    el('count').textContent = game.stage + '/3'
    const riding = game.mode === 'Taxi' || game.mode === 'Motorboat'
    el('status').textContent =
      (game.swim ? 'Swimming' : game.mode === 'Walk' ? 'On foot' : game.mode) +
      (riding
        ? '  ·  ' + Math.round(Math.abs(game.speed) * 3.6) + ' km/h'
        : '  ·  ₺' + (game.stage ? 235 : 250))
    el('use').hidden = !action
    el('use').classList.toggle('riding', game.mode !== 'Walk')
    el('use').textContent = (matchMedia('(pointer:coarse)').matches ? '' : 'E   ·   ') + action
    el('hint').hidden = !!action || !game.hint
    el('hint').textContent = game.hint
    if (toastUntil < time) el('toast').hidden = true
    drawMap(el('mini'), game, true)
    audio.update(riding, game.speed)
  }
  function frame(now: number) {
    const ms = now - last,
      dt = clamp(ms * 0.001, 0, 0.1)
    last = now
    if (!document.hidden && !panel.open) {
      time += dt
      if (started) {
        const input = {
          forward: clamp(key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown') + held.y, -1, 1),
          right: clamp(key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') + held.x, -1, 1),
          sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(held.x, held.y) > 0.9,
          yaw: look.yaw,
        }
        lag += dt
        while (lag >= step) {
          game.tick(input)
          lag -= step
        }
      }
      world.adapt(ms)
      world.draw(!started, time, dt)
      if (started) hud()
    }
    requestAnimationFrame(frame)
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    el('loading').hidden = false
    el('loading').textContent = 'Graphics paused. Waiting for the browser to restore the scene…'
  })
  canvas.addEventListener('webglcontextrestored', () => {
    el('loading').hidden = true
    reset()
  })
  world.draw(true, 0, 0)
  el('loading').hidden = true
  el('intro').hidden = false
  requestAnimationFrame(frame)
}
try {
  run()
} catch (error) {
  console.error(error)
  el('loading').textContent =
    'Istanbul could not start. Please use a browser with WebGL 2 and hardware acceleration enabled.'
}
