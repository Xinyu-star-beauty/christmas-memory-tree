import type { HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision'

export function cameraError(error: unknown) {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return '摄像头权限未开启。请在浏览器地址栏允许摄像头，或继续使用鼠标操作。'
  if (name === 'NotFoundError') return '没有找到摄像头。连接摄像头后重试，或继续使用鼠标操作。'
  if (name === 'NotReadableError') return '摄像头可能被其他应用占用。关闭占用它的应用后重试。'
  return error instanceof Error ? error.message : '手势暂时不可用，请重试或继续使用鼠标操作。'
}

/** One instance owns one attempt, including resources that arrive after cancellation. */
export class CameraSession {
  private stopped = false
  private stream: MediaStream | null = null
  private detector: HandLandmarker | null = null
  private frame = 0
  private abort = new AbortController()
  private video: HTMLVideoElement | null = null
  stop() {
    this.stopped = true
    this.abort.abort()
    cancelAnimationFrame(this.frame)
    this.stream?.getTracks().forEach(track => track.stop())
    if (this.video && this.video.srcObject === this.stream) { this.video.pause(); this.video.srcObject = null }
    this.detector?.close()
    this.detector = null; this.stream = null
  }
  async start(video: HTMLVideoElement, status: (message: string) => void, onFrame: (result: HandLandmarkerResult, time: number) => void, onError: (error: unknown) => void) {
    this.video = video
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('摄像头需要在 localhost 或 HTTPS 页面使用。当前仍可用鼠标浏览相册。')
    status('等待摄像头授权 · 只在本机识别')
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false })
      if (this.stopped) { stream.getTracks().forEach(track => track.stop()); return }
      this.stream = stream
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => { if (!this.stopped) { this.stop(); onError(new Error('摄像头已断开，请重新开启手势。')) } }, { once: true }))
      video.srcObject = stream
      status('正在准备手部识别 · 首次加载约需片刻')
      const deadline = new Promise<never>((_, reject) => { timeout = setTimeout(() => { this.stop(); reject(new Error('识别资源加载超时，请重试。')) }, 45000) })
      const initialize = async () => {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
        if (this.stopped) return
        const base = `${import.meta.env.BASE_URL}hand-tracking/`
        const response = await fetch(`${base}hand_landmarker.task`, { signal: this.abort.signal })
        if (!response.ok) throw new Error('手部识别模型加载失败，请检查网络或本地资源后重试。')
        const modelAssetBuffer = new Uint8Array(await response.arrayBuffer())
        const files = await FilesetResolver.forVisionTasks(`${base}wasm`)
        if (this.stopped) return
        const detector = await HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetBuffer, delegate: 'CPU' },
          runningMode: 'VIDEO', numHands: 2,
          minHandDetectionConfidence: .65, minHandPresenceConfidence: .65, minTrackingConfidence: .65,
        })
        if (this.stopped) { detector.close(); return }
        this.detector = detector
        await video.play()
      }
      await Promise.race([initialize(), deadline])
      clearTimeout(timeout)
      if (this.stopped) return
      status('等待手部 · 请将双手放入镜头')
      let lastVideo = -1, lastTime = 0, slowFrames = 0
      const tick = (now: number) => {
        if (this.stopped) return
        try {
          if (video.readyState >= 2 && video.currentTime !== lastVideo && now - lastTime >= 50) {
            lastVideo = video.currentTime; lastTime = now
            const start = performance.now()
            const result = this.detector!.detectForVideo(video, now)
            slowFrames = performance.now() - start > 160 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
            if (slowFrames > 20) throw new Error('这台设备识别较慢，已暂停摄像头。可关闭其他程序后重试，或使用鼠标与触控。')
            onFrame(result, now)
          }
          this.frame = requestAnimationFrame(tick)
        } catch (error) { this.stop(); onError(error) }
      }
      this.frame = requestAnimationFrame(tick)
    } catch (error) { this.stop(); throw error }
    finally { clearTimeout(timeout) }
  }
}
