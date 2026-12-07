import test from 'node:test'
import assert from 'node:assert/strict'
import { particleLayouts, photoPosition } from '../src/scene/layout.ts'

test('tree remains a finite, repeatable cone with a visible vertical span', () => {
  const { tree, galaxy } = particleLayouts(6200)
  assert.deepEqual(tree, particleLayouts(6200).tree)
  let min = Infinity, max = -Infinity
  for (let i = 0; i < tree.length; i += 3) {
    const [x, y, z] = tree.slice(i, i + 3)
    min = Math.min(min, y); max = Math.max(max, y)
    assert.ok(Math.hypot(x, z) <= (2.65 - y) / 5.15 * 2.15 + 1e-6)
  }
  assert.ok(max - min > 5)
  assert.ok(galaxy.every(Number.isFinite))
})

test('all 1–30 photos have distinct coordinates within the viewing volume', () => {
  for (let count = 1; count <= 30; count++) for (const layout of ['TREE', 'GALAXY']) {
    const points = Array.from({ length: count }, (_, i) => photoPosition(i, count, layout))
    assert.equal(new Set(points.map(p => p.join(','))).size, count)
    assert.ok(points.flat().every(n => Number.isFinite(n) && Math.abs(n) < 3))
  }
})

test('galaxy photos retain readable separation even with 30 pictures', () => {
  const points = Array.from({ length: 30 }, (_, i) => photoPosition(i, 30, 'GALAXY'))
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    assert.ok(Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]) > .8)
  }
})
