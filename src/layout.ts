export type Point = { x: number; z: number }
export type Block = Point & { w: number; d: number }
export const height = (z: number) => Math.max(0, -30 - z) * 0.135
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const blocks: Block[] = []
for (const z of [-174, -114, -54, 210])
  for (let x = -210; x < 240; x += 60) {
    if ((x === -90 && z === -54) || (x === 30 && z === 210)) continue
    for (const column of [-1, 0, 1])
      for (const side of [-1, 1]) {
        const seed = Math.abs(z * 3 + x * 2 + column * 11 + side * 17)
        blocks.push({ x: x + column * 15, z: z + side * 11, w: 13.7 + (seed % 5) * 0.23, d: 17 + (seed % 4) })
      }
  }
export const buildings = [...blocks, { x: -90, z: -54, w: 16, d: 16 }, { x: 30, z: 210, w: 34, d: 34 }]
export const docks = [
  { x: -48, z: 6, w: 8, d: 12 },
  { x: -48, z: 150, w: 8, d: 12 },
  { x: 60, z: 5, w: 5, d: 10 },
]
export const bridge = { x: -120, z: 78, w: 16, d: 156 }
export function inside(p: Point, b: Block, pad = 0) {
  return Math.abs(p.x - b.x) < b.w / 2 + pad && Math.abs(p.z - b.z) < b.d / 2 + pad
}
export function wet(p: Point, pad = 0) {
  return p.z > 0 - pad && p.z < 156 + pad && !inside(p, bridge, -pad) && !docks.some((b) => inside(p, b, -pad))
}
export const stops = [
  { name: 'Karaköy', x: 34, z: -9, angle: -Math.PI / 2 },
  { name: 'Simit cart', x: 17, z: -8, angle: -Math.PI / 2 },
  { name: 'Kemankeş', x: -25, z: -6, angle: -1.47 },
  { name: 'Galata Tower', x: -90, z: -40, angle: Math.PI },
  { name: 'Ferry pier', x: -48, z: 9, angle: 0 },
  { name: 'Motorboat', x: 61, z: 8, angle: 1.45 },
  { name: 'Tram stop', x: 8, z: -30, angle: 0 },
  { name: 'Eminönü', x: -48, z: 147, angle: Math.PI },
  { name: 'Mosque square', x: 30, z: 188, angle: 0 },
  { name: 'Pera', x: 0, z: -144, angle: 0 },
]
export const story = [
  {
    x: 14,
    z: -8,
    action: 'Buy a simit · ₺15',
    title: 'One simit, two halves',
    prompt: 'Find the red cart on the quay',
    line: 'You take the bigger half. I’ll have the bit with all the sesame seeds.',
    place: 'Karaköy',
  },
  {
    x: -28,
    z: -5,
    action: 'Pet the cat',
    title: 'The keeper of the quay',
    prompt: 'Meet the ginger cat by the water',
    line: 'I think she picked us. Look, she’s saved us a seat by the water.',
    place: 'Kemankeş',
  },
  {
    x: -90,
    z: -42,
    action: 'Share a tea',
    title: 'Above the Golden Horn',
    prompt: 'Walk uphill to the tower square',
    line: 'Two teas, the whole city below us, and no reason to hurry home.',
    place: 'Galata',
  },
]
