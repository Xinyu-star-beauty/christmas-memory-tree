import { useEffect, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { Star } from 'lucide-react'
import Snowfall from './Snowfall'
import { particleLayouts, photoPosition, randomSequence, type Layout } from './layout'

export type Theme = 'gold' | 'snow' | 'classic'
export const themes = { gold: { label: '香槟金', leaf: '#bd9956', light: '#fff0c6', ball: '#d99b58' }, snow: { label: '冰雪蓝', leaf: '#7dbece', light: '#e8fbff', ball: '#c0e5fa' }, classic: { label: '经典红绿', leaf: '#41856a', light: '#fce2a3', ball: '#c34b59' } }
type ScenePhoto = { id: string; src: string; title: string; alt: string }
export type SceneController = { snapshot: () => { morph: number; yaw: number }; freeze: () => void; morph: (value: number) => void; rotate: (value: number) => void; aim: (x: number, y: number) => { x: number; y: number; index: number | null }; clearAim: () => void }
type Props = { photos: ScenePhoto[]; mode: Layout; layoutRequest: number; control: RefObject<SceneController | null>; onAvailability: (ready: boolean) => void; theme: Theme; reduced: boolean; paused: boolean; snowEnabled: boolean; zoom: number; reset: number; onZoom: (delta: number) => void; onOpen: (index: number) => void; onToggle: () => void }

export default function MemoryScene(props: Props) {
  const host = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const starButton = useRef<HTMLButtonElement>(null)
  const suppressClick = useRef(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => { latest.current = props }, [props])

  useEffect(() => {
    const container = host.current!
    let renderer: THREE.WebGLRenderer
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }) }
    catch { setFailed(true); latest.current.onAvailability(false); return }
    latest.current.onAvailability(true)
    container.prepend(renderer.domElement)
    renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.5 : 2))
    renderer.setClearColor(0x000000, 0)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(40, 1, .1, 100)
    const treeGroup = new THREE.Group()
    scene.add(treeGroup)
    scene.add(new THREE.HemisphereLight(0xfff3db, 0x18384a, 2))
    const light = new THREE.PointLight(0xffe1a0, 40, 18)
    light.position.set(2, 4, 5)
    scene.add(light)

    const dotCanvas = document.createElement('canvas')
    dotCanvas.width = dotCanvas.height = 64
    const ctx = dotCanvas.getContext('2d')!
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, 'white'); gradient.addColorStop(.18, '#fff'); gradient.addColorStop(.4, '#ffffff88'); gradient.addColorStop(1, '#ffffff00')
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64)
    const sprite = new THREE.CanvasTexture(dotCanvas)
    const count = innerWidth < 700 ? 3400 : 6200
    const layout = particleLayouts(count)
    const positions = layout.tree.slice()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage))
    const colors = new Float32Array(count * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const material = new THREE.PointsMaterial({ size: .055, map: sprite, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .88 })
    treeGroup.add(new THREE.Points(geometry, material))

    const ribbonPositions = new Float32Array(900 * 3)
    for (let i = 0; i < 900; i++) {
      const t = i / 899
      const a = t * Math.PI * 2 * 5
      ribbonPositions.set([Math.cos(a) * (t * 2.18 + .05), 2.65 - t * 5.15, Math.sin(a) * (t * 2.18 + .05)], i * 3)
    }
    const ribbonGeometry = new THREE.BufferGeometry()
    ribbonGeometry.setAttribute('position', new THREE.BufferAttribute(ribbonPositions, 3))
    const ribbonMaterial = new THREE.PointsMaterial({ color: '#ffe6aa', map: sprite, size: .08, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    treeGroup.add(new THREE.Points(ribbonGeometry, ribbonMaterial))

    const ornamentGeo = new THREE.SphereGeometry(.075, 12, 8)
    const ornamentMat = new THREE.MeshStandardMaterial({ color: themes.gold.ball, metalness: .7, roughness: .25 })
    const ornaments = new THREE.InstancedMesh(ornamentGeo, ornamentMat, 64)
    const dummy = new THREE.Object3D()
    const random = randomSequence(18)
    for (let i = 0; i < 64; i++) {
      const t = .2 + random() * .78, a = random() * Math.PI * 2
      dummy.position.set(Math.cos(a) * t * 2.1, 2.65 - t * 5.15, Math.sin(a) * t * 2.1)
      dummy.scale.setScalar(.7 + random() * .8); dummy.updateMatrix(); ornaments.setMatrixAt(i, dummy.matrix)
    }
    treeGroup.add(ornaments)
    const ringGeo = new THREE.RingGeometry(2.25, 2.27, 100)
    const ringMat = new THREE.MeshBasicMaterial({ color: '#e8c98b', side: THREE.DoubleSide, transparent: true, opacity: .25 })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = -Math.PI / 2; ring.position.y = -2.67; scene.add(ring)
    let width = 1, height = 1
    const resize = () => { width = container.clientWidth; height = container.clientHeight; renderer.setSize(width, height); camera.aspect = width / height; camera.updateProjectionMatrix() }
    const observer = new ResizeObserver(resize); observer.observe(container); resize()
    let yaw = 0, pitch = 0, autoRotate = true, lastReset = props.reset
    let pointer: { id: number; x: number; y: number; moved: boolean } | null = null
    const down = (event: PointerEvent) => {
      if (latest.current.paused || event.button !== 0) return
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
      suppressClick.current = false
    }
    const move = (event: PointerEvent) => {
      if (!pointer || pointer.id !== event.pointerId || latest.current.paused) return
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y
      if (!pointer.moved && Math.hypot(dx, dy) < 7) return
      pointer.moved = true; suppressClick.current = true; autoRotate = false
      container.setPointerCapture(event.pointerId)
      yaw += dx * .006; pitch = THREE.MathUtils.clamp(pitch + dy * .004, -.3, .3)
      pointer.x = event.clientX; pointer.y = event.clientY
    }
    const up = () => { pointer = null }
    const wheel = (event: WheelEvent) => { if (latest.current.paused) return; event.preventDefault(); autoRotate = false; latest.current.onZoom(event.deltaY > 0 ? -.06 : .06) }
    let contextLost = false
    const lost = (event: Event) => { event.preventDefault(); contextLost = true; setFailed(true); latest.current.onAvailability(false); cancelAnimationFrame(frame) }
    container.addEventListener('pointerdown', down); container.addEventListener('pointermove', move); window.addEventListener('pointerup', up); container.addEventListener('pointercancel', up); container.addEventListener('wheel', wheel, { passive: false }); renderer.domElement.addEventListener('webglcontextlost', lost)
    const vector = new THREE.Vector3()
    const treePhoto = new THREE.Vector3(), galaxyPhoto = new THREE.Vector3()
    let frame = 0, lastTime = 0, mix = 0, targetMix = 0, activeTheme = '', lastLayoutRequest = props.layoutRequest
    const clearAim = () => buttons.current.forEach(button => button.removeAttribute('data-gesture-selected'))
    props.control.current = {
      snapshot: () => ({ morph: mix, yaw }),
      freeze: () => { targetMix = mix; autoRotate = false },
      morph: value => { if (!latest.current.paused) { mix = targetMix = THREE.MathUtils.clamp(value, 0, 1); autoRotate = false } },
      rotate: value => { if (!latest.current.paused) { yaw = value; autoRotate = false } },
      clearAim,
      aim: (x, y) => {
        const rect = container.getBoundingClientRect()
        const px = rect.left + THREE.MathUtils.clamp((x - .12) / .76, 0, 1) * rect.width
        const py = rect.top + THREE.MathUtils.clamp((y - .12) / .76, 0, 1) * rect.height
        const element = document.elementFromPoint(px, py)?.closest<HTMLButtonElement>('.scene-photo')
        clearAim()
        const index = latest.current.photos.findIndex(photo => buttons.current.get(photo.id) === element)
        if (index >= 0) element?.setAttribute('data-gesture-selected', 'true')
        return { x: px, y: py, index: index >= 0 ? index : null }
      },
    }
    const project = (position: THREE.Vector3, element: HTMLElement, isStar = false) => {
      vector.copy(position)
      if (isStar) vector.applyMatrix4(treeGroup.matrixWorld)
      const depth = vector.z
      vector.project(camera)
      const scale = THREE.MathUtils.clamp((1 + depth * .045) * latest.current.zoom * (width < 500 ? .72 : 1), .5, 1.5)
      element.style.transform = `translate(-50%, -50%) translate(${(vector.x + 1) * width / 2}px, ${(1 - vector.y) * height / 2}px) scale(${scale})`
      element.style.zIndex = String(Math.round(100 + depth * 10))
      element.style.opacity = isStar ? String(1 - mix) : String(depth < -.5 ? .68 : 1)
    }
    const starPosition = new THREE.Vector3(0, 2.95, 0)
    const tick = (time: number) => {
      if (contextLost) return
      frame = requestAnimationFrame(tick)
      const dt = Math.min((time - lastTime) / 1000, .05); lastTime = time
      if (document.hidden) return
      const current = latest.current
      if (lastLayoutRequest !== current.layoutRequest) { targetMix = current.mode === 'GALAXY' ? 1 : 0; lastLayoutRequest = current.layoutRequest }
      if (lastReset !== current.reset) { yaw = pitch = 0; autoRotate = true; lastReset = current.reset }
      if (activeTheme !== current.theme) {
        activeTheme = current.theme
        const palette = themes[current.theme], a = new THREE.Color(palette.leaf), b = new THREE.Color(palette.light), color = new THREE.Color()
        for (let i = 0; i < count; i++) { color.copy(a).lerp(b, i % 7 === 0 ? .85 : (i % 11) * .032); color.toArray(colors, i * 3) }
        geometry.attributes.color.needsUpdate = true; ribbonMaterial.color.set(palette.light); ornamentMat.color.set(palette.ball); ringMat.color.set(palette.light)
      }
      if (!current.paused) {
        const blend = current.reduced ? 1 : 1 - Math.exp(-dt * 3.8)
        mix += (targetMix - mix) * blend
        if (autoRotate && !current.reduced && mix < .01) yaw += dt * .055
        treeGroup.rotation.set(pitch, yaw, 0)
        for (let i = 0; i < positions.length; i++) positions[i] = layout.tree[i] * (1 - mix) + layout.galaxy[i] * mix
        geometry.attributes.position.needsUpdate = true
        ribbonMaterial.opacity = 1 - mix; ornaments.visible = mix < .5
      }
      const fit = Math.max(3.85, 3.65 / camera.aspect) / Math.tan(THREE.MathUtils.degToRad(20))
      camera.position.set(0, .2, fit / current.zoom); camera.lookAt(0, .1, 0); camera.updateMatrixWorld()
      treeGroup.updateMatrixWorld(true)
      current.photos.forEach((photo, index) => {
        const element = buttons.current.get(photo.id)
        if (!element) return
        treePhoto.set(...photoPosition(index, current.photos.length, 'TREE'))
        galaxyPhoto.set(...photoPosition(index, current.photos.length, 'GALAXY'))
        treePhoto.lerp(galaxyPhoto, mix).applyMatrix4(treeGroup.matrixWorld)
        project(treePhoto, element)
      })
      if (starButton.current) { project(starPosition, starButton.current, true); starButton.current.style.pointerEvents = mix < .5 ? 'auto' : 'none'; starButton.current.tabIndex = mix < .5 ? 0 : -1 }
      renderer.render(scene, camera)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      props.control.current = null
      cancelAnimationFrame(frame); observer.disconnect()
      container.removeEventListener('pointerdown', down); container.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); container.removeEventListener('pointercancel', up); container.removeEventListener('wheel', wheel); renderer.domElement.removeEventListener('webglcontextlost', lost)
      geometry.dispose(); material.dispose(); sprite.dispose(); ribbonGeometry.dispose(); ribbonMaterial.dispose(); ornamentGeo.dispose(); ornamentMat.dispose(); ringGeo.dispose(); ringMat.dispose(); renderer.dispose(); renderer.domElement.remove()
    }
    // The renderer persists; changing controls and photos are read from latest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={host} className={`memory-scene ${failed ? 'scene-fallback' : ''}`} aria-label="可旋转的立体圣诞树">
    <Snowfall enabled={props.snowEnabled} paused={props.paused} reduced={props.reduced} />
    {failed && <p className="fallback-note">当前设备无法显示立体场景，仍可点击照片浏览相册。</p>}
    {!failed && <button ref={starButton} className="tree-top-star" aria-label="点击树顶星星展开回忆" tabIndex={props.mode === 'TREE' ? 0 : -1} style={{ pointerEvents: props.mode === 'TREE' ? 'auto' : 'none' }} onClick={() => { if (!suppressClick.current) props.onToggle() }}><Star size={44} fill="currentColor" /></button>}
    {props.photos.map((photo, index) => <button key={photo.id} ref={element => { if (element) buttons.current.set(photo.id, element); else buttons.current.delete(photo.id) }} className="scene-photo" aria-label={`查看${photo.title || '未命名回忆'}`} onClick={() => { if (!suppressClick.current) props.onOpen(index) }}>
      <img draggable={false} src={photo.src} alt={photo.alt} onError={event => { event.currentTarget.style.opacity = '.2' }} /><span>{photo.title || '未命名回忆'}</span>
    </button>)}
  </div>
}
