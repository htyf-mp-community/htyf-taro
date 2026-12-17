import Taro from '@tarojs/taro'

// Small test fixture (opset 11, FLOAT[3] + FLOAT[3]).
const addModel = 'CAdCAhALOk0KEAoBeAoBeRIDc3VtIgNBZGQSBGRlbW9aDwoBeBIKCggIARIECgIIA1oPCgF5EgoKCAgBEgQKAggDYhEKA3N1bRIKCggIARIECgIIAw=='
const sampleText = 'Taro Playground\nHTYF · saveFileToDisk\n'

async function withSample<T>(ext: string, data: string | ArrayBuffer, run: (path: string) => Promise<T>) {
  const fs = Taro.getFileSystemManager()
  const path = 'wxfile://tmp/platform-' + Date.now() + '.' + ext
  fs.writeFileSync(path, data, typeof data === 'string' ? 'utf8' : undefined)
  try { return await run(path) }
  finally { fs.unlinkSync(path) }
}

async function infer(model: string) {
  const session = Taro.createInferenceSession({ model })
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(Error('推理模型加载超时')), 12000)
      session.onError(reject)
      session.onLoad(() => resolve())
    })
    const tensor = (v: number[]) => ({ shape: [3], type: 'float32' as const, data: new Float32Array(v).buffer })
    const { sum } = await session.run({ x: tensor([1, 2, 3]), y: tensor([10, 20, 30]) })
    const values = Array.from(new Float32Array(sum.data))
    if (values.join() !== '11,22,33') throw Error('推理结果不符合预期')
    return { x: [1, 2, 3], y: [10, 20, 30], sum: values }
  } finally {
    clearTimeout(timer)
    session.destroy()
  }
}

export const inference = () => withSample('onnx', Taro.base64ToArrayBuffer(addModel), infer)
export const save = () => withSample('txt', sampleText, filePath => Taro.saveFileToDisk({ filePath }))
export const environment = () => new Promise((resolve, reject) => Taro.getInferenceEnvInfo({ success: resolve, fail: reject }))

function clip<T>(run: (path: string) => Promise<T>) {
  return withSample('mp4', Taro.base64ToArrayBuffer(require('./clip.generated.js')), run)
}

export async function decode() {
  return clip(async source => {
    const decoder = Taro.createVideoDecoder()
    try {
      await decoder.start({ source, mode: 0, abortAudio: true })
      await decoder.seek(500)
      const { width, height, data, pkPts, pkDts } = await decoder.getFrameData()
      const { context, preview } = drawing(width, height)
      const image = context.createImageData(width, height)
      image.data.set(new Uint8Array(data))
      context.putImageData(image, 0, 0)
      return { image: preview(), info: { width, height, pkPts, pkDts, bytes: data.byteLength } }
    } finally { await decoder.remove() }
  })
}

export async function play() {
  const player = Taro.createMediaAudioPlayer()
  const decoder = Taro.createVideoDecoder()
  async function release() {
    try { await player.destroy() } finally { await decoder.remove() }
  }
  try {
    await clip(source => decoder.start({ source, abortVideo: true }))
    player.volume = 0.25
    await player.addAudioSource(decoder)
    await player.start()
    return { stop: () => player.stop(), release }
  } catch (e) {
    await release()
    throw e
  }
}

export function remux() {
  return clip(async source => {
    const container = Taro.createMediaContainer()
    try {
      const tracks = await container.extractDataSource({ source })
      const video = tracks.find(track => track.kind === 'video')
      if (!video) throw Error('没有视频轨道')
      container.addTrack(video)
      const { tempFilePath } = await container.export()
      const output = await container.extractDataSource({ source: tempFilePath })
      const before = tracks.map(t => t.kind)
      const after = output.map(t => t.kind)
      if (!before.includes('audio') || after.join() !== 'video') throw Error('导出轨道校验失败')
      return { tempFilePath, before, after }
    } finally { container.destroy() }
  })
}

function drawing(width = 288, height = 162) {
  const canvas = Taro.createOffscreenCanvas({ type: '2d', width, height })
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  const preview = () => (canvas as unknown as { toDataURL(): string }).toDataURL()
  function paint(t: number) {
    context.fillStyle = '#163565'
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#81ebd2'
    context.fillRect(23, height / 2 - 1, width - 46, 2)
    context.fillStyle = '#ffca70'
    context.beginPath()
    context.arc(24 + t * (width - 48), height / 2 - Math.sin(t * Math.PI * 2) * 32, 14, 0, Math.PI * 2)
    context.fill()
  }
  return { canvas, context, preview, paint }
}

export async function record(active: () => boolean) {
  const { canvas, paint } = drawing()
  paint(0)
  const recorder = Taro.createMediaRecorder(canvas, { fps: 16 })
  const results: { tempFilePath: string, duration: number, fileSize: number }[] = []
  try {
    await recorder.on('stop', file => { if (file) results.push(file) })
    await recorder.start()
    const start = Date.now()
    while (Date.now() - start < 1600 && active()) {
      paint(Math.min(1, (Date.now() - start) / 1600))
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    if (!active()) throw Error('页面已关闭')
    await recorder.stop()
    if (!results[0]?.tempFilePath) throw Error('未收到录制文件')
    return results[0]
  } finally { await recorder.destroy() }
}

export async function detect(localPhoto: boolean) {
  const width = 288, height = 216
  const { canvas, context, paint, preview } = drawing(width, height)
  if (localPhoto) {
    const { tempFilePaths } = await Taro.chooseImage({ count: 1, sizeType: ['compressed'], sourceType: ['album'] })
    const img = canvas.createImage()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = reject
      img.src = tempFilePaths[0]
    })
    const scale = Math.min(width / img.width, height / img.height)
    const w = img.width * scale, h = img.height * scale
    context.drawImage(img as unknown as CanvasImageSource, (width - w) / 2, (height - h) / 2, w, h)
  } else paint(0.6)
  const frameBuffer = context.getImageData(0, 0, width, height).data.buffer as ArrayBuffer
  const result = await Taro.faceDetect({ frameBuffer, width, height, enableMultiFace: true })
  const faces = (result as { faceInfo?: { detectRect: { originX: number, originY: number, width: number, height: number } }[] }).faceInfo || []
  context.strokeStyle = '#40ecba'
  context.lineWidth = 2
  for (const { detectRect: box } of faces) context.strokeRect(box.originX, box.originY, box.width, box.height)
  return { image: preview(), info: { errMsg: result.errMsg, count: faces.length, faces } }
}
