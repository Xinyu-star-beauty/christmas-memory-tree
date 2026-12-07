import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Camera, CameraOff, Hand, ChevronDown, ChevronUp } from 'lucide-react'
import type { SceneController } from '../../scene/MemoryScene'
import { CameraSession, cameraError } from './camera'
import { GestureController } from './controller'
import { HandTracker } from './tracking'
import './gestures.css'

type Props = {
  scene: RefObject<SceneController | null>; available: boolean; blocked: boolean; reduced: boolean
  focusId: string | null; scale: number; onScale: (value: number) => void
  onOpen: (index: number) => void; onClose: () => void; onNavigate: (delta: -1 | 1) => boolean
  onMorph: (value: number) => void
}

export default function GesturePanel(props: Props) {
  const latest = useRef(props)
  useEffect(() => { latest.current = props }, [props])
  const video = useRef<HTMLVideoElement>(null)
  const skeleton = useRef<HTMLCanvasElement>(null)
  const session = useRef<CameraSession | null>(null)
  const engine = useRef(new GestureController())
  const tracker = useRef(new HandTracker())
  const selected = useRef<{ index: number; at: number } | null>(null)
  const manualUntil = useRef(0)
  const heldPointers = useRef(new Set<number>())
  const [phase, setPhase] = useState<'off' | 'loading' | 'on'>('off')
  const [message, setMessage] = useState('用双手，慢慢展开你的回忆')
  const [error, setError] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [help, setHelp] = useState(false)
  const [hold, setHold] = useState(0)
  const [cursor, setCursor] = useState<{ x: number; y: number; selected: boolean } | null>(null)

  const clearSelection = useCallback(() => { selected.current = null; latest.current.scene.current?.clearAim(); setCursor(null); setHold(0) }, [])
  const stop = useCallback((reason = '手势已关闭 · 可以继续用鼠标或触控') => {
    session.current?.stop(); session.current = null
    engine.current.reset(); tracker.current.reset()
    latest.current.scene.current?.freeze()
    clearSelection(); setPhase('off'); setMessage(reason)
  }, [clearSelection])

  useEffect(() => {
    const takeover = (event: Event) => {
      if (!session.current) return
      if (event instanceof PointerEvent && event.type === 'pointerdown') heldPointers.current.add(event.pointerId)
      if (event instanceof PointerEvent && (event.type === 'pointerup' || event.type === 'pointercancel')) heldPointers.current.delete(event.pointerId)
      manualUntil.current = performance.now() + 700
      // Capture runs before button handlers so it cannot cancel the new manual action.
      if (event.type !== 'pointerup') latest.current.scene.current?.freeze()
      engine.current.reset(performance.now()); clearSelection()
    }
    const visibility = () => { if (document.hidden && session.current) stop('页面离开前台，摄像头已关闭 · 点击开启手势恢复') }
    const blur = () => { heldPointers.current.clear(); if (session.current) { engine.current.reset(performance.now()); latest.current.scene.current?.freeze(); clearSelection() } }
    const events = ['pointerdown', 'pointerup', 'pointercancel', 'wheel', 'keydown']
    events.forEach(name => window.addEventListener(name, takeover, { capture: true, passive: true }))
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('blur', blur)
    const pagehide = () => stop('摄像头已关闭')
    window.addEventListener('pagehide', pagehide)
    return () => {
      events.forEach(name => window.removeEventListener(name, takeover, true))
      document.removeEventListener('visibilitychange', visibility); window.removeEventListener('blur', blur); window.removeEventListener('pagehide', pagehide)
      session.current?.stop(); session.current = null
    }
  }, [clearSelection, stop])

  useEffect(() => { if (!props.available && session.current) stop('立体场景不可用，手势已关闭 · 请使用普通相册') }, [props.available, stop])
  useEffect(() => {
    engine.current.reset(performance.now()); tracker.current.reset(); clearSelection()
  }, [props.blocked, props.focusId, props.reduced, clearSelection])

  const start = async () => {
    if (session.current) return
    const attempt = new CameraSession(); session.current = attempt
    setError(''); setPhase('loading'); setCollapsed(false)
    engine.current.reset(performance.now()); tracker.current.reset()
    const currentAttempt = () => session.current === attempt
    const fail = (reason: unknown) => { if (currentAttempt()) { stop('手势暂时不可用'); setError(cameraError(reason)) } }
    let lastUI = 0
    try {
      await attempt.start(video.current!, text => { if (currentAttempt()) setMessage(text) }, (result, time) => {
        if (!currentAttempt()) return
        const current = latest.current, scene = current.scene.current
        const hands = tracker.current.read(result)
        const snapshot = scene?.snapshot() ?? { morph: 0, yaw: 0 }
        const blocked = current.blocked || !document.hasFocus() || heldPointers.current.size > 0 || time < manualUntil.current
        const output = engine.current.step(hands, time, { ...snapshot, focus: current.focusId, scale: current.scale, reduced: current.reduced, blocked })
        let pointed = false
        for (const action of output.actions) {
          if (action.type === 'freeze') scene?.freeze()
          if (action.type === 'morph') { scene?.morph(action.value); current.onMorph(action.value) }
          if (action.type === 'rotate') scene?.rotate(action.value)
          if (action.type === 'zoom') current.onScale(action.value)
          if (action.type === 'point') {
            const target = scene?.aim(action.value.x, action.value.y)
            if (target) {
              pointed = true; selected.current = target.index === null ? null : { index: target.index, at: time }
              setCursor({ x: target.x, y: target.y, selected: target.index !== null })
            }
          }
          if (action.type === 'open' && selected.current && time - selected.current.at < 450) { current.onOpen(selected.current.index); clearSelection() }
          if (action.type === 'close') current.onClose()
          if (action.type === 'navigate' && !current.onNavigate(action.value)) output.message = action.value < 0 ? '已经是第一张回忆' : '已经是最后一张回忆'
        }
        if (!pointed && (!hands.length || blocked || !selected.current || time - selected.current.at > 450)) { selected.current = null; scene?.clearAim(); setCursor(null) }
        if (time - lastUI > 120) { setPhase('on'); setMessage(output.message); setHold(output.hold); lastUI = time }
        const canvas = skeleton.current, context = canvas?.getContext('2d')
        if (canvas && context) {
          context.clearRect(0, 0, canvas.width, canvas.height)
          context.fillStyle = '#e8c98b'
          for (const points of result.landmarks) for (const p of points) { context.beginPath(); context.arc(p.x * canvas.width, p.y * canvas.height, 2.5, 0, Math.PI * 2); context.fill() }
        }
      }, fail)
    } catch (reason) { fail(reason) }
  }

  return <>
    <section className={`gesture-panel ${phase !== 'off' ? 'gesture-active' : ''} ${collapsed ? 'gesture-collapsed' : ''}`} aria-label="双手互动">
      <div className="gesture-heading"><span><Hand size={17} /> 双手互动 <i className={phase !== 'off' ? 'camera-lit' : ''} /></span>
        <button className="gesture-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? '展开手势面板' : '收起手势面板'}>{collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button></div>
      <div className="gesture-buttons"><button className="gesture-start" disabled={phase === 'off' && !props.available} onClick={() => phase === 'off' ? void start() : stop()}>{phase === 'off' ? <Camera size={16} /> : <CameraOff size={16} />}{phase === 'off' ? '开启手势' : phase === 'loading' ? '取消开启' : '关闭手势'}</button><button onClick={() => setHelp(!help)} aria-expanded={help}>动作指南</button></div>
      <p className="gesture-status" role="status">{props.blocked && phase === 'on' ? '相册或设置打开时，手势暂停' : message}</p>
      {error && <p className="gesture-error" role="alert">{error}</p>}
      {hold > 0 && <progress aria-label="放回照片进度" value={hold} max={1} />}
      <div className="gesture-preview" hidden={collapsed || phase === 'off'}><video ref={video} muted playsInline aria-label="本机摄像头镜像预览" /><canvas ref={skeleton} width={320} height={240} aria-hidden="true" /><span>仅本机识别 · 不录制</span></div>
      {help && <div className="gesture-guide"><p><b>场景</b> 双掌停稳后拉开／合拢，控制聚散；单掌左右移动旋转。食指指向照片，亮起后捏合查看。</p><p><b>照片</b> 双手捏合拉开缩放；单手捏住左右拖动并松开切图。双掌停留，放回照片。</p><p>先松开、停稳，再开始下一次动作。请保持双手完整入镜，手机需固定放置。摄像头仅在主动开启后使用。</p></div>}
    </section>
    {cursor && !props.focusId && !props.blocked && <div className={`gesture-cursor ${cursor.selected ? 'target-found' : ''}`} style={{ left: cursor.x, top: cursor.y }} aria-hidden="true" />}
  </>
}
