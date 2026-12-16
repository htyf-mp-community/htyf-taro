import { appFonts, installImageReader, pageFonts, type FontRegistry } from '@htyf-mp/taro-runtime-rn'
import { Image, Platform } from 'react-native'
import { failure, invoke } from '../utils/result'
import { isBufferURL } from './bufferURL'
import { downloadFile, files, getFileSystemManager, resolveImage } from './file'

function sourceURL (source: string) {
  if (typeof source !== 'string') throw new Error('invalid source')
  const match = /^url\(\s*(?:"([^"]+)"|'([^']+)'|([^'")\s]+))\s*\)(?:\s+format\(\s*['"]?[\w-]+['"]?\s*\))?$/i.exec(source.trim())
  const url = (match?.[1] ?? match?.[2] ?? match?.[3] ?? source).trim()
  if (!url || /[\s\x00-\x1f]/.test(url)) throw new Error('invalid source')
  return url
}

function localPath (url: string) {
  if (!/^(?:wxfile:\/\/(?:usr|tmp)\/|file:\/\/)/.test(url)) throw new Error('unsupported asset URL')
  // Pass only file paths owned by this mini program to the native loader.
  return files().uploadPath(url)
}

export function createAssets () {
  const prefix = 'HTYF_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2) + '_'
  let id = 0
  let closed = false
  const downloads = new Map<string, Promise<string>>()
  const fonts = new Map<string, Promise<string>>()
  const images = new Map<string, Promise<void>>()
  const temporary = new Set<string>()
  function check () {
    if (closed) throw new Error('application closed')
  }
  function cached<T> (cache: Map<string, Promise<T>>, key: string, start: () => Promise<T>) {
    check()
    let task = cache.get(key)
    if (!task) {
      task = start()
      cache.set(key, task)
      void task.catch(() => { if (cache.get(key) === task) cache.delete(key) })
    }
    return task
  }
  function fontFile (url: string) {
    return cached(downloads, url, async () => {
      if (!/^https?:\/\/[^/]+/i.test(url)) {
        getFileSystemManager().accessSync(url)
        return localPath(url)
      }
      if (Platform.OS === 'ios' && !/^https:/i.test(url)) throw new Error('iOS requires HTTPS fonts')
      const manager = getFileSystemManager()
      const file = await downloadFile({ url })
      if (closed || file.statusCode < 200 || file.statusCode >= 300) {
        try { manager.unlinkSync(file.tempFilePath) } catch {}
        check()
        throw new Error('HTTP ' + file.statusCode)
      }
      temporary.add(file.tempFilePath)
      return file.tempFilePath
    })
  }
  function preloadImage (url: string) {
    if (/^https?:\/\/[^/]+/i.test(url)) {
      const task = cached(images, url, async () => {
        if (!await Image.prefetch(url)) throw new Error('image prefetch failed')
      })
      // The native image cache controls eviction. Only deduplicate in-flight requests.
      void task.then(() => images.delete(url), () => {})
      return task
    }
    const uri = isBufferURL(url) ? resolveImage(url) : localPath(url)
    return new Promise<void>((resolve, reject) => Image.getSize(uri, () => resolve(), reject))
  }
  function preloadAssets (opts: Taro.preloadAssets.Option) {
    return invoke('preloadAssets', opts, async () => {
      check()
      if (!Array.isArray(opts?.data) || !opts.data.length) throw new Error('invalid data')
      const items = opts.data.map(item => {
        if (!item || !['image', 'font'].includes(item.type)) throw new Error('invalid asset type')
        return { type: item.type, url: sourceURL(item.src) }
      })
      await Promise.all(items.map(async ({ type, url }) => type === 'font' ? fontFile(url) : preloadImage(url)))
      check()
      return {}
    })
  }
  async function register (opts: Taro.loadFontFace.Option, target?: FontRegistry) {
    check()
    if (!target || target.closed) throw new Error('page unavailable')
    const family = opts?.family?.trim()
    if (!family) throw new Error('invalid family')
    const { style = 'normal', weight = 'normal', variant = 'normal' } = opts.desc ?? {}
    if (!/^(normal|italic|oblique)$/.test(style) || !/^(normal|bold|[1-9]00)$/.test(weight) || variant !== 'normal') {
      throw new Error('unsupported font descriptor')
    }
    const url = sourceURL(opts.source)
    const alias = await cached(fonts, url, async () => {
      const uri = await fontFile(url)
      check()
      const name = prefix + (++id)
      const Font = require('expo-font') as typeof import('expo-font')
      await Font.loadAsync(name, uri)
      return name
    })
    check()
    target.register({ family, style, weight }, alias)
    return { errMsg: 'loadFontFace:ok', status: 'loaded' }
  }
  function loadFontFace (opts: Taro.loadFontFace.Option) {
    // Resolve the requesting page before awaiting I/O. A routed-away page may
    // finish loading, but it must never register the font on the next page.
    const result = register(opts, opts?.global ? appFonts : pageFonts()).catch(error => {
      throw { ...failure('loadFontFace', error), status: 'error' }
    })
    void result.then(
      data => { try { opts.success?.(data) } finally { opts.complete?.(data) } },
      error => { try { opts?.fail?.(error) } finally { opts?.complete?.(error) } }
    ).catch(error => console.error('loadFontFace callback error', error))
    return result
  }
  return {
    loadFontFace, preloadAssets,
    dispose () {
      closed = true
      downloads.clear()
      fonts.clear()
      images.clear()
      for (const path of temporary) {
        try { getFileSystemManager().unlinkSync(path) } catch {}
      }
      temporary.clear()
    }
  }
}

const assets = createAssets()
export const { loadFontFace, preloadAssets } = assets
export function installAssets () {
  const remove = installImageReader(resolveImage)
  return () => {
    remove()
    assets.dispose()
    appFonts.dispose()
  }
}
