import type { Hand, Point } from './tracking'

export const gestureConfig = { stableMs: 250, joinMs: 200, closeMs: 800, cooldownMs: 400, swipeDistance: .14, morphSensitivity: .26, rotationSensitivity: 4, smoothingMs: 70, deadzone: .012 }
export type GestureContext = { focus: string | null; morph: number; yaw: number; scale: number; reduced: boolean; blocked: boolean }
export type GestureAction = { type: 'morph' | 'rotate' | 'zoom'; value: number } | { type: 'point'; value: Point } | { type: 'open' | 'close' | 'freeze' } | { type: 'navigate'; value: -1 | 1 }
export type GestureOutput = { actions: GestureAction[]; message: string; hold: number }
type Operation = { kind: 'morph' | 'rotate' | 'zoom' | 'swipe' | 'close'; ids: string[]; start: number; base: number; value: number; at: number; lastX: number }
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const span = (hands: Hand[], pinch = false) => pinch ? distance(hands[0].pinchPoint, hands[1].pinchPoint) : distance(hands[0].palm, hands[1].palm) / Math.max(.04, (hands[0].width + hands[1].width) / 2)

/** Pure timed state machine: never accesses a camera, DOM, or React state. */
export class GestureController {
  private operation: Operation | null = null
  private candidate = ''
  private since = 0
  private lastTime = 0
  private focus: string | null = null
  private releaseRequired = false
  private readyAt = 0
  private aim: { id: string; at: number; point: Point } | null = null
  reset(now = 0) {
    this.operation = null; this.candidate = ''; this.aim = null; this.lastTime = now
    this.readyAt = now + gestureConfig.cooldownMs; this.releaseRequired = true
  }
  private stable(key: string, now: number, wait = gestureConfig.stableMs) {
    if (this.candidate !== key) { this.candidate = key; this.since = now }
    return now - this.since >= wait
  }
  step(hands: Hand[], now: number, context: GestureContext): GestureOutput {
    const actions: GestureAction[] = []
    const output = (message: string, hold = 0): GestureOutput => ({ actions, message, hold })
    const dt = this.lastTime ? clamp(now - this.lastTime, 0, 100) : 50
    if (this.lastTime && now - this.lastTime > 300) { this.reset(now); actions.push({ type: 'freeze' }) }
    this.lastTime = now
    if (context.focus !== this.focus) { this.focus = context.focus; this.reset(now); actions.push({ type: 'freeze' }) }
    if (context.blocked) { if (this.operation) actions.push({ type: 'freeze' }); this.reset(now); return output('手动操作中 · 手势已暂停') }
    if (!hands.length) { if (this.operation) actions.push({ type: 'freeze' }); this.reset(now); return output('等待手部 · 请将双手放入镜头') }
    if (this.releaseRequired) {
      if (hands.every(h => h.pose !== 'pinch') && now >= this.readyAt) { this.releaseRequired = false; this.candidate = '' }
      else return output('松开捏合，停稳后继续')
    }
    if (now < this.readyAt) return output('请停稳，准备下一次操作')
    const bothOpen = hands.length === 2 && hands.every(h => h.pose === 'open')
    const bothPinch = hands.length === 2 && hands.every(h => h.pose === 'pinch')
    const identity = hands.map(h => h.id).join(',')
    let op = this.operation

    // Two-hand zoom owns the input before a single-hand swipe can commit.
    if (context.focus && bothPinch && op?.kind === 'swipe') { this.operation = op = null; this.candidate = '' }
    if (!context.focus && bothOpen && op?.kind === 'rotate') { this.operation = op = null; this.candidate = ''; actions.push({ type: 'freeze' }) }
    if (op) {
      const sameHands = op.ids.join(',') === identity
      const valid = sameHands && (op.kind === 'morph' || op.kind === 'close' ? bothOpen : op.kind === 'zoom' ? bothPinch : op.kind === 'rotate' ? hands.length === 1 && hands[0].pose === 'open' : hands.length === 1 && hands[0].pose === 'pinch')
      if (!valid) {
        const released = sameHands && hands.every(h => h.pose !== 'pinch')
        if (op.kind === 'swipe' && released && now - op.at >= gestureConfig.joinMs && Math.abs(op.lastX - op.start) > gestureConfig.swipeDistance) actions.push({ type: 'navigate', value: op.lastX < op.start ? 1 : -1 })
        if (op.kind === 'morph' && context.reduced && sameHands && Math.abs(op.value - op.base) > .08) actions.push({ type: 'morph', value: op.value > op.base ? 1 : 0 })
        actions.push({ type: 'freeze' })
        this.reset(now)
        return output('已停住 · 重新准备后继续')
      }
      if (op.kind === 'close') {
        const progress = clamp((now - op.at) / gestureConfig.closeMs, 0, 1)
        if (progress === 1) { actions.push({ type: 'close' }); this.reset(now) }
        return output('保持双掌张开，放回照片', progress)
      }
      if (op.kind === 'swipe') {
        op.lastX = hands[0].pinchPoint.x
        return output(Math.abs(op.lastX - op.start) > gestureConfig.swipeDistance ? '松开切换照片' : '左右拖动，松开切图；也可加入另一只手缩放')
      }
      const input = op.kind === 'rotate' ? hands[0].palm.x : span(hands, op.kind === 'zoom')
      const delta = input - op.start
      let target = op.base
      if (Math.abs(delta) > gestureConfig.deadzone) {
        target = op.kind === 'morph' ? clamp(op.base + delta * gestureConfig.morphSensitivity, 0, 1) : op.kind === 'rotate' ? op.base + delta * gestureConfig.rotationSensitivity : clamp(op.base * input / Math.max(.06, op.start), 1, 3)
      }
      op.value += (target - op.value) * (1 - Math.exp(-dt / gestureConfig.smoothingMs))
      if (!(op.kind === 'morph' && context.reduced)) actions.push({ type: op.kind, value: op.value })
      return output(op.kind === 'morph' ? context.reduced ? (op.value >= op.base ? '松手展开回忆 · 减少动态模式' : '松手聚成树 · 减少动态模式') : `展开回忆 ${Math.round(op.value * 100)}% · 松手停住` : op.kind === 'zoom' ? `照片 ${Math.round(op.value * 100)}% · 松手保持` : '正在旋转 · 松手停住')
    }

    let kind: Operation['kind'] | null = null
    if (context.focus) {
      if (bothPinch) kind = 'zoom'
      else if (bothOpen) kind = 'close'
      else if (hands.length === 1 && hands[0].pose === 'pinch') kind = 'swipe'
    } else {
      if (bothOpen) kind = 'morph'
      else if (hands.length === 1 && hands[0].pose === 'open') kind = 'rotate'
      else {
        const pointing = hands.find(h => h.pose === 'point')
        if (pointing) {
          if (this.stable(`aim:${pointing.id}`, now)) {
            this.aim = { id: pointing.id, at: now, point: pointing.cursor }
            actions.push({ type: 'point', value: pointing.cursor })
            actions.push({ type: 'freeze' })
          }
          return output('食指指向照片 · 亮起后捏合查看')
        }
        const pinching = hands.find(h => h.pose === 'pinch')
        if (pinching && this.aim?.id === pinching.id && now - this.aim.at < 450) {
          actions.push({ type: 'open' }); this.reset(now)
          return output('查看回忆')
        }
      }
    }
    if (kind) {
      // A pinch is captured immediately; release commits only after the join window.
      const wait = kind === 'swipe' ? 0 : gestureConfig.stableMs
      if (this.stable(`${kind}:${identity}`, now, wait)) {
        const start = kind === 'rotate' ? hands[0].palm.x : kind === 'swipe' ? hands[0].pinchPoint.x : hands.length === 2 ? span(hands, kind === 'zoom') : 0
        const base = kind === 'morph' ? context.morph : kind === 'rotate' ? context.yaw : context.scale
        this.operation = { kind, ids: hands.map(h => h.id), start, base, value: base, at: now, lastX: start }
        this.aim = null; actions.push({ type: 'freeze' })
        return output(kind === 'close' ? '保持双掌张开，放回照片' : '已准备 · 缓慢移动双手或手掌')
      }
      return output('已检测到手势 · 请短暂停稳')
    }
    this.candidate = ''
    if (this.aim && now - this.aim.at > 450) this.aim = null
    return output(context.focus ? '双手捏合缩放 · 单手捏住拖动切图' : '双掌控制聚散 · 单掌旋转 · 食指选照片')
  }
}
