export type Layout = 'TREE' | 'GALAXY'
export type Position = [number, number, number]

export function randomSequence(seed = 93) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function photoPosition(index: number, count: number, layout: Layout): Position {
  if (layout === 'GALAXY') {
    const columns = Math.ceil(Math.sqrt(count * 1.3))
    const rows = Math.ceil(count / columns)
    const row = Math.floor(index / columns)
    const inRow = Math.min(columns, count - row * columns)
    return [(index % columns - (inRow - 1) / 2) * (5.9 / Math.max(columns, 3)),
      ((rows - 1) / 2 - row) * (5.8 / Math.max(rows, 3)), Math.sin(index * 2.4) * .25]
  }
  const progress = .19 + .69 * (index + .5) / Math.max(count, 1)
  const angle = index * 2.39996 + .7
  const radius = .25 + progress * 2.25
  return [Math.cos(angle) * radius, 2.65 - progress * 5.25, Math.sin(angle) * radius]
}

export function particleLayouts(count: number) {
  const random = randomSequence()
  const tree = new Float32Array(count * 3)
  const galaxy = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const t = Math.sqrt(random())
    const angle = random() * Math.PI * 2
    const tier = .78 + .22 * Math.sin(t * Math.PI * 7) ** 2
    const radius = t * 2.15 * tier * (.66 + .34 * Math.sqrt(random()))
    tree.set([Math.cos(angle) * radius, 2.65 - 5.15 * t, Math.sin(angle) * radius], i * 3)
    const ga = random() * Math.PI * 2
    const gr = .6 + Math.sqrt(random()) * 3.1
    galaxy.set([Math.cos(ga) * gr, (random() - .5) * 5.8, Math.sin(ga) * gr * .65], i * 3)
  }
  return { tree, galaxy }
}
