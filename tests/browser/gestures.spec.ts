import { test, expect, type Page } from '@playwright/test'

// Synthetic canvas input: the tests never open a physical camera or use private photos.
async function fakeCamera(page: Page, delay = 0) {
  await page.addInitScript(({ delay }) => {
    const state = { calls: 0, stopped: 0, live: 0 }
    Object.assign(window, { cameraTest: state, detectionTest: { landmarks: [], handedness: [] } })
    navigator.mediaDevices.getUserMedia = async () => {
      state.calls++
      if (delay) await new Promise(resolve => setTimeout(resolve, delay))
      const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240
      const ctx = canvas.getContext('2d')!
      const draw = () => { ctx.fillStyle = '#183545'; ctx.fillRect(0, 0, 320, 240); ctx.fillStyle = '#fff'; ctx.fillRect(Math.random() * 320, 100, 5, 5) }
      draw()
      const timer = setInterval(draw, 50), stream = canvas.captureStream(20)
      state.live++
      for (const track of stream.getTracks()) {
        const original = track.stop.bind(track)
        let stopped = false
        track.stop = () => { if (!stopped) { stopped = true; state.stopped++; state.live--; clearInterval(timer) }; original() }
      }
      return stream
    }
  }, { delay })
}

async function fakeDetector(page: Page) {
  await page.route('**/*mediapipe_tasks-vision.js*', route => route.fulfill({ contentType: 'text/javascript', body: `
    export const FilesetResolver = { forVisionTasks: async () => ({}) };
    export class HandLandmarker {
      static async createFromOptions() { return new HandLandmarker() }
      detectForVideo() { return window.detectionTest }
      close() {}
    }
  ` }))
}

async function start(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('button', { name: '开启手势', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '开启手势', exact: true }).click()
  await expect(page.getByRole('button', { name: '关闭手势', exact: true })).toBeVisible({ timeout: 45000 })
}

test('desktop manual navigation, zoom, keyboard, and mobile controls remain usable', async ({ page }, testInfo) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await page.goto('/')
  await page.getByRole('button', { name: '展开回忆', exact: true }).click()
  await expect(page.getByRole('button', { name: '聚成圣诞树', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '查看冬日散步', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: '放大照片', exact: true }).click()
  await expect(page.locator('.photo-zoom')).toContainText('125%')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('dialog')).toHaveAttribute('aria-label', '厨房的灯')
  await expect(page.locator('.photo-zoom')).toContainText('100%')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('desktop.png'), animations: 'disabled' })
  await page.setViewportSize({ width: 360, height: 800 })
  await expect(page.getByRole('button', { name: '开启手势', exact: true })).toBeInViewport()
  await page.getByRole('button', { name: '动作指南' }).click()
  await expect(page.locator('.gesture-guide')).toBeVisible()
  await page.getByRole('button', { name: '动作指南' }).click()
  await page.getByRole('button', { name: '查看冬日散步', exact: true }).click()
  await expect(page.getByRole('button', { name: '关闭照片', exact: true })).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('mobile-focus.png'), animations: 'disabled' })
  expect(errors).toEqual([])
})

test('permission refusal reports recovery and does not block the album', async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denied', 'NotAllowedError') } })
  await page.goto('/')
  await page.getByRole('button', { name: '开启手势', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('权限未开启')
  await page.getByRole('button', { name: '查看冬日散步', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('cancel before permission resolves stops the late stream and keeps camera off', async ({ page }) => {
  await fakeCamera(page, 1200)
  await page.goto('/')
  await page.getByRole('button', { name: '开启手势', exact: true }).click()
  await page.getByRole('button', { name: '取消开启', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as any).cameraTest.stopped)).toBe(1)
  await expect(page.getByRole('button', { name: '开启手势', exact: true })).toBeVisible()
  expect(await page.evaluate(() => (window as any).cameraTest.live)).toBe(0)
})

test('model failure releases the stream and offers retry', async ({ page }) => {
  await fakeCamera(page); await fakeDetector(page)
  await page.route('**/hand_landmarker.task', route => route.fulfill({ status: 503, body: '' }))
  await page.goto('/')
  await page.getByRole('button', { name: '开启手势', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('模型加载失败')
  expect(await page.evaluate(() => (window as any).cameraTest.live)).toBe(0)
})

test('real bundled model and WASM run locally on synthetic video and release on close', async ({ page }) => {
  await fakeCamera(page)
  const external: string[] = []
  page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:5173') && !request.url().startsWith('data:')) external.push(request.url()) })
  await start(page)
  await expect(page.locator('.gesture-status')).toContainText('等待手部')
  await page.getByRole('button', { name: '关闭手势', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as any).cameraTest.live)).toBe(0)
  expect(external).toEqual([])
})

function syntheticHand(x: number, pose = 'open') {
  const p = Array.from({ length: 21 }, () => ({ x, y: .5, z: 0 }))
  p[0] = { x, y: .8, z: 0 }; p[5] = { x: x - .05, y: .6, z: 0 }; p[9] = { x, y: .6, z: 0 }; p[17] = { x: x + .05, y: .6, z: 0 }
  p[4] = { x: x - .15, y: .5, z: 0 }
  for (const tip of [8, 12, 16, 20]) { p[tip] = { x: x + (tip - 14) * .01, y: pose === 'neutral' ? .7 : .25, z: 0 }; p[tip - 2] = { x: p[tip].x, y: .5, z: 0 } }
  if (pose === 'pinch') p[4] = { ...p[8], x: p[8].x + .02 }
  return p
}

async function setHands(page: Page, xs: number[], pose = 'open') {
  await page.evaluate(detection => { (window as any).detectionTest = detection }, {
    landmarks: xs.map(x => syntheticHand(x, pose)), handedness: xs.map((_, i) => [{ categoryName: i ? 'Right' : 'Left', score: .99 }]),
  })
}

test('synthetic two hands drive real scene morph, photo zoom, return and background shutdown', async ({ page }) => {
  await fakeCamera(page); await fakeDetector(page); await start(page)
  await setHands(page, [.4, .6])
  await expect(page.locator('.gesture-status')).toContainText('展开回忆 0%')
  const before = await page.locator('.scene-photo').first().getAttribute('style')
  await setHands(page, [.2, .8])
  await expect(page.locator('.gesture-status')).toContainText('展开回忆 100%')
  expect(await page.locator('.scene-photo').first().getAttribute('style')).not.toBe(before)
  await setHands(page, [], 'neutral')
  await page.getByRole('button', { name: '查看冬日散步', exact: true }).click()
  await setHands(page, [.4, .6], 'neutral')
  await expect(page.locator('.gesture-status')).toContainText('双手捏合缩放')
  await setHands(page, [.4, .6], 'pinch')
  await expect(page.locator('.gesture-status')).toContainText('照片 100%')
  await setHands(page, [.2, .8], 'pinch')
  await expect(page.locator('.photo-zoom')).toContainText('300%')
  await setHands(page, [.2, .8], 'neutral')
  await expect(page.locator('.gesture-status')).toContainText('双手捏合缩放')
  await setHands(page, [.2, .8])
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Simulates visibility loss without activating a physical camera.
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect(page.getByRole('button', { name: '开启手势', exact: true })).toBeVisible()
  expect(await page.evaluate(() => (window as any).cameraTest.live)).toBe(0)
})

test('graphics context loss stops camera and leaves the ordinary photo browser working', async ({ page }) => {
  await fakeCamera(page); await fakeDetector(page); await start(page)
  await page.evaluate(() => {
    const canvas = document.querySelector('.memory-scene > canvas') as HTMLCanvasElement
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
  })
  await expect(page.locator('.fallback-note')).toBeVisible()
  await expect(page.getByRole('button', { name: '开启手势', exact: true })).toBeDisabled()
  expect(await page.evaluate(() => (window as any).cameraTest.live)).toBe(0)
  await page.getByRole('button', { name: '查看冬日散步', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('pointing at a visible card highlights it and pinch opens that same photo', async ({ page }) => {
  await fakeCamera(page); await fakeDetector(page); await start(page)
  await page.getByRole('button', { name: '打开设置' }).click()
  await page.getByText('减少动态效果', { exact: true }).click()
  await expect(page.getByRole('checkbox', { name: /减少动态效果/ })).toBeChecked()
  await page.getByRole('button', { name: '关闭设置' }).click()
  await page.getByRole('button', { name: '展开回忆', exact: true }).click()
  await expect(page.getByRole('button', { name: '聚成圣诞树', exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const scene = document.querySelector('.memory-scene')!.getBoundingClientRect()
    const photo = document.querySelector('.scene-photo')!.getBoundingClientRect()
    return (photo.x + photo.width / 2 - scene.x) / scene.width
  })).toBeLessThan(.4)
  const target = await page.evaluate(() => {
    const scene = document.querySelector('.memory-scene')!.getBoundingClientRect()
    const photo = document.querySelector('.scene-photo')!.getBoundingClientRect()
    return { x: 1 - (((photo.x + photo.width / 2 - scene.x) / scene.width) * .76 + .12), y: ((photo.y + photo.height / 2 - scene.y) / scene.height) * .76 + .12 }
  })
  const points = syntheticHand(target.x, 'neutral')
  points[8] = { ...target, z: 0 }; points[6] = { x: target.x, y: .65, z: 0 }
  const detection = { landmarks: [points], handedness: [[{ categoryName: 'Right', score: .99 }]] }
  await page.evaluate(value => { (window as any).detectionTest = value }, detection)
  await expect(page.locator('.scene-photo[data-gesture-selected]')).toHaveAttribute('aria-label', '查看冬日散步')
  points[4] = { ...points[8], x: points[8].x + .02 }
  await page.evaluate(value => { (window as any).detectionTest = value }, detection)
  await expect(page.getByRole('dialog')).toHaveAttribute('aria-label', '冬日散步')
  await page.getByRole('button', { name: '关闭手势', exact: true }).click()
  expect(await page.evaluate(() => (window as any).cameraTest.live)).toBe(0)
})
