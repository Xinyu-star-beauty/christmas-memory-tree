import test from 'node:test'
import assert from 'node:assert/strict'
import { GestureController } from '../src/features/gestures/controller.ts'
import { HandTracker } from '../src/features/gestures/tracking.ts'

const hand = (id, x, pose = 'open', width = .1) => ({ id, palm: { x, y: .5 }, cursor: { x, y: .3 }, pinchPoint: { x, y: .4 }, width, pose })
const pair = (left = .3, right = .7, pose = 'open') => [hand('Left', left, pose), hand('Right', right, pose)]
function harness(focus = null, reduced = false) {
  const engine = new GestureController()
  const context = { focus, morph: .25, yaw: .2, scale: 1, reduced, blocked: false }
  let time = 1000
  const events = []
  const step = (hands, milliseconds = 50) => {
    time += milliseconds
    const result = engine.step(hands, time, context)
    for (const action of result.actions) {
      events.push(action)
      if (action.type === 'morph') context.morph = action.value
      if (action.type === 'rotate') context.yaw = action.value
      if (action.type === 'zoom') context.scale = action.value
    }
    return result
  }
  const run = (hands, frames = 16) => { let result; for (let i = 0; i < frames; i++) result = step(hands); return result }
  run([hand('Left', .3, 'neutral')])
  events.length = 0
  return { engine, context, step, run, events }
}

test('two palms capture without jumping, expand continuously, reverse, and stop in the middle', () => {
  const h = harness()
  h.run(pair(), 8)
  assert.equal(h.context.morph, .25)
  h.run(pair(.2, .8), 8)
  const expanded = h.context.morph
  assert.ok(expanded > .5 && expanded < 1)
  h.run(pair(.28, .72), 8)
  assert.ok(h.context.morph < expanded)
  h.step(pair(.28, .72, 'neutral'))
  const stopped = h.context.morph
  h.run(pair(.1, .9, 'neutral'))
  assert.equal(h.context.morph, stopped)
})

test('reacquisition establishes a new baseline rather than jumping to absolute hand span', () => {
  const h = harness(); h.run(pair()); h.run(pair(.2, .8))
  h.step([])
  const held = h.context.morph
  h.run(pair(.1, .9), 22)
  assert.equal(h.context.morph, held)
})

test('manual button animation is not frozen every frame while blocked or hands absent', () => {
  const h = harness(); h.context.blocked = true
  assert.equal(h.step(pair()).actions.length, 0)
  assert.equal(h.step([]).actions.length, 0)
})

test('single hand rotates and two palms take over without doing both', () => {
  const h = harness(); h.run([hand('Left', .3)])
  h.run([hand('Left', .5)])
  assert.ok(h.context.yaw > .8)
  h.events.length = 0; h.run(pair())
  assert.ok(!h.events.some(a => a.type === 'rotate'))
  assert.ok(h.events.some(a => a.type === 'morph'))
})

test('point then pinch opens once and requires release before another action', () => {
  const h = harness(); h.run([hand('Right', .5, 'point')])
  assert.ok(h.events.some(a => a.type === 'point'))
  h.run([hand('Right', .5, 'pinch')])
  assert.equal(h.events.filter(a => a.type === 'open').length, 1)
  h.context.focus = 'photo-1'; h.run([hand('Right', .3, 'pinch')])
  assert.ok(!h.events.some(a => a.type === 'navigate'))
})

test('pinch without a preceding point target does not open a photo', () => {
  const h = harness(); h.run([hand('Left', .4, 'pinch')])
  assert.ok(!h.events.some(a => a.type === 'open'))
})

test('two pinches zoom within bounds and releasing one hand never swipes or closes', () => {
  const h = harness('photo-1'); h.run(pair(.4, .6, 'pinch'))
  h.run(pair(.1, .9, 'pinch'))
  assert.ok(h.context.scale > 2.9 && h.context.scale <= 3)
  h.step([hand('Left', .1, 'pinch')])
  const held = h.context.scale
  h.run([hand('Left', .7, 'pinch')]); h.run(pair())
  assert.equal(h.context.scale, held)
  assert.ok(!h.events.some(a => a.type === 'navigate' || a.type === 'close'))
})

test('joining with second hand cancels pending single-hand swipe', () => {
  const h = harness('photo-1')
  h.step([hand('Left', .6, 'pinch')]); h.step([hand('Left', .3, 'pinch')])
  h.run(pair(.3, .7, 'pinch')); h.step(pair(.3, .7))
  assert.ok(!h.events.some(a => a.type === 'navigate'))
})

test('single pinch drag commits one navigation on normal release', () => {
  const h = harness('photo-1'); h.run([hand('Left', .7, 'pinch')], 6)
  h.run([hand('Left', .35, 'pinch')], 5); h.run([hand('Left', .35, 'neutral')], 10)
  assert.deepEqual(h.events.filter(a => a.type === 'navigate'), [{ type: 'navigate', value: 1 }])
})

test('tracking loss cancels swipe even after crossing distance threshold', () => {
  const h = harness('photo-1'); h.run([hand('Left', .7, 'pinch')], 6)
  h.run([hand('Left', .3, 'pinch')], 5); h.step([]); h.run([hand('Left', .3, 'neutral')])
  assert.ok(!h.events.some(a => a.type === 'navigate'))
})

test('short drags and long missing-frame gaps never commit a swipe', () => {
  const h = harness('photo-1'); h.run([hand('Left', .5, 'pinch')]); h.step([hand('Left', .55, 'pinch')]); h.step([hand('Left', .55, 'neutral')])
  assert.ok(!h.events.some(a => a.type === 'navigate'))
  h.run([hand('Left', .5, 'neutral')]); h.run([hand('Left', .7, 'pinch')]); h.step([hand('Left', .2, 'pinch')]); h.step([hand('Left', .2, 'neutral')], 500)
  assert.ok(!h.events.some(a => a.type === 'navigate'))
})

test('two-palm return requires dwell, cancels on pose change, restores via one close event', () => {
  const h = harness('photo-1'); const partial = h.run(pair(), 10)
  assert.ok(partial.hold > 0 && partial.hold < 1)
  h.step(pair(.3, .7, 'neutral')); assert.ok(!h.events.some(a => a.type === 'close'))
  h.run(pair(), 40)
  assert.equal(h.events.filter(a => a.type === 'close').length, 1)
})

test('reduced motion holds visual layout until normal release, loss cancels', () => {
  const h = harness(null, true); h.run(pair()); h.run(pair(.2, .8))
  assert.equal(h.context.morph, .25)
  h.step(pair(.2, .8, 'neutral')); assert.equal(h.context.morph, 1)
  const lost = harness(null, true); lost.run(pair()); lost.run(pair(.2, .8)); lost.step([])
  assert.equal(lost.context.morph, .25)
})

test('blocking a gesture cancels capture and resets the operation baseline', () => {
  const h = harness(); h.run(pair()); h.context.blocked = true
  h.run(pair(.1, .9)); assert.equal(h.context.morph, .25)
  h.context.blocked = false; h.run(pair(.1, .9), 24); assert.equal(h.context.morph, .25)
})

function landmarks(x = .4) {
  const p = Array.from({ length: 21 }, () => ({ x, y: .5 }))
  p[0] = { x, y: .8 }; p[5] = { x: x - .05, y: .6 }; p[9] = { x, y: .6 }; p[17] = { x: x + .05, y: .6 }
  p[4] = { x: x - .15, y: .5 }
  for (const tip of [8, 12, 16, 20]) { p[tip] = { x: x + (tip - 14) * .01, y: .25 }; p[tip - 2] = { x: p[tip].x, y: .5 } }
  return p
}
const result = (points, names = ['Left']) => ({ landmarks: points, handedness: names.map(categoryName => [{ categoryName, score: .95 }]) })
test('tracker mirrors landmarks once and preserves hand identity when detection order changes', () => {
  const tracker = new HandTracker()
  const initial = tracker.read(result([landmarks(.25), landmarks(.75)], ['Left', 'Right']))
  const swapped = tracker.read(result([landmarks(.75), landmarks(.25)], ['Right', 'Left']))
  assert.deepEqual(initial, swapped)
  assert.equal(initial[0].pose, 'open'); assert.ok(initial[0].palm.x > .5)
})

test('tracker pauses ambiguous, crossing, invalid, and low-confidence detections', () => {
  const tracker = new HandTracker()
  assert.deepEqual(tracker.read(result([landmarks(.3), landmarks(.7)], ['Left', 'Left'])), [])
  assert.deepEqual(tracker.read(result([landmarks(.5), landmarks(.51)], ['Left', 'Right'])), [])
  const bad = result([landmarks()]); bad.landmarks[0][0].x = NaN
  assert.deepEqual(tracker.read(bad), [])
  const low = result([landmarks()]); low.handedness[0][0].score = .3
  assert.deepEqual(tracker.read(low), [])
})

test('pinch hysteresis avoids jitter around the entry threshold', () => {
  const tracker = new HandTracker(), p = landmarks()
  p[4] = { x: p[8].x + .025, y: p[8].y }
  assert.equal(tracker.read(result([p]))[0].pose, 'pinch')
  p[4] = { x: p[8].x + .04, y: p[8].y }
  assert.equal(tracker.read(result([p]))[0].pose, 'pinch')
  p[4] = { x: p[8].x + .06, y: p[8].y }
  assert.equal(tracker.read(result([p]))[0].pose, 'open')
})
