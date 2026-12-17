import { CanvasNode, bufferedContext, getCanvasNode, installCanvasFiles, type CanvasFiles } from '@htyf-mp/taro-runtime-rn'
import { PixelRatio } from 'react-native'
import { hostClient } from '../utils/host'
import { invoke } from '../utils/result'
import { files, getFileSystemManager, downloadFile } from './file'

let serial = 0
// The module can outlive its bridge. Bind each bridge (and its nodes) to the
// generation in which it first requested files, even when appId is unchanged.
const standalone = {}
const generations = new WeakMap<object, number>()
let generation = 0

function fileAccess (): CanvasFiles {
  const api = hostClient()?.taro ?? standalone
  const owner = generations.get(api) ?? generation
  generations.set(api, owner)
  const closed = () => owner !== generation
  function check () {
    if (closed()) throw new Error('file service released')
  }
  check()
  const manager = getFileSystemManager()
  const location = files()
  return {
    closed,
    readBase64 (path) {
      check()
      const data = manager.readFileSync(path, 'base64')
      if (typeof data !== 'string') throw new Error('expected encoded file')
      return data
    },
    async read (path) {
      check()
      let file = path
      if (/^https?:\/\//i.test(file)) {
        const result = await downloadFile({ url: file })
        check()
        if (result.statusCode < 200 || result.statusCode >= 300) throw new Error('HTTP ' + result.statusCode)
        file = result.tempFilePath
      }
      // All local paths, including camera temporary files, go through the same
      // application-scoped file manager. Do not pass arbitrary file URIs to Skia.
      const data = manager.readFileSync(file)
      if (typeof data === 'string') throw new Error('expected binary file')
      return new Uint8Array(data)
    },
    save (data, type) {
      check()
      const uri = location.downloadPath('wxfile://tmp/canvas-' + Date.now() + '-' + (++serial) + '.' + type)
      manager.writeFileSync(uri, new Uint8Array(data).buffer)
      return uri
    }
  }
}
export function installCanvas () {
  let uninstall = installCanvasFiles(fileAccess)
  return () => {
    // Disposal may run after the host has removed the global client.
    generation++
    uninstall()
    // The host reuses this binding without re-evaluating the Taro entry.
    // Register only the lazy factory, never a released instance's file manager.
    uninstall = installCanvasFiles(fileAccess)
  }
}
type Component = Parameters<typeof getCanvasNode>[1]

export function createOffscreenCanvas (options: Taro.createOffscreenCanvas.Option | number = {}, height?: number) {
  const config = typeof options === 'number' ? { width: options, height } : options
  if (config.type && config.type !== '2d') throw new Error('createOffscreenCanvas:fail unsupported canvas type')
  return new CanvasNode(config.width ?? 300, config.height ?? 150, fileAccess())
}

export function createCanvasContext (id: string, component?: Component) {
  return bufferedContext(getCanvasNode(id, component))
}

export function canvasGetImageData (options: Taro.canvasGetImageData.Option, component?: Component) {
  return invoke('canvasGetImageData', options, async () => {
    const node = getCanvasNode(options.canvasId, component)
    await node.settled()
    const context = node.getContext('2d')
    if (!context) throw new Error('canvas released')
    return context.getImageData(options.x, options.y, options.width, options.height)
  })
}

export function canvasPutImageData (options: Taro.canvasPutImageData.Option, component?: Component) {
  return invoke('canvasPutImageData', options, async () => {
    const node = getCanvasNode(options.canvasId, component)
    const { data, width, height = data.length / (width * 4), x, y } = options
    const pixels = data.slice()
    await node.settled()
    const context = node.getContext('2d')
    if (!context) throw new Error('canvas released')
    context.putImageData({ data: pixels, width, height }, x, y)
    return {}
  })
}

export function canvasToTempFilePath (options: Taro.canvasToTempFilePath.Option, component?: Component) {
  return invoke('canvasToTempFilePath', options, async () => {
    const node = options.canvas ?? getCanvasNode(options.canvasId!, component)
    if (!(node instanceof CanvasNode)) throw new Error('invalid canvas')
    const ratio = node.legacy ? PixelRatio.get() : 1
    const { x = 0, y = 0, width = node.width - x, height = node.height - y,
      destWidth = width * ratio, destHeight = height * ratio } = options
    return node.export({ ...options, x, y, width, height, destWidth, destHeight })
  })
}
