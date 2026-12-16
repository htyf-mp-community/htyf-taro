import type { Directory, File } from 'expo-file-system'
import { invoke } from '../utils/result'
import { createBufferStore, imageDataURL, isBufferURL } from './bufferURL'
import { encodeFile, decodeFile } from './fileEncoding'

type Encoding = keyof Taro.FileSystemManager.Encoding
type Descriptor = { file: File, readable: boolean, writable: boolean, append: boolean, cursor: number }
type Entry = File | Directory

function range (value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('invalid range')
  return value
}

// Do not concatenate a caller-supplied app ID into a filesystem path.
function folder (id: string) {
  if (!id) throw new Error('missing appId')
  return Array.from(id, char => char.codePointAt(0)!.toString(16)).join('-')
}

export function createFileApi (appId: string) {
  const buffers = createBufferStore()
  let seq = 0
  let disposed = false
  const descriptors = new Map<string, Descriptor>()
  const imports = new Set<string>()
  const fs = () => require('expo-file-system') as typeof import('expo-file-system')

  function root (temporary = false) {
    if (disposed) throw new Error('application closed')
    const { Directory, Paths } = fs()
    const dir = new Directory(temporary ? Paths.cache : Paths.document, 'htyf-mp', folder(appId))
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
    return dir.uri.replace(/\/$/, '')
  }

  function resolve (path: string, allowRoot = false, savedOnly = false) {
    if (!path || typeof path !== 'string') throw new Error('invalid path')
    if (!savedOnly && imports.has(path)) return path
    const bases = [[root(), 'wxfile://usr']]
    if (!savedOnly) bases.push([root(true), 'wxfile://tmp'])
    for (const [base, alias] of bases) {
      for (const prefix of [base, alias]) {
        if (allowRoot && (path === prefix || path === prefix + '/')) return base
        if (!path.startsWith(prefix + '/')) continue
        const parts = path.slice(prefix.length + 1).replace(/\/$/, '').split('/')
        const names = parts.map(part => {
          const name = decodeURIComponent(part)
          if (!name || name === '.' || name === '..' || /[\\/\x00%?#]/.test(name)) throw new Error('invalid path')
          return encodeURIComponent(name)
        })
        return base + '/' + names.join('/')
      }
    }
    throw new Error('path outside current mini-program')
  }

  function file (path: string, saved = false) { return new (fs().File)(resolve(path, false, saved)) }
  function directory (path: string, allowRoot = true) { return new (fs().Directory)(resolve(path, allowRoot)) }
  function entry (path: string): Entry {
    const uri = resolve(path, true)
    const info = fs().Paths.info(uri)
    if (!info.exists) throw new Error('file not found')
    return info.isDirectory ? new (fs().Directory)(uri) : new (fs().File)(uri)
  }
  function requireFile (path: string, saved = false) {
    const f = file(path, saved)
    if (!f.exists) throw new Error('file not found')
    return f
  }
  function details (item: Entry): Taro.Stats {
    const dir = item instanceof fs().Directory
    const info = item.info()
    const time = Math.floor((info.modificationTime ?? 0) / 1000)
    return { size: item.size ?? 0, mode: dir ? '40700' : '100600',
      lastModifiedTime: time, lastAccessedTime: time, isDirectory: () => dir, isFile: () => !dir }
  }
  function statSync (path: string, recursive = false) {
    if (isBufferURL(path)) {
      const { bytes, created } = buffers.get(path)
      return { size: bytes.byteLength, mode: '100400', lastModifiedTime: created, lastAccessedTime: created,
        isFile: () => true, isDirectory: () => false }
    }
    const item = entry(path)
    if (!recursive || !(item instanceof fs().Directory)) return details(item)
    const stats: Record<string, Taro.Stats> = Object.create(null)
    function visit (dir: Directory, prefix: string) {
      for (const child of dir.list()) {
        stats[prefix + child.name] = details(child)
        if (child instanceof fs().Directory) visit(child, prefix + child.name + '/')
      }
    }
    visit(item, '/')
    return stats
  }
  function accessSync (path: string) {
    if (isBufferURL(path)) buffers.get(path)
    else entry(path)
  }
  function mkdirSync (path: string, recursive = false) {
    directory(path, false).create({ intermediates: recursive, idempotent: recursive })
  }
  function rmdirSync (path: string, recursive = false) {
    const dir = directory(path, false)
    if (!recursive && dir.list().length) throw new Error('directory not empty')
    dir.delete()
  }
  function readdirSync (path: string) { return directory(path).list().map(child => child.name) }
  function readFileSync (path: string, encoding?: Encoding, position = 0, length?: number) {
    const data = isBufferURL(path) ? buffers.get(path).bytes : requireFile(path).bytesSync()
    const start = range(position)
    if (start > data.length) throw new Error('position exceeds file size')
    return decodeFile(data.subarray(start, length === undefined ? data.length : start + range(length)), encoding)
  }
  function writeFileSync (path: string, data: string | ArrayBuffer, encoding?: Encoding) {
    file(path).writeSync(encodeFile(data, encoding))
  }
  function appendFileSync (path: string, data: string | ArrayBuffer, encoding?: Encoding) {
    file(path).writeSync(encodeFile(data, encoding), { append: true })
  }
  function copyFileSync (src: string, dest: string) { requireFile(src).copySync(file(dest), { overwrite: true }) }
  function renameSync (src: string, dest: string) {
    resolve(src)
    const item = entry(src)
    if (item instanceof fs().Directory) item.moveSync(directory(dest, false))
    else item.moveSync(file(dest))
  }
  function unlinkSync (path: string) { requireFile(path).delete() }
  function saveFileSync (tempFilePath: string, filePath?: string) {
    const source = requireFile(tempFilePath)
    const suffix = tempFilePath.match(/\.[a-z0-9]{1,12}$/i)?.[0] ?? ''
    const target = file(filePath || root() + '/saved-' + Date.now() + '-' + (++seq) + suffix, true)
    if (target.uri === source.uri) throw new Error('same source and destination')
    source.moveSync(target)
    imports.delete(tempFilePath)
    return target.uri
  }
  function savedInfo (item: File) {
    return { filePath: item.uri, size: item.size, createTime: Math.floor((item.creationTime ?? item.modificationTime ?? 0) / 1000) }
  }
  function savedList () {
    const fileList: ReturnType<typeof savedInfo>[] = []
    function collect (dir: Directory) {
      for (const item of dir.list()) {
        if (item instanceof fs().Directory) collect(item)
        else fileList.push(savedInfo(item))
      }
    }
    collect(directory(root()))
    return { fileList }
  }
  async function fileInfo (opts: Taro.getFileInfo.Option) {
    const f = requireFile(opts.filePath)
    const digest = await f.digest(opts.digestAlgorithm === 'sha1' ? 'SHA-1' : 'MD5')
    return { size: f.size, digest }
  }

  function descriptor (fd: string) {
    const value = descriptors.get(fd)
    if (!value) throw new Error('invalid file descriptor')
    return value
  }

  function openSync ({ filePath, flag = 'r' }: Taro.FileSystemManager.OpenSyncOption) {
    if (!/^(?:r|w|wx|a|ax|as)\+?$/.test(flag)) throw new Error('invalid flag')
    const f = file(filePath)
    if (flag.includes('x') && f.exists) throw new Error('file exists')
    if (flag.startsWith('r') && !f.exists) throw new Error('file not found')
    if (flag.startsWith('w') || !f.exists) f.writeSync(new Uint8Array())
    const fd = String(++seq)
    descriptors.set(fd, { file: f, readable: flag.startsWith('r') || flag.endsWith('+'),
      writable: flag !== 'r', append: flag.startsWith('a'), cursor: 0 })
    return fd
  }
  function closeSync ({ fd }: Taro.FileSystemManager.CloseSyncOption) {
    if (!descriptors.delete(fd)) throw new Error('invalid file descriptor')
  }
  function fstatSync ({ fd }: Taro.FileSystemManager.FstatSyncOption) { return details(descriptor(fd).file) }
  function readSync ({ fd, arrayBuffer, offset = 0, length, position }: Taro.FileSystemManager.ReadSyncOption) {
    const desc = descriptor(fd)
    if (!desc.readable) throw new Error('not readable')
    const dest = new Uint8Array(arrayBuffer, range(offset), range(length ?? (arrayBuffer.byteLength - offset)))
    const handle = desc.file.open(fs().FileMode.ReadOnly)
    try {
      handle.offset = range(position ?? desc.cursor)
      const bytes = handle.readBytesSync(dest.byteLength)
      dest.set(bytes)
      if (position == null) desc.cursor += bytes.length
      return { bytesRead: bytes.length, arrayBuffer }
    } finally { handle.close() }
  }
  function writeSync ({ fd, data, encoding, offset = 0, length, position }: Taro.FileSystemManager.WriteSyncOption) {
    const desc = descriptor(fd)
    if (!desc.writable) throw new Error('not writable')
    const bytes = encodeFile(data, encoding)
    const chunk = bytes.subarray(range(offset), length == null ? bytes.length : offset + range(length))
    const handle = desc.file.open(fs().FileMode.ReadWrite)
    try {
      const at = desc.append ? desc.file.size : range(position ?? desc.cursor)
      handle.offset = at
      handle.writeBytesSync(chunk)
      if (position == null) desc.cursor = at + chunk.length
      return { bytesWritten: chunk.length }
    } finally { handle.close() }
  }
  function truncate (item: File, length = 0) {
    const bytes = new Uint8Array(range(length))
    bytes.set(item.bytesSync().subarray(0, length))
    item.writeSync(bytes)
  }
  function truncateSync (opts: Taro.FileSystemManager.TruncateSyncOption) {
    truncate(requireFile(opts.filePath), opts.length)
  }
  function ftruncateSync (opts: Taro.FileSystemManager.FtruncateSyncOption) {
    const desc = descriptor(opts.fd)
    if (!desc.writable) throw new Error('not writable')
    truncate(desc.file, opts.length)
  }

  const apis = {
    saveFile: (o: Taro.saveFile.Option) => invoke('saveFile', o, () => ({ savedFilePath: saveFileSync(o.tempFilePath, o.filePath) })),
    removeSavedFile: (o: Taro.removeSavedFile.Option) => invoke('removeSavedFile', o, () => {
      requireFile(o.filePath, true).delete()
      return {}
    }),
    getFileInfo: (o: Taro.getFileInfo.Option) => invoke('getFileInfo', o, () => fileInfo(o)),
    getSavedFileInfo: (o: Taro.getSavedFileInfo.Option) => invoke('getSavedFileInfo', o, () => savedInfo(requireFile(o.filePath, true))),
    getSavedFileList: (o: Taro.getSavedFileList.Option = {}) => invoke('getSavedFileList', o, savedList),
    openDocument: (o: Taro.openDocument.Option) => invoke('openDocument', o, async () => {
      await requireFile(o.filePath).preview()
      return {}
    })
  }

  const manager = {
    ...apis, accessSync, mkdirSync, rmdirSync, readdirSync, readFileSync, writeFileSync, appendFileSync,
    copyFileSync, renameSync, unlinkSync, saveFileSync, statSync, openSync, closeSync,
    fstatSync, ftruncateSync, truncateSync, readSync, writeSync,
    access: o => invoke('access', o, () => { accessSync(o.path); return {} }),
    mkdir: o => invoke('mkdir', o, () => { mkdirSync(o.dirPath, o.recursive); return {} }),
    rmdir: o => invoke('rmdir', o, () => { rmdirSync(o.dirPath, o.recursive); return {} }),
    readdir: o => invoke('readdir', o, () => ({ files: readdirSync(o.dirPath) })),
    readFile: o => invoke('readFile', o, async () => {
      if (isBufferURL(o.filePath)) return { data: readFileSync(o.filePath, o.encoding, o.position, o.length) }
      const data = await requireFile(o.filePath).bytes()
      const start = range(o.position ?? 0)
      if (start > data.length) throw new Error('position exceeds file size')
      return { data: decodeFile(data.subarray(start, o.length == null ? data.length : start + range(o.length)), o.encoding) }
    }),
    writeFile: o => invoke('writeFile', o, async () => {
      await file(o.filePath).write(encodeFile(o.data, o.encoding))
      return {}
    }),
    appendFile: o => invoke('appendFile', o, async () => {
      await file(o.filePath).write(encodeFile(o.data, o.encoding), { append: true })
      return {}
    }),
    copyFile: o => invoke('copyFile', o, async () => {
      await requireFile(o.srcPath).copy(file(o.destPath), { overwrite: true })
      return {}
    }),
    rename: o => invoke('rename', o, () => { renameSync(o.oldPath, o.newPath); return {} }),
    unlink: o => invoke('unlink', o, () => { unlinkSync(o.filePath); return {} }),
    stat: o => invoke('stat', o, () => ({ stats: statSync(o.path, o.recursive) })),
    open: o => invoke('open', o, () => ({ fd: openSync(o) })),
    close: o => invoke('close', o, () => { closeSync(o); return {} }),
    fstat: o => invoke('fstat', o, () => ({ stats: fstatSync(o) })),
    truncate: o => invoke('truncate', o, () => { truncateSync(o); return {} }),
    ftruncate: o => invoke('ftruncate', o, () => { ftruncateSync(o); return {} }),
    // WeChat returns a number here. Taro 4.3.3 declares string only on the async callback.
    read: o => invoke('read', o as unknown as Parameters<typeof invoke<ReturnType<typeof readSync>>>[1], () => readSync(o)),
    write: o => invoke('write', o, () => writeSync(o))
  } satisfies Partial<Taro.FileSystemManager>

  return {
    api: { ...apis, ...buffers.api, getFileSystemManager: () => manager },
    imageSource (url: string) {
      return isBufferURL(url) ? imageDataURL(buffers.get(url).bytes) : url
    },
    allowTemp (path: string) { if (!disposed && path) imports.add(path) },
    // The encoder can only write to a new file in this app's cache. Ignore
    // any native return path and verify the actual file before exposing it.
    async compressVideo (src: string, write: (source: string, target: string) => Promise<void>) {
      const input = requireFile(src)
      if (!input.size) throw Error('empty video')
      const target = file(root(true) + '/compress-' + Date.now() + '-' + (++seq) + '-' +
        Math.random().toString(36).slice(2) + '.mp4')
      if (target.exists) throw Error('output exists')
      let keep = false
      try {
        await write(input.uri, target.uri)
        if (disposed) throw Error('application closed')
        if (!target.exists || !target.size) throw Error('empty output')
        const size = target.size / 1024
        keep = true
        return { tempFilePath: target.uri, size }
      } finally {
        if (!keep && target.exists) target.delete()
      }
    },
    // Keep the MP4 and cover together. A failed, cancelled or late export
    // must leave neither an orphan file nor a handle in a different window.
    async editVideo (src: string, write: (source: string, video: string, cover: string) => Promise<number>, active: () => boolean) {
      const input = requireFile(src)
      if (!input.size) throw Error('empty video')
      const base = root(true) + '/edit-' + Date.now() + '-' + (++seq) + '-' + Math.random().toString(36).slice(2)
      const video = file(base + '.mp4')
      const cover = file(base + '.jpg')
      if (video.exists || cover.exists) throw Error('output exists')
      let keep = false
      try {
        const duration = await write(input.uri, video.uri, cover.uri)
        if (disposed || !active()) throw Error('cancel')
        if (!video.exists || !video.size || !cover.exists || !cover.size) throw Error('empty output')
        const result = { tempFilePath: video.uri, tempThumbPath: cover.uri, size: video.size, duration }
        keep = true
        return result
      } finally {
        if (!keep) {
          for (const entry of [video, cover]) {
            try { if (entry.exists) entry.delete() } catch {}
          }
        }
      }
    },
    // VLC takes a filesystem path. Allocate it here and never accept a path
    // from a mini-program or from an asynchronous player callback.
    async captureLive (write: (path: string) => Promise<void>, quality: 'raw' | 'compressed') {
      const path = root(true) + '/live-' + Date.now() + '-' + (++seq) + '.png'
      const frame = file(path)
      let keep = false
      try {
        await write(decodeURIComponent(path.replace(/^file:\/\//, '')))
        // MobileVLCKit can acknowledge before the PNG is completely written.
        for (let i = 0; i < 40 && !disposed && (!frame.exists || !frame.size); ++i) {
          await new Promise<void>(resolve => setTimeout(resolve, 50))
        }
        if (disposed || !frame.exists || !frame.size) throw Error('snapshot failed')
        const { ImageManipulator, SaveFormat } = require('expo-image-manipulator') as typeof import('expo-image-manipulator')
        const image = await ImageManipulator.manipulate(frame.uri).renderAsync()
        try {
          const width = String(image.width)
          const height = String(image.height)
          if (disposed) throw Error('application closed')
          if (quality === 'raw') {
            keep = true
            return { tempImagePath: frame.uri, width, height }
          }
          const jpg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 })
          const source = new (fs().File)(jpg.uri)
          if (disposed) { source.delete(); throw Error('application closed') }
          const target = file(path.replace(/\.png$/, '.jpg'))
          source.moveSync(target)
          return { tempImagePath: target.uri, width, height }
        } finally { image.release() }
      } finally {
        if (!keep && frame.exists) frame.delete()
      }
    },
    // Only consume a fresh URI from the native camera. Never export this on FileSystemManager.
    importCapture (uri: string) {
      const source = new (fs().File)(uri)
      const ext = uri.match(/\.[a-z0-9]{1,10}$/i)?.[0] ?? ''
      const target = file(root(true) + '/camera-' + Date.now() + '-' + (++seq) + ext)
      source.moveSync(target)
      return { path: target.uri, size: target.size }
    },
    withReader<T> (path: string, inspect: (reader: {
      size: number, read: (position: number, length: number) => Uint8Array
    }) => T) {
      if (isBufferURL(path)) {
        const { bytes } = buffers.get(path)
        return inspect({ size: bytes.byteLength, read: (pos, len) => bytes.subarray(pos, pos + len) })
      }
      const item = requireFile(path)
      const size = item.size
      const handle = item.open(fs().FileMode.ReadOnly)
      let start = 0
      let cache: Uint8Array = new Uint8Array()
      try {
        return inspect({ size, read (position, length) {
          if (position < start || position + length > start + cache.length) {
            start = position
            handle.offset = start
            cache = handle.readBytesSync(Math.min(size - start, Math.max(length, 4096)))
          }
          return cache.subarray(position - start, position - start + length)
        } })
      } finally { handle.close() }
    },
    readHeader (path: string) {
      if (isBufferURL(path)) return buffers.get(path).bytes.slice(0, 128 * 1024)
      const f = requireFile(path)
      const handle = f.open(fs().FileMode.ReadOnly)
      try { return handle.readBytesSync(Math.min(f.size, 128 * 1024)) } finally { handle.close() }
    },
    albumPath: (path: string) => requireFile(path).uri,
    uploadPath: (path: string) => resolve(path),
    downloadPath: (path: string) => path ? resolve(path) : root(true) + '/',
    dispose () { disposed = true; buffers.dispose(); imports.clear(); descriptors.clear() }
  }
}
