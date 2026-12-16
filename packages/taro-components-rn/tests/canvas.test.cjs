// Run the raster operations against the CanvasKit implementation supplied by the
// exact version of Skia used in the native app. No fake canvas or pixel buffer.
const { before, test } = require('node:test')
const assert = require('node:assert/strict')
const { createRequire } = require('node:module')
const { resolve } = require('node:path')
const { readFileSync } = require('node:fs')
const ts = require('typescript')
const skia = createRequire(require.resolve('@shopify/react-native-skia/package.json'))
const root = resolve(__dirname, '../src/components/Canvas')
const modules = new Map()
function load(name) {
  if (modules.has(name)) return modules.get(name)
  const exports = {}
  modules.set(name, exports)
  const source = readFileSync(resolve(root, name + '.ts'), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  new Function('exports', 'require', outputText)(exports, load)
  return exports
}
let CanvasNode, bufferedContext
before(async () => {
  const kit = await skia('canvaskit-wasm/full')()
  const { JsiSkApi } = skia('./lib/commonjs/skia/web/JsiSkia.js')
  modules.set('@shopify/react-native-skia', { ...skia('./lib/commonjs/skia/types'), Skia: JsiSkApi(kit) })
  ;({ CanvasNode } = load('./surface'))
  ;({ bufferedContext } = load('./legacy'))
})
function setup(t) {
  const files = new Map()
  const node = new CanvasNode(40, 30, {
    save: (data, type) => {
      const path = 'wxfile://tmp/output.' + type
      files.set(path, data)
      return path
    },
    read: async (path) => {
      if (!files.has(path)) throw new Error('file not found')
      return files.get(path)
    }
  })
  t.after(() => node.release())
  const ctx = node.getContext('2d')
  const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data]
  return { ctx, node, pixel, files }
}
const transparent = [0, 0, 0, 0],
  red = [255, 0, 0, 255],
  blue = [0, 0, 255, 255]
test('direct 2D draws honor transforms, clips and state restoration', (t) => {
  const { ctx, node, pixel } = setup(t)
  assert.equal(node.getContext('2d'), ctx)
  assert.equal(node.getContext('webgl'), null)
  ctx.fillStyle = 'red'
  ctx.fillRect(0, 0, 40, 30)
  ctx.save()
  ctx.translate(10, 10)
  ctx.beginPath()
  ctx.arc(5, 5, 4, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = 'blue'
  ctx.fillRect(0, 0, 12, 12)
  ctx.restore()
  assert.deepEqual(pixel(15, 15), blue)
  assert.deepEqual(pixel(10, 10), red)
  ctx.clearRect(0, 0, 2, 2)
  assert.deepEqual(pixel(0, 0), transparent)
  ctx.fillRect(0, 0, 2, 2)
  assert.deepEqual(pixel(0, 0), red)
  node.width = 22
  assert.deepEqual(pixel(1, 1), transparent)
  assert.equal(ctx.fillStyle, '#000000')
})
test('RGBA replacement ignores transforms and does not include neighboring bytes', (t) => {
  const { ctx, pixel } = setup(t)
  ctx.fillStyle = 'red'
  ctx.fillRect(0, 0, 4, 4)
  ctx.globalAlpha = 0.25
  ctx.scale(2, 2)
  const bytes = new Uint8ClampedArray([77, ...transparent, ...blue, 99])
  ctx.putImageData({ data: bytes.subarray(1, 9), width: 2, height: 1 }, 1, 1)
  assert.deepEqual(pixel(1, 1), transparent)
  assert.deepEqual(pixel(2, 1), blue)
  assert.deepEqual(pixel(3, 1), red)
  assert.deepEqual([...ctx.getImageData(-1, 0, 2, 1).data], [...transparent, ...red])
  assert.throws(() => ctx.putImageData({ data: bytes, width: 3, height: 1 }, 0, 0))
  assert.throws(() => ctx.getImageData(0, 0, 100000, 200000))
})
test('legacy draw queues, preserves or clears, and delivers callbacks in submission order', async (t) => {
  const { node, pixel } = setup(t)
  const c = bufferedContext(node),
    seen = []
  c.setFillStyle('red')
  c.fillRect(0, 0, 4, 4)
  assert.deepEqual(pixel(0, 0), transparent)
  c.draw(false, () => seen.push(pixel(1, 1)))
  c.fillStyle = 'blue'
  c.fillRect(10, 0, 5, 5)
  c.draw(true, () => seen.push(pixel(1, 1), pixel(11, 1)))
  c.draw(false, () => seen.push(pixel(1, 1)))
  await node.settled()
  assert.deepEqual(seen, [red, red, blue, transparent])
})
test('crop, scale, re-decode and redraw a real PNG, export JPEG', async (t) => {
  const { ctx, node, files, pixel } = setup(t)
  ctx.fillStyle = 'blue'
  ctx.fillRect(8, 9, 5, 6)
  const { tempFilePath } = await node.export({ x: 8, y: 9, width: 5, height: 6, destWidth: 10, destHeight: 12 })
  assert.deepEqual([...files.get(tempFilePath).slice(0, 4)], [137, 80, 78, 71])
  const image = node.createImage()
  await new Promise((resolve, reject) => {
    image.onload = resolve
    image.onerror = reject
    image.src = tempFilePath
  })
  assert.deepEqual([image.width, image.height], [10, 12])
  ctx.drawImage(image, 0, 0)
  assert.deepEqual(pixel(4, 5), blue)
  assert.match(node.toDataURL(), /^data:image\/png;base64,iVBOR/)
  const jpg = await node.export({ fileType: 'jpg', quality: 0.8 })
  assert.deepEqual([...files.get(jpg.tempFilePath).slice(0, 2)], [255, 216])
  const c = bufferedContext(node)
  c.drawImage(tempFilePath, 10, 1, 6, 6)
  c.draw()
  await node.settled()
  assert.deepEqual(pixel(13, 4), blue)
  await assert.rejects(node.export({ x: 30, width: 11 }), /crop/)
})
test('gradients and alpha produce different colors across a rectangle', (t) => {
  const { ctx, pixel } = setup(t)
  const gradient = ctx.createLinearGradient(0, 0, 40, 0)
  gradient.addColorStop(0, 'red')
  gradient.addColorStop(1, 'blue')
  ctx.globalAlpha = 0.5
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 40, 30)
  assert.ok(pixel(0, 0)[0] > 245)
  assert.ok(pixel(39, 0)[2] > 245)
  assert.ok(Math.abs(pixel(20, 0)[3] - 128) <= 1)
})
test('offscreen drawImage supports scaling, clipping and the source rectangle overload', (t) => {
  const { ctx, node, pixel } = setup(t)
  const source = new CanvasNode(12, 4, {})
  t.after(() => source.release())
  const brush = source.getContext('2d')
  brush.fillStyle = 'red'
  brush.fillRect(0, 0, 6, 4)
  brush.fillStyle = 'blue'
  brush.fillRect(6, 0, 6, 4)
  ctx.drawImage(source, 6, 0, 6, 4, 0, 0, 12, 8)
  assert.deepEqual(pixel(4, 2), blue)
  assert.deepEqual(pixel(13, 2), transparent)
  const path = node.createPath2D()
  path.rect(2, 2, 6, 4)
  ctx.fillStyle = 'red'
  ctx.fill(path)
  assert.deepEqual(pixel(3, 3), red)
})
test('releasing a page drops buffered writes and stale image and animation callbacks', async (t) => {
  const { node } = setup(t)
  const c = bufferedContext(node),
    outcomes = []
  const image = node.createImage()
  image.onload = () => outcomes.push('loaded')
  image.onerror = () => outcomes.push('error')
  image.src = 'wxfile://tmp/missing'
  c.draw(false, () => outcomes.push('written'))
  node.release()
  await node.settled()
  await Promise.resolve()
  assert.deepEqual(outcomes, [])
  assert.equal(node.getContext('2d'), null)
  assert.throws(() => node.toDataURL(), /released/)
  assert.throws(() => node.requestAnimationFrame(() => {}), /released/)
})
test('current paths retain the original transform, standalone paths use the draw transform', (t) => {
  const { ctx, node, pixel } = setup(t)
  ctx.save()
  ctx.translate(10, 5)
  ctx.rect(0, 0, 6, 4)
  ctx.restore()
  ctx.fillStyle = 'blue'
  ctx.fill()
  assert.deepEqual(pixel(11, 6), blue)
  assert.deepEqual(pixel(1, 1), transparent)
  assert.equal(ctx.isPointInPath(11, 6), true)
  const local = node.createPath2D()
  local.rect(0, 0, 6, 4)
  ctx.translate(10, 15)
  ctx.fillStyle = 'red'
  ctx.fill(local)
  assert.deepEqual(pixel(11, 16), red)
  ctx.fill()
  assert.deepEqual(pixel(11, 6), red)
  assert.deepEqual(pixel(21, 21), transparent)
})
test('an old image decode cannot overwrite a resized canvas', async (t) => {
  const { ctx, node, files, pixel } = setup(t)
  ctx.fillStyle = 'red'
  ctx.fillRect(0, 0, 40, 30)
  const { tempFilePath } = await node.export({})
  let resolveFile
  const started = new Promise((resolve) => {
    node.files.read = () =>
      new Promise((done) => {
        resolveFile = done
        resolve()
      })
  })
  let notified = false
  const context = bufferedContext(node)
  context.drawImage(tempFilePath, 0, 0)
  context.draw(false, () => {
    notified = true
  })
  await started
  node.width = 20
  ctx.fillStyle = 'blue'
  ctx.fillRect(0, 0, 20, 30)
  resolveFile(files.get(tempFilePath))
  await node.settled()
  assert.deepEqual(pixel(10, 10), blue)
  assert.equal(notified, false)
})
test('legacy style getters, setters and saved state agree before draw', (t) => {
  const { node } = setup(t)
  const c = bufferedContext(node)
  c.setFillStyle('red')
  c.setFontSize(13)
  c.save()
  c.fillStyle = 'blue'
  c.setFontSize(19)
  c.restore()
  assert.equal(c.font, '13px sans-serif')
  assert.equal(c.fillStyle, 'red')
})

test('snapshot exports exact PNG and unpremultiplied RGBA, freezes a frame and drops stale captures', async t => {
  const { SnapshotNode } = load('../Snapshot/capture')
  const { node, ctx, files } = setup(t)
  const snap = new SnapshotNode(async () => node.snapshot(), node.files)
  snap.attach()
  snap.reset(node.width, node.height)
  ctx.fillStyle = 'red'
  ctx.fillRect(0, 0, 20, 30)
  const order = []
  const png = await snap.takeSnapshot({
    success: result => order.push(result.tempFilePath), complete: result => order.push(result.errMsg)
  })
  assert.deepEqual(order, ['wxfile://tmp/output.png', 'takeSnapshot:ok'])
  const data = await snap.takeSnapshot({ type: 'arraybuffer' })
  assert.ok(data.data instanceof ArrayBuffer)
  assert.deepEqual(new Uint8Array(data.data), files.get(png.tempFilePath))
  assert.match(await snap.freeze(), /^data:image\/png;base64,iVBOR/)
  ctx.fillStyle = 'blue'
  ctx.fillRect(0, 0, 40, 30)
  const raw = new Uint8Array((await snap.takeSnapshot({ type: 'arraybuffer', format: 'rgba' })).data)
  assert.equal(raw.length, 40 * 30 * 4)
  assert.deepEqual([...raw.slice(0, 4)], red)
  assert.deepEqual([...raw.slice(-4)], transparent)
  const frozen = await snap.takeSnapshot({ format: 'rgba' })
  assert.deepEqual(files.get(frozen.tempFilePath), raw)
  snap.reset(40, 30)
  const live = await snap.takeSnapshot({ format: 'rgba' })
  assert.deepEqual([...files.get(live.tempFilePath).slice(0, 4)], blue)
  const pending = snap.takeSnapshot({ fail: r => order.push(r.errMsg), complete: () => order.push('done') })
  snap.release()
  await assert.rejects(pending, { errMsg: 'takeSnapshot:fail snapshot released' })
  assert.deepEqual(order.slice(-2), ['takeSnapshot:fail snapshot released', 'done'])
  await assert.rejects(snap.takeSnapshot(), { errMsg: 'takeSnapshot:fail snapshot released' })
})

test('snapshot validates format before capture and refuses an obsolete layout', async () => {
  const { SnapshotNode } = load('../Snapshot/capture')
  let count = 0
  const snap = new SnapshotNode(async () => ({ dispose: () => { count++ } }), {})
  snap.attach()
  snap.reset(4, 2)
  await assert.rejects(snap.takeSnapshot({ format: 'jpg' }), { errMsg: 'takeSnapshot:fail invalid format' })
  await assert.rejects(snap.takeSnapshot({ type: 'string' }), { errMsg: 'takeSnapshot:fail invalid type' })
  const work = snap.takeSnapshot()
  snap.reset(2, 4)
  await assert.rejects(work, { errMsg: 'takeSnapshot:fail snapshot changed' })
  assert.equal(count, 1)
})

test('all crop scales stay exact, pan stays within the image and a pinch retains its focal point', () => {
  const { cropBox, cropScales, original, movePhoto, sourcePoint } = load('./photo')
  const size = { width: 720, height: 405 }
  assert.equal(cropScales.length, 7)
  for (const ratio of cropScales) {
    const [w, h] = ratio.split(':').map(Number)
    for (const turn of [0, 1, 2, 3]) {
      for (const mirror of [true, false]) {
        const initial = { ...original(ratio), turn, mirror }
        const box = cropBox(size, movePhoto(size, initial, { x: 0, y: 1 }, { x: 3, y: -3 }, 1.5))
        assert.equal(box.width * h, box.height * w)
        assert.equal(box.x, 0)
        assert.equal(box.y + box.height, box.fullHeight)
        const point = { x: box.width / 3, y: box.height / 2 }
        const { x, y } = sourcePoint(box, point)
        assert.ok(x >= 0 && x <= size.width && y >= 0 && y <= size.height)
        const [a, b, c, d, e, f] = box.matrix
        assert.ok(Math.abs(x * a + y * c + e - point.x) < 1e-8)
        assert.ok(Math.abs(x * b + y * d + f - point.y) < 1e-8)
      }
    }
  }
  const focus = { x: 0.25, y: 0.75 }
  const zoomed = cropBox(size, movePhoto(size, original(), focus, focus, 2))
  assert.ok(Math.abs(zoomed.x + zoomed.width * focus.x - size.width * focus.x) <= 0.5)
  assert.ok(Math.abs(zoomed.y + zoomed.height * focus.y - size.height * focus.y) <= 0.5)
})

test('photo preview and file export share rotation, mirror, crop and source-space drawing', async t => {
  const { openPhoto, original } = load('./photo')
  const { node, ctx, files } = setup(t)
  ctx.fillStyle = 'blue'
  ctx.fillRect(0, 0, 40, 30)
  ctx.fillStyle = 'red'
  ctx.fillRect(0, 0, 20, 30)
  const source = 'wxfile://usr/pic.png'
  files.set(source, node.snapshot().encodeToBytes())
  const photo = await openPhoto(source, undefined, node.files)
  const edit = { ...original('1:1'), mirror: true, turn: 1,
    strokes: [{ color: '#00ff00', width: 4, points: [{ x: 20, y: 4 }, { x: 20, y: 24 }] }] }
  const frame = photo.render({ width: 30, height: 30 }, edit)
  const result = photo.save(edit)
  assert.deepEqual(files.get(result.tempFilePath), frame.encodeToBytes())
  assert.notEqual(result.tempFilePath, source)
  const saved = await node.load(result.tempFilePath)
  assert.equal(saved.width(), 30)
  ctx.drawImage(saved, 0, 0)
  assert.deepEqual([...ctx.getImageData(9, 5, 1, 1).data], red)
  assert.deepEqual([...ctx.getImageData(9, 15, 1, 1).data], [0, 255, 0, 255])
  assert.deepEqual([...ctx.getImageData(9, 25, 1, 1).data], blue)
  saved.dispose()
  frame.dispose()
  photo.release()
  assert.throws(() => photo.save(edit), /released/)
  await assert.rejects(openPhoto(source, '2:1', node.files), /cropScale/)
  await assert.rejects(openPhoto('https:\/\/example.org/test.png', undefined, node.files), /local image/)
})

test('early components acquire the first lazy installation only, never a subsequent sandbox', async () => {
  const { canvasFiles, installCanvasFiles } = load('./surface')
  const first = canvasFiles(), unused = canvasFiles()
  assert.throws(() => first.save(red, 'png'), /unavailable/)
  const release = installCanvasFiles(() => ({ save: () => 'first', readBase64: () => 'AA==', read: async () => red }))
  assert.equal(first.save(red, 'png'), 'first')
  assert.equal(first.readBase64('img'), 'AA==')
  assert.equal(await first.read('img'), red)
  release()
  const cleanup = installCanvasFiles(() => ({ save: () => 'second' }))
  try {
    assert.equal(first.closed(), true)
    assert.throws(() => first.save(red, 'png'), /released/)
    assert.throws(() => unused.save(red, 'png'), /released/)
    assert.equal(canvasFiles().save(red, 'png'), 'second')
  } finally { cleanup() }
})
