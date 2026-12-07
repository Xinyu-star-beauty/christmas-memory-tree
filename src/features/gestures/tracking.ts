export type Point = { x: number; y: number; z?: number }
export type Hand = { id: string; palm: Point; cursor: Point; pinchPoint: Point; width: number; pose: 'open' | 'point' | 'pinch' | 'neutral' }
export type Detection = { landmarks: Point[][]; handedness: { categoryName: string; score: number }[][] }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Coordinates are mirrored once, here; neither the controller nor the scene mirrors them again. */
export class HandTracker {
  private previous = new Map<string, { palm: Point; pinch: boolean }>()
  reset() { this.previous.clear() }
  read(result: Detection): Hand[] {
    const next = new Map<string, { palm: Point; pinch: boolean }>()
    const hands: Hand[] = []
    for (let i = 0; i < result.landmarks.length; i++) {
      const raw = result.landmarks[i], category = result.handedness[i]?.[0]
      if (raw.length !== 21 || !category || category.score < .65 || raw.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) continue
      const id = category.categoryName
      // Ambiguous identity is safer to pause than to silently exchange the controlling hands.
      if (next.has(id)) { this.reset(); return [] }
      const p = raw.map(p => ({ x: 1 - p.x, y: p.y }))
      const palm = { x: (p[0].x + p[5].x + p[9].x + p[17].x) / 4, y: (p[0].y + p[5].y + p[9].y + p[17].y) / 4 }
      const width = distance(p[5], p[17])
      if (width < .025) continue
      const previous = this.previous.get(id)
      if (previous && distance(previous.palm, palm) > .25) { this.reset(); return [] }
      const pinch = distance(p[4], p[8]) / width < (previous?.pinch ? .48 : .32)
      const extended = [8, 12, 16, 20].map(tip => distance(p[tip], p[0]) > distance(p[tip - 2], p[0]) * 1.15)
      const pose = pinch ? 'pinch' : extended.every(Boolean) ? 'open' : extended[0] && !extended[1] && !extended[2] && !extended[3] ? 'point' : 'neutral'
      hands.push({ id, palm, width, cursor: p[8], pinchPoint: { x: (p[4].x + p[8].x) / 2, y: (p[4].y + p[8].y) / 2 }, pose })
      next.set(id, { palm, pinch })
    }
    if (hands.length === 2 && distance(hands[0].palm, hands[1].palm) < Math.max(hands[0].width, hands[1].width) * .75) { this.reset(); return [] }
    this.previous = next
    return hands.sort((a, b) => a.id.localeCompare(b.id))
  }
}
