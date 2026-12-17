import { buildings, bridge, docks, stops, type Block, type Point } from './layout'
import { Journey, forward } from './travel'

export function drawMap(canvas: HTMLCanvasElement, game: Journey, mini = false) {
  const c = canvas.getContext('2d')!,
    w = canvas.width,
    h = canvas.height,
    p = game.player
  c.fillStyle = '#264e60'
  c.fillRect(0, 0, w, h)
  c.save()
  c.translate(w / 2, h / 2)
  const scale = mini ? 2.25 : 1.11
  c.scale(scale, scale)
  c.translate(mini ? -p.x : 0, mini ? -p.z : -18)
  function block(b: Block, color: string) {
    c.fillStyle = color
    c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
  }
  for (const z of [-355, 511]) block({ x: 0, z, w: 1500, d: 710 }, '#506262')
  for (const b of [bridge, ...docks]) block(b, '#79827c')
  for (const x of [-240, -180, -120, -60, 0, 60, 120, 180, 240])
    for (const z of [-117, 207]) block({ x, z, w: 10, d: z < 0 ? 186 : 66 }, '#677974')
  for (const z of [-204, -144, -84, -24, 180, 240]) block({ x: 0, z, w: 490, d: 10 }, '#677974')
  for (const b of buildings) block(b, '#33484e')
  block({ x: -90, z: -54, w: 16, d: 16 }, '#d3b87e')
  block({ x: 30, z: 210, w: 34, d: 34 }, '#c6aa74')
  c.strokeStyle = '#91c8d2'
  c.setLineDash([6, 6])
  c.lineWidth = 1.5
  c.beginPath()
  c.moveTo(-48, 12)
  c.lineTo(-48, 144)
  c.stroke()
  c.setLineDash([])
  function dot(q: Point, r: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.arc(q.x, q.z, r, 0, Math.PI * 2)
    c.fill()
  }
  for (const v of [game.taxi, game.boat, game.ferry, game.tram]) dot(v, mini ? 2.8 : 5, '#f8ac6b')
  if (!mini) {
    c.textAlign = 'center'
    c.font = 'italic 21px Georgia,serif'
    c.fillStyle = '#c0dfe8'
    c.fillText('Golden Horn', 73, 84)
    c.font = '600 16px system-ui'
    c.fillStyle = '#fff2d0'
    for (const [text, x, z] of [
      ['Galata', -90, -100],
      ['Pera', 110, -161],
      ['Eminönü', 82, 225],
      ['Karaköy', 118, -46],
    ] as const) {
      c.shadowColor = '#182d35'
      c.shadowBlur = 6
      c.fillText(text, x, z)
    }
    c.shadowBlur = 0
    for (let i = 0; i < stops.length; i++) {
      const q = stops[i],
        dx = [12, -1, 0, 0, -18, 17, -10, 20, 0, 0][i],
        dz = [19, 29, -23, 20, 14, 11, -25, -14, -14, -22][i]
      const mark = { x: q.x + dx, z: q.z + dz }
      c.strokeStyle = '#ebe2c0'
      c.lineWidth = 1
      c.beginPath()
      c.moveTo(q.x, q.z)
      c.lineTo(mark.x, mark.z)
      c.stroke()
      dot(mark, 10, '#142d38')
      c.fillStyle = '#f9ebcd'
      c.font = '600 14px system-ui'
      c.fillText(String(i + 1), mark.x, mark.z + 5)
    }
  }
  const g = game.goal
  if (g) {
    const dx = g.x - p.x,
      dz = g.z - p.z,
      k = mini ? Math.min(1, 59 / Math.max(1, Math.hypot(dx, dz))) : 1
    c.save()
    c.translate(p.x + dx * k, p.z + dz * k)
    c.rotate(Math.PI / 4)
    c.fillStyle = '#ffd470'
    const radius = mini ? 4 : 7
    c.fillRect(-radius, -radius, radius * 2, radius * 2)
    c.restore()
  }
  const dir = forward(p.yaw)
  c.save()
  c.translate(p.x, p.z)
  c.rotate(-Math.atan2(dir.x, dir.z))
  if (!mini) c.scale(1.75, 1.75)
  c.beginPath()
  c.moveTo(0, 8)
  c.lineTo(-5, -6)
  c.lineTo(0, -4)
  c.lineTo(5, -6)
  c.closePath()
  c.fillStyle = '#fff'
  c.strokeStyle = '#173346'
  c.lineWidth = 1.1
  c.stroke()
  c.fill()
  c.restore()
  c.restore()
  if (mini) {
    c.fillStyle = 'white'
    c.font = 'bold 20px system-ui'
    c.textAlign = 'center'
    c.fillText('N', 152, 26)
  }
}
