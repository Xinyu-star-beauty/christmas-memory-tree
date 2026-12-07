import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Expand, ImagePlus, List, Maximize2, Minus, Pencil, Plus, Search, Sparkles, Star, Trash2, Upload, X, RotateCcw } from 'lucide-react'
import './styles.css'
import './scene/scene.css'
import MemoryScene, { themes, type Theme, type SceneController } from './scene/MemoryScene'
import MusicControl from './components/MusicControl'
import GesturePanel from './features/gestures/GesturePanel'

type Mode = 'TREE' | 'GALAXY'
type Photo = {
  id: string
  title: string
  date: string
  caption: string
  alt: string
  src: string
  accent: string
  order: number
  isDemo?: boolean
}

const STORAGE_KEY = 'memory-tree-photos-v1'

const demoPhotos: Photo[] = [
  { id: 'demo-1', title: '冬日散步', date: '2025.12.24', caption: '风把雪吹成了细碎的光。我们走了很久，最后在街角买到两杯热可可。', alt: '冬日街道与暖色灯光', src: makePoster('#263a58', '#d9b775', 'WINTER\nWALK'), accent: '#d9b775', order: 0, isDemo: true },
  { id: 'demo-2', title: '厨房的灯', date: '2025.11.08', caption: '第一次一起做饭，盐放多了，但那盏灯很好看。', alt: '暖黄灯光下的厨房', src: makePoster('#46333a', '#edcf9b', 'KITCHEN\nLIGHT'), accent: '#edcf9b', order: 1, isDemo: true },
  { id: 'demo-3', title: '去看海吧', date: '2025.09.17', caption: '海浪把下午拉得很长，长到足够我们把所有近况都聊完。', alt: '海边与金色天空', src: makePoster('#1f465c', '#f2d19d', 'SEE\nTHE SEA'), accent: '#f2d19d', order: 2, isDemo: true },
  { id: 'demo-4', title: '一场小雨', date: '2025.07.02', caption: '没有带伞，只好躲在便利店门口，看雨落在霓虹里。', alt: '雨夜中的霓虹灯', src: makePoster('#342840', '#d99b93', 'SOFT\nRAIN'), accent: '#d99b93', order: 3, isDemo: true },
  { id: 'demo-5', title: '晚餐之后', date: '2025.05.19', caption: '散步回家的路上，月亮刚好落在树梢。', alt: '夜晚树梢与月亮', src: makePoster('#193c40', '#e3c88d', 'AFTER\nDINNER'), accent: '#e3c88d', order: 4, isDemo: true },
  { id: 'demo-6', title: '夏天的风', date: '2025.04.12', caption: '窗帘被风吹起来的那一刻，房间突然变得像一艘船。', alt: '被风吹起的白色窗帘', src: makePoster('#44616b', '#f6e8c8', 'SUMMER\nBREEZE'), accent: '#f6e8c8', order: 5, isDemo: true },
]

function makePoster(background: string, foreground: string, text: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${background}"/><stop offset="1" stop-color="#07111f"/></linearGradient><radialGradient id="r"><stop stop-color="${foreground}" stop-opacity=".92"/><stop offset="1" stop-color="${foreground}" stop-opacity="0"/></radialGradient></defs><rect width="800" height="1000" fill="url(#g)"/><circle cx="170" cy="220" r="240" fill="url(#r)" opacity=".52"/><circle cx="650" cy="700" r="330" fill="url(#r)" opacity=".25"/><path d="M0 760 Q220 640 410 780T800 700V1000H0Z" fill="#07111f" opacity=".48"/><circle cx="630" cy="190" r="7" fill="${foreground}"/><circle cx="710" cy="280" r="4" fill="${foreground}"/><circle cx="110" cy="480" r="5" fill="${foreground}"/><text x="64" y="860" fill="${foreground}" font-size="36" font-family="Arial, sans-serif" letter-spacing="10" opacity=".9">${text.split('\n')[0]}</text><text x="64" y="910" fill="${foreground}" font-size="36" font-family="Arial, sans-serif" letter-spacing="10" opacity=".9">${text.split('\n')[1]}</text></svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

function loadPhotos(): Photo[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : demoPhotos
  } catch { return demoPhotos }
}

function App() {
  const [photos, setPhotos] = useState<Photo[]>(loadPhotos)
  const [mode, setMode] = useState<Mode>('TREE')
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  const [photoScale, setPhotoScale] = useState(1)
  const [layoutRequest, setLayoutRequest] = useState(0)
  const [sceneAvailable, setSceneAvailable] = useState(false)
  const sceneControl = useRef<SceneController | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [snowEnabled, setSnowEnabled] = useState(true)
  const [showSaved, setShowSaved] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [theme, setTheme] = useState<Theme>('gold')
  const [zoom, setZoom] = useState(1)
  const [reset, setReset] = useState(0)
  const changeZoom = (delta: number) => setZoom(value => Math.max(.7, Math.min(1.35, value + delta)))
  const fileRef = useRef<HTMLInputElement>(null)
  const openPhoto = useCallback((index: number) => {
    sceneControl.current?.freeze()
    setPhotoScale(1); setFocusIndex(index)
  }, [])
  const navigatePhoto = useCallback((delta: -1 | 1) => {
    if (focusIndex === null || focusIndex + delta < 0 || focusIndex + delta >= photos.length) return false
    setPhotoScale(1); setFocusIndex(focusIndex + delta)
    return true
  }, [focusIndex, photos.length])
  const toggleMode = useCallback(() => {
    const next = (sceneControl.current?.snapshot().morph ?? (mode === 'TREE' ? 0 : 1)) >= .5 ? 'TREE' : 'GALAXY'
    setMode(next); setLayoutRequest(value => value + 1)
  }, [mode])

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(photos)); setSaveError('') }
    catch { setSaveError('本次可查看，刷新后可能丢失。浏览器存储空间不足，请减少照片大小。') }
  }, [photos])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return
      if (focusIndex !== null) {
        if (event.key === 'Escape') setFocusIndex(null)
        if (event.key === 'ArrowRight') { event.preventDefault(); navigatePhoto(1) }
        if (event.key === 'ArrowLeft') { event.preventDefault(); navigatePhoto(-1) }
        if (event.key === '+' || event.key === '=') setPhotoScale(value => Math.min(3, value + .25))
        if (event.key === '-') setPhotoScale(value => Math.max(1, value - .25))
        if (event.key === '0') setPhotoScale(1)
        return
      }
      if (event.key === 'Escape') { setLibraryOpen(false); setSettingsOpen(false) }
      if (!libraryOpen && !settingsOpen && event.target === document.body && event.key === ' ') { event.preventDefault(); toggleMode() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focusIndex, navigatePhoto, toggleMode, libraryOpen, settingsOpen])

  const activePhoto = focusIndex === null ? null : photos[focusIndex]
  const resetView = () => { setReset(value => value + 1); setZoom(1) }

  const importFiles = async (files: FileList | null) => {
    if (!files) return
    const available = Math.max(0, 30 - photos.filter(photo => !photo.isDemo).length)
    const incoming = Array.from(files).slice(0, available)
    const added = await Promise.all(incoming.filter(file => file.type.startsWith('image/')).map(fileToPhoto))
    if (added.length) {
      setPhotos(current => [...current.filter(photo => !photo.isDemo), ...added].map((photo, index) => ({ ...photo, order: index })))
      setShowSaved(true)
      window.setTimeout(() => setShowSaved(false), 2400)
    }
  }

  const removePhoto = (id: string) => {
    setPhotos(current => current.filter(photo => photo.id !== id).map((photo, index) => ({ ...photo, order: index })))
    setFocusIndex(null)
  }

  const updatePhoto = (updated: Photo) => {
    setPhotos(current => current.map(photo => photo.id === updated.id ? updated : photo))
    setShowSaved(true)
    window.setTimeout(() => setShowSaved(false), 1800)
  }

  return <main className={`app theme-${theme} ${reducedMotion ? 'reduced-motion' : ''}`}>
    <div className="ambient ambient-one" /><div className="ambient ambient-two" />
    <header className="topbar">
      <div className="brand"><span className="brand-mark"><Star size={16} fill="currentColor" /></span><span>MEMORY TREE</span></div>
      <div className="top-actions"><button className="quiet-button" onClick={() => setLibraryOpen(true)}><List size={16} />我的相册 <span className="count">{photos.length}</span></button><button className="icon-button" onClick={() => setSettingsOpen(true)} aria-label="打开设置"><Sparkles size={17} /></button></div>
    </header>

    <section className="intro"><p className="eyebrow">DECEMBER 2026 · A SMALL UNIVERSE</p><h1>每一颗星，都是<br /><em>我们的某一天。</em></h1><p className="intro-copy">把值得记住的瞬间，挂在一棵会呼吸的树上。</p></section>

    <section className="scene-shell" aria-label="圣诞回忆树场景">
      <MemoryScene photos={photos} mode={mode} layoutRequest={layoutRequest} control={sceneControl} onAvailability={setSceneAvailable} theme={theme} reduced={reducedMotion} paused={focusIndex !== null || libraryOpen || settingsOpen} snowEnabled={snowEnabled} zoom={zoom} reset={reset} onZoom={changeZoom} onOpen={openPhoto} onToggle={toggleMode} />
      <div className="scene-hint">拖动旋转 · 滚轮缩放 · 点击照片阅读</div>
      <div className="mode-label"><span className="mode-dot" />{mode === 'TREE' ? 'TREE · 回忆成树' : 'GALAXY · 回忆星河'}</div>
      {!photos.length && <p className="tree-empty">树还在，等你挂上第一段回忆。</p>}
    </section>
    <aside className="scene-options" aria-label="圣诞树外观与音乐">
      <p className="eyebrow">为这一刻，选一种光</p>
      <div className="theme-switch" aria-label="选择主题">{(Object.keys(themes) as Theme[]).map(key => <button key={key} aria-pressed={theme === key} onClick={() => setTheme(key)}><i style={{background: themes[key].leaf}} />{themes[key].label}</button>)}</div>
      <MusicControl />
    </aside>
    <div className="zoom-controls"><button aria-label="缩小圣诞树" disabled={zoom <= .7} onClick={() => changeZoom(-.1)}><Minus size={16} /></button><span>{Math.round(zoom * 100)}%</span><button aria-label="放大圣诞树" disabled={zoom >= 1.35} onClick={() => changeZoom(.1)}><Plus size={16} /></button></div>

    <nav className="controls" aria-label="场景控制">
      <button className="control-button primary" onClick={toggleMode}>{mode === 'TREE' ? <Expand size={17} /> : <ChevronLeft size={17} />}<span>{mode === 'TREE' ? '展开回忆' : '聚成圣诞树'}</span></button>
      <button className="control-button" aria-label="管理照片" onClick={() => setLibraryOpen(true)}><ImagePlus size={17} /><span>管理照片</span></button>
      <button className="control-button" aria-label="重置视角" onClick={resetView}><RotateCcw size={17} /><span>重置视角</span></button>
    </nav>

    <footer className="footer-note"><span>LOCAL MEMORY · 仅保存在此浏览器</span><span className="footer-line" /><span>MADE OF LITTLE MOMENTS</span></footer>

    {libraryOpen && <Library photos={photos} onClose={() => setLibraryOpen(false)} onOpen={index => { setLibraryOpen(false); openPhoto(index) }} onImport={importFiles} onRemove={removePhoto} onUpdate={updatePhoto} fileRef={fileRef} />}
    {settingsOpen && <Settings reducedMotion={reducedMotion} setReducedMotion={setReducedMotion} snowEnabled={snowEnabled} setSnowEnabled={setSnowEnabled} onClose={() => setSettingsOpen(false)} />}
    {activePhoto && <FocusModal photo={activePhoto} index={focusIndex!} total={photos.length} scale={photoScale} onScale={setPhotoScale} onClose={() => setFocusIndex(null)} onNext={() => navigatePhoto(1)} onPrev={() => navigatePhoto(-1)} onRemove={() => removePhoto(activePhoto.id)} />}
    <GesturePanel scene={sceneControl} available={sceneAvailable} blocked={libraryOpen || settingsOpen} reduced={reducedMotion} focusId={activePhoto?.id ?? null} scale={photoScale} onScale={setPhotoScale} onOpen={openPhoto} onClose={() => setFocusIndex(null)} onNavigate={navigatePhoto} onMorph={value => setMode(value >= .5 ? 'GALAXY' : 'TREE')} />
    {saveError ? <div className="toast" role="alert">{saveError}</div> : showSaved && <div className="toast" role="status"><span className="toast-check">✓</span>已保存到此浏览器</div>}
  </main>
}

async function fileToPhoto(file: File, index: number): Promise<Photo> {
  const src = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file) })
  return { id: `photo-${Date.now()}-${index}`, title: file.name.replace(/\.[^.]+$/, '').slice(0, 40), date: '', caption: '写下一点此刻的心情……', alt: file.name, src, accent: '#e8c98b', order: index }
}

function Library({ photos, onClose, onOpen, onImport, onRemove, onUpdate, fileRef }: { photos: Photo[]; onClose: () => void; onOpen: (index: number) => void; onImport: (files: FileList | null) => void; onRemove: (id: string) => void; onUpdate: (photo: Photo) => void; fileRef: React.RefObject<HTMLInputElement | null> }) {
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Photo | null>(null)
  const visible = photos.filter(photo => `${photo.title}${photo.caption}`.toLowerCase().includes(query.toLowerCase()))
  return <div className="overlay"><aside className="drawer library-drawer"><div className="drawer-head"><div><p className="eyebrow">YOUR COLLECTION</p><h2>我的相册 <span>{photos.length}</span></h2></div><button className="icon-button" onClick={onClose} aria-label="关闭相册"><X size={18} /></button></div><div className="library-tools"><label className="search-box"><Search size={16} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索回忆" /></label><button className="upload-button" onClick={() => fileRef.current?.click()}><Upload size={16} />导入照片</button><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={event => onImport(event.target.files)} /></div><div className="library-grid">{visible.map((photo) => { const index = photos.findIndex(item => item.id === photo.id); return <article className="library-card" key={photo.id}><button className="library-image" onClick={() => onOpen(index)}><img src={photo.src} alt={photo.alt} /><span className="view-badge"><Maximize2 size={14} /></span></button><div className="library-meta"><div><strong>{photo.title || '未命名回忆'}</strong><small>{photo.date || '尚未记录日期'}</small></div><div className="card-actions">{!photo.isDemo && <button className="delete-button" onClick={() => setEditing(photo)} aria-label={`编辑${photo.title}`}><Pencil size={14} /></button>}{!photo.isDemo && <button className="delete-button" onClick={() => onRemove(photo.id)} aria-label={`删除${photo.title}`}><Trash2 size={15} /></button>}</div></div></article> })}</div>{visible.length === 0 && <div className="empty-state"><ImagePlus size={30} /><p>还没有找到这段回忆</p></div>}<p className="drawer-footnote">照片不会离开此设备。清理浏览器数据或更换设备后，需要重新导入。</p>{editing && <PhotoEditor photo={editing} onClose={() => setEditing(null)} onSave={photo => { onUpdate(photo); setEditing(null) }} />}</aside></div>
}

function PhotoEditor({ photo, onClose, onSave }: { photo: Photo; onClose: () => void; onSave: (photo: Photo) => void }) {
  const [draft, setDraft] = useState(photo)
  const update = (key: 'title' | 'date' | 'caption' | 'alt', value: string) => setDraft(current => ({ ...current, [key]: value }))
  return <div className="editor-card"><div className="editor-head"><div><p className="eyebrow">EDIT MEMORY</p><h3>编辑回忆</h3></div><button className="icon-button" onClick={onClose} aria-label="关闭编辑"><X size={16} /></button></div><label>标题<input maxLength={40} value={draft.title} onChange={event => update('title', event.target.value)} /></label><label>日期<input type="date" value={draft.date} onChange={event => update('date', event.target.value)} /></label><label>留言<textarea maxLength={300} rows={4} value={draft.caption} onChange={event => update('caption', event.target.value)} /></label><label>图片说明<input maxLength={120} value={draft.alt} onChange={event => update('alt', event.target.value)} /></label><button className="save-edit" onClick={() => onSave(draft)}>保存修改</button></div>
}

function Settings({ reducedMotion, setReducedMotion, snowEnabled, setSnowEnabled, onClose }: { reducedMotion: boolean; setReducedMotion: (value: boolean) => void; snowEnabled: boolean; setSnowEnabled: (value: boolean) => void; onClose: () => void }) {
  return <div className="overlay"><aside className="drawer settings-drawer">
    <div className="drawer-head"><div><p className="eyebrow">SMALL DETAILS</p><h2>设置</h2></div><button className="icon-button" onClick={onClose} aria-label="关闭设置"><X size={18} /></button></div>
    <div className="settings-list">
      <label className="setting-row"><span><strong>飘雪</strong><small>三种主题都有细雪，阅读照片时暂停；减少动态效果优先</small></span><input aria-label="飘雪" type="checkbox" checked={snowEnabled} onChange={event => setSnowEnabled(event.target.checked)} /><i /></label>
      <label className="setting-row"><span><strong>减少动态效果</strong><small>关闭自动呼吸、旋转与飘雪</small></span><input type="checkbox" checked={reducedMotion} onChange={event => setReducedMotion(event.target.checked)} /><i /></label>
      <div className="setting-row static"><span><strong>保存位置</strong><small>此浏览器的本地存储</small></span><span className="status-pill">LOCAL</span></div>
      <div className="setting-row static"><span><strong>体验提示</strong><small>拖动场景旋转，点击照片进入阅读模式。键盘可用 ← → 切换，Esc 关闭。</small></span></div>
    </div>
    <div className="settings-quote"><Sparkles size={18} /><p>“有些日子不会消失，<br />它们只是换成了星星。”</p></div>
  </aside></div>
}

function FocusModal({ photo, index, total, scale, onScale, onClose, onNext, onPrev, onRemove }: { photo: Photo; index: number; total: number; scale: number; onScale: (scale: number) => void; onClose: () => void; onNext: () => void; onPrev: () => void; onRemove: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeButton.current?.focus({ preventScroll: true })
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const elements = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []), ...document.querySelectorAll<HTMLElement>('.gesture-panel button:not(:disabled)')]
      const index = elements.indexOf(document.activeElement as HTMLElement)
      event.preventDefault(); elements[(index + (event.shiftKey ? -1 : 1) + elements.length) % elements.length]?.focus()
    }
    document.addEventListener('keydown', trap)
    return () => { document.removeEventListener('keydown', trap); if (previous?.isConnected) previous.focus({ preventScroll: true }) }
  }, [])
  return <div ref={dialog} className="focus-overlay" role="dialog" aria-modal="true" aria-label={photo.title}>
    <button ref={closeButton} className="focus-close icon-button" onClick={onClose} aria-label="关闭照片"><X size={20} /></button>
    <div className="focus-counter">{String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</div>
    <button className="focus-nav focus-prev" disabled={index === 0} onClick={onPrev} aria-label="上一张"><ChevronLeft size={24} /></button>
    <div className="focus-card"><div className="focus-photo"><img src={photo.src} alt={photo.alt} style={{ transform: `scale(${scale})` }} /></div>
      <div className="focus-copy"><p className="eyebrow">A MEMORY TO KEEP</p><h2>{photo.title || '未命名回忆'}</h2><p className="focus-date">{photo.date || '日期留白'}</p><p className="focus-caption">{photo.caption || '还没有写下留言。'}</p>
        <div className="photo-zoom" aria-label="照片缩放"><button disabled={scale <= 1} aria-label="缩小照片" onClick={() => onScale(Math.max(1, scale - .25))}><Minus size={16} /></button><span>{Math.round(scale * 100)}%</span><button disabled={scale >= 3} aria-label="放大照片" onClick={() => onScale(Math.min(3, scale + .25))}><Plus size={16} /></button><button onClick={() => onScale(1)} aria-label="重置照片大小">适屏</button></div>
        <div className="focus-actions"><button disabled={index === 0} onClick={onPrev} aria-label="上一张"><ArrowLeft size={16} /></button><button disabled={index === total - 1} onClick={onNext} aria-label="下一张"><ArrowRight size={16} /></button><button className="remove-focus" onClick={onRemove}><Trash2 size={15} />移除</button></div>
      </div></div>
    <button className="focus-nav focus-next" disabled={index === total - 1} onClick={onNext} aria-label="下一张"><ChevronRight size={24} /></button>
    <div className="focus-tip">ESC 关闭 · ← → 切图 · + / − 缩放 · 0 适屏</div>
  </div>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
