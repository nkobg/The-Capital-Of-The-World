import { test, expect } from 'bun:test'
import { Box3, Mesh, Object3D, Vector3 } from 'three'
import { person, cat, tram, launch, ferry, taxi } from '../src/actors'
function measure(root: Object3D, max: number) {
  let count = 0
  root.traverse((o) => {
    if (o instanceof Mesh) {
      count++
      expect(o.geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
    }
  })
  expect(count).toBeLessThanOrEqual(max)
  return new Box3().setFromObject(root).getSize(new Vector3())
}
test('actors have finite poses and bounded draw counts', () => {
  for (const i of [0, 1, 2]) {
    const cast = person(i)
    cast.recolor('#795151')
    cast.animate(1, 6)
    expect(measure(cast.root, i === 2 ? 5 : 9).y).toBeGreaterThan(1.5)
    if (i < 2) {
      cast.sit(true)
      expect(measure(cast.root, 9).y).toBeLessThan(1.6)
    }
  }
  const pet = cat(0)
  pet.animate(3, 1)
  expect(measure(pet.root, 6).y).toBeLessThan(1)
})
test('vehicle lengths agree with docking and road clearances', () => {
  for (const [model, length] of [
    [taxi, 4.4],
    [tram, 9],
    [launch, 5],
    [ferry, 23],
  ] as const) {
    expect(Math.abs(measure(model(), 1).z - length)).toBeLessThan(0.2)
  }
})
