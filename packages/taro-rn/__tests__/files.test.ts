import { createFileApi } from '../src/lib/files'
import { env } from '../src/lib/env'
import { encodeFile, decodeFile } from '../src/lib/fileEncoding'

// Disk-backed test double for the device-specific Expo handles.
jest.mock('expo-file-system', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const os = require('node:os')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf-sdk-test-'))
  class Entry {
    uri: string
    constructor (...args: any[]) {
      this.uri = path.join(...args.map(arg => typeof arg === 'string' ? arg : arg.uri))
    }
    get name () { return path.basename(this.uri) }
    get exists () { return fs.existsSync(this.uri) }
    get size () { return fs.statSync(this.uri).size }
    get creationTime () { return fs.statSync(this.uri).birthtimeMs }
    info () { return { modificationTime: fs.statSync(this.uri).mtimeMs } }
    delete () { fs.rmSync(this.uri, { recursive: true }) }
    moveSync (to: Entry) { fs.renameSync(this.uri, to.uri); this.uri = to.uri }
  }
  class Directory extends Entry {
    create (opts: any) { fs.mkdirSync(this.uri, { recursive: opts.intermediates }) }
    list () {
      return fs.readdirSync(this.uri, { withFileTypes: true }).map((it: any) =>
        it.isDirectory() ? new Directory(this, it.name) : new File(this, it.name))
    }
  }
  class File extends Entry {
    writeSync (bytes: Uint8Array, opts?: any) { fs.writeFileSync(this.uri, bytes, { flag: opts?.append ? 'a' : 'w' }) }
    async write (bytes: Uint8Array, opts?: any) { this.writeSync(bytes, opts) }
    bytesSync () { return new Uint8Array(fs.readFileSync(this.uri)) }
    async bytes () { return this.bytesSync() }
    async digest (algorithm: string) {
      return require('node:crypto').createHash(algorithm).update(this.bytesSync()).digest('hex')
    }
    open () {
      const fd = fs.openSync(this.uri, 'r+')
      return {
        offset: 0, close: () => fs.closeSync(fd),
        readBytesSync (n: number) {
          const data = new Uint8Array(n)
          return data.subarray(0, fs.readSync(fd, data, 0, n, this.offset))
        },
        writeBytesSync (data: Uint8Array) { fs.writeSync(fd, data, 0, data.length, this.offset) }
      }
    }
  }
  return {
    Directory, File, FileMode: { ReadOnly: 'r', ReadWrite: 'rw' },
    Paths: { document: root + '/documents', cache: root + '/cache',
      info: (file: string) => ({ exists: fs.existsSync(file), isDirectory: fs.statSync(file).isDirectory() }) },
    cleanup: () => fs.rmSync(root, { recursive: true, force: true })
  }
})

afterAll(() => require('expo-file-system').cleanup())

const user = env.USER_DATA_PATH
it('saves by moving, awaits file listings and isolates app files', async () => {
  const a = createFileApi('a/../b')
  const b = createFileApi('b')
  const manager = a.api.getFileSystemManager()
  const filename = 'wxfile://tmp/a.txt'
  manager.writeFileSync(filename, 'abc')
  const { savedFilePath } = await a.api.saveFile({ tempFilePath: filename })
  expect(() => manager.accessSync(filename)).toThrow()
  expect(manager.readFileSync(savedFilePath, 'utf8')).toBe('abc')
  expect((await a.api.getSavedFileList()).fileList).toEqual([
    { filePath: savedFilePath, size: 3, createTime: expect.any(Number) }
  ])
  expect((await a.api.getFileInfo({ filePath: savedFilePath })).digest).toBe('900150983cd24fb0d6963f7d28e17f72')
  await expect(b.api.removeSavedFile({ filePath: savedFilePath })).rejects.toMatchObject({
    errMsg: expect.stringContaining('outside current mini-program')
  })
  expect((await b.api.getSavedFileList()).fileList).toEqual([])
  for (const path of ['/outside', user + '/../test', user + '/%2e%2e/test', user + '/a%2fb', user + '/%252e%252e']) {
    expect(() => manager.writeFileSync(path, 'x')).toThrow()
  }
  await a.api.removeSavedFile({ filePath: savedFilePath })
  expect((await a.api.getSavedFileList()).fileList).toEqual([])
})

it('round trips encoding, async callbacks, offsets and descriptors', async () => {
  const a = createFileApi('中文')
  const manager = a.api.getFileSystemManager()
  const filePath = user + '/log/event.txt'
  manager.mkdirSync(user + '/log')
  const complete = jest.fn()
  await manager.writeFile({ filePath, data: '中文', complete })
  await manager.appendFile({ filePath, data: 'abc' })
  expect(complete).toHaveBeenCalledWith({ errMsg: 'writeFile:ok' })
  expect(manager.readFileSync(filePath, 'utf8', 6, 3)).toBe('abc')
  const fd = manager.openSync({ filePath, flag: 'r+' })
  expect(manager.writeSync({ fd, data: 'ff', encoding: 'hex', position: 6 })).toEqual({ bytesWritten: 1 })
  const arrayBuffer = new ArrayBuffer(3)
  const read = manager.readSync({ fd, position: 6, arrayBuffer })
  expect(read.bytesRead).toBe(3)
  expect(Array.from(new Uint8Array(arrayBuffer))).toEqual([255, 98, 99])
  expect(manager.fstatSync({ fd }).size).toBe(9)
  a.dispose()
  expect(() => manager.fstatSync({ fd })).toThrow('invalid file descriptor')
  for (const encoding of ['utf8', 'utf-16le', 'ucs2'] as const) {
    expect(decodeFile(encodeFile('红糖🍬', encoding), encoding)).toBe('红糖🍬')
  }
})

test('buffer URLs snapshot exactly the typed view, stay read-only and expire with their issuing app', async () => {
  const app = createFileApi('buffers')
  const fs = app.api.getFileSystemManager()
  const other = createFileApi('buffers')
  const source = new Uint8Array([0, 255, 11, 12, 13, 14, 255, 0])
  const first = app.api.createBufferURL(new Uint16Array(source.buffer, 2, 2))
  const second = app.api.createBufferURL(source.buffer)
  source.fill(1)
  expect(first).not.toEqual(second)
  expect(fs.readFileSync(first, 'hex')).toBe('0b0c0d0e')
  const bytes = new Uint8Array(fs.readFileSync(first) as ArrayBuffer)
  bytes.fill(0)
  expect(fs.readFileSync(first, 'hex', 1, 2)).toBe('0c0d')
  expect(fs.statSync(first)).toMatchObject({size: 4})
  await expect(fs.readFile({filePath: first, encoding: 'hex'})).resolves.toMatchObject({data: '0b0c0d0e'})
  expect(() => fs.writeFileSync(first, 'cannot overwrite')).toThrow()
  expect(() => app.uploadPath(first)).toThrow()
  expect(() => other.api.getFileSystemManager().readFileSync(first)).toThrow(/revoked/)
  other.api.revokeBufferURL(first)
  expect(() => fs.accessSync(first)).not.toThrow()
  app.api.revokeBufferURL(first)
  app.api.revokeBufferURL(first)
  await expect(fs.access({path: first})).rejects.toMatchObject({errMsg: expect.stringMatching(/^access:fail/)})
  expect(fs.readFileSync(second, 'hex')).toBe('00ff0b0c0d0eff00')
  app.dispose()
  expect(() => fs.readFileSync(second)).toThrow(/revoked/)
  expect(() => app.api.createBufferURL(source)).toThrow(/closed/)
  other.dispose()
})

test('invalid buffer input and invalid image data fail without reading a disk path', () => {
  const app = createFileApi('invalid')
  expect(() => app.api.createBufferURL('no' as any)).toThrow(/ArrayBuffer/)
  expect(() => app.api.createBufferURL(new DataView(new ArrayBuffer(4)) as any)).toThrow(/TypedArray/)
  const empty = app.api.createBufferURL(new ArrayBuffer(0))
  expect(() => app.imageSource(empty)).toThrow(/unsupported image/)
  expect(app.api.getFileSystemManager().statSync(empty)).toMatchObject({size: 0})
  app.dispose()
})

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (path: string) => ({
      renderAsync: async () => ({
        width: 320, height: 180, release: jest.fn(),
        saveAsync: async (opts: any) => {
          if (opts.format !== 'jpeg' || opts.compress !== 0.8) throw Error('invalid compression')
          const uri = path + '.converted.jpg'
          require('node:fs').writeFileSync(uri, 'jpeg')
          return { uri }
        }
      })
    })
  }
}))

it('keeps stream frames private and removes intermediate files after conversion and failure', async () => {
  const a = createFileApi('live')
  const b = createFileApi('different')
  const fs = require('node:fs')
  let temp = ''
  const write = async (path: string) => { temp = path; fs.writeFileSync(path, 'png') }
  const raw = await a.captureLive(write, 'raw')
  expect(raw).toEqual({ tempImagePath: temp, width: '320', height: '180' })
  expect(a.api.getFileSystemManager().readFileSync(raw.tempImagePath, 'utf8')).toBe('png')
  expect(() => b.api.getFileSystemManager().accessSync(raw.tempImagePath)).toThrow()
  const jpg = await a.captureLive(write, 'compressed')
  expect(fs.existsSync(temp)).toBe(false)
  expect(fs.existsSync(temp + '.converted.jpg')).toBe(false)
  expect(a.api.getFileSystemManager().readFileSync(jpg.tempImagePath, 'utf8')).toBe('jpeg')
  await expect(a.captureLive(async path => { await write(path); throw Error('failed') }, 'raw')).rejects.toThrow()
  expect(fs.existsSync(temp)).toBe(false)
  await expect(a.captureLive(async path => { await write(path); a.dispose() }, 'raw')).rejects.toThrow()
  expect(fs.existsSync(temp)).toBe(false)
})

test('video export uses private paths and reports nonempty output in kB', async () => {
  const a = createFileApi('video-source')
  const b = createFileApi('video-other')
  const fs = a.api.getFileSystemManager()
  const src = 'wxfile://tmp/source.mp4'
  fs.writeFileSync(src, 'abc')
  const result = await a.compressVideo(src, async (source, target) => {
    expect(require('node:fs').readFileSync(source, 'utf8')).toBe('abc')
    expect(target).toMatch(/\/compress-[\w-]+\.mp4$/)
    require('node:fs').writeFileSync(target, Buffer.alloc(1536))
  })
  expect(result.size).toBe(1.5)
  expect(fs.statSync(result.tempFilePath)).toMatchObject({size: 1536})
  expect(fs.readFileSync(src, 'utf8')).toBe('abc')
  expect(() => b.api.getFileSystemManager().accessSync(result.tempFilePath)).toThrow()
  await expect(b.compressVideo(result.tempFilePath, jest.fn())).rejects.toThrow(/outside/)
  a.dispose()
  b.dispose()
})

test('empty or failed video exports and application teardown leave no partial files', async () => {
  const a = createFileApi('video-errors')
  const fs = a.api.getFileSystemManager()
  const src = 'wxfile://tmp/source.mp4'
  const write = jest.fn()
  fs.writeFileSync(src, '')
  await expect(a.compressVideo(src, write)).rejects.toThrow(/empty video/)
  await expect(a.compressVideo('wxfile://tmp/../source.mp4', write)).rejects.toThrow(/invalid path/)
  expect(write).not.toHaveBeenCalled()
  fs.writeFileSync(src, 'abc')
  for (const mode of ['empty output', 'encoder failed', 'application closed']) {
    let dest = ''
    await expect(a.compressVideo(src, async (_, target) => {
      dest = target
      require('node:fs').writeFileSync(target, mode === 'empty output' ? '' : 'partial')
      if (mode === 'encoder failed') throw new Error(mode)
      if (mode === 'application closed') a.dispose()
    })).rejects.toThrow(mode)
    expect(dest).toBeTruthy()
    expect(require('node:fs').existsSync(dest)).toBe(false)
  }
})

test('video edits keep the two temporary files private, use bytes and preserve the source', async () => {
  const a = createFileApi('edited-video')
  const b = createFileApi('second-video')
  const fs = a.api.getFileSystemManager()
  const native = require('node:fs')
  fs.writeFileSync('wxfile://usr/clip.mp4', 'source')
  const result = await a.editVideo('wxfile://usr/clip.mp4', async (source, video, cover) => {
    expect(native.readFileSync(source, 'utf8')).toBe('source')
    expect(video).toMatch(/\/edit-[\w-]+\.mp4$/)
    expect(cover).toBe(video.replace(/mp4$/, 'jpg'))
    native.writeFileSync(video, Buffer.alloc(1987))
    native.writeFileSync(cover, 'jpeg')
    return 1001
  }, () => true)
  expect(result).toMatchObject({ size: 1987, duration: 1001 })
  expect(fs.readFileSync(result.tempThumbPath, 'utf8')).toBe('jpeg')
  expect(fs.readFileSync('wxfile://usr/clip.mp4', 'utf8')).toBe('source')
  for (const path of [result.tempFilePath, result.tempThumbPath]) {
    await expect(b.editVideo(path, jest.fn(), () => true)).rejects.toThrow(/outside/)
  }
  a.dispose()
  b.dispose()
})

test('video edits roll back both files on failure, cancellation and disposal', async () => {
  const native = require('node:fs')
  for (const reason of ['missing cover', 'failed export', 'cancel', 'dispose']) {
    const files = createFileApi('edit-failure-' + reason)
    const src = 'wxfile://tmp/clip.mp4'
    files.api.getFileSystemManager().writeFileSync(src, 'original')
    let paths: string[] = []
    await expect(files.editVideo(src, async (_, video, cover) => {
      paths = [video, cover]
      native.writeFileSync(video, 'partial')
      if (reason !== 'missing cover') native.writeFileSync(cover, 'jpeg')
      if (reason === 'failed export') throw Error(reason)
      if (reason === 'dispose') files.dispose()
      return 100
    }, () => reason !== 'cancel')).rejects.toThrow()
    expect(paths).toHaveLength(2)
    for (const path of paths) expect(native.existsSync(path)).toBe(false)
    files.dispose()
  }
})
