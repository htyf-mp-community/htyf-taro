import { Image } from 'react-native'
import { appFonts, pageFonts } from '@htyf-mp/taro-runtime-rn'
import { createAssets } from '../src/lib/assets'
import { downloadFile, getFileSystemManager } from '../src/lib/file'
import { loadAsync } from 'expo-font'

jest.mock('@htyf-mp/taro-runtime-rn', () => ({
  appFonts: { register: jest.fn() }, pageFonts: jest.fn(), installImageReader: jest.fn()
}))
jest.mock('expo-font', () => ({ loadAsync: jest.fn() }))
jest.mock('../src/lib/file', () => {
  const manager = { unlinkSync: jest.fn(), accessSync: jest.fn(), readFileSync: jest.fn() }
  return { resolveImage: (url: string) => url, downloadFile: jest.fn(), getFileSystemManager: () => manager, files: () => ({ uploadPath: (path: string) => path }) }
})

const source = 'https://example.org/font.ttf'
const family = 'Page Font'
const page = () => ({ closed: false, register: jest.fn() })
const load = loadAsync as jest.Mock
const download = downloadFile as jest.Mock
const current = pageFonts as jest.Mock
beforeEach(() => {
  jest.clearAllMocks()
  current.mockReturnValue(page())
  load.mockResolvedValue(undefined)
  download.mockResolvedValue({ tempFilePath: 'file:///cache/font.ttf', statusCode: 200 })
})
afterEach(() => jest.restoreAllMocks())

it('preloads in parallel once per URL and registers one native face with local and global aliases', async () => {
  const prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true)
  const assets = createAssets()
  const item = {type: 'image' as const, src: 'https://example.org/image.png'}
  const font = {type: 'font' as const, src: source}
  await assets.preloadAssets({data: [item, font, item, font]})
  expect(prefetch).toHaveBeenCalledTimes(1)
  expect(download).toHaveBeenCalledTimes(1)
  expect(load).not.toHaveBeenCalled()
  const log: string[] = []
  const result = await assets.loadFontFace({family, source: 'url("' + source + '") format("truetype")',
    desc: { style: 'italic', weight: 'bold' }, success: r => log.push(r.status), complete: r => log.push(r.errMsg)})
  expect(result).toEqual({status: 'loaded', errMsg: 'loadFontFace:ok'})
  expect(log).toEqual(['loaded', 'loadFontFace:ok'])
  await assets.loadFontFace({family, source, global: true})
  expect(download).toHaveBeenCalledTimes(1)
  expect(load).toHaveBeenCalledTimes(1)
  const alias = load.mock.calls[0][0]
  expect(alias).not.toEqual(family)
  expect(current().register).toHaveBeenCalledWith({family, style: 'italic', weight: 'bold'}, alias)
  expect(appFonts.register).toHaveBeenCalledWith(expect.objectContaining({family}), alias)
  assets.dispose()
  expect(getFileSystemManager().unlinkSync).toHaveBeenCalledWith('file:///cache/font.ttf')
})

it('does not publish a late font into a replacement page or a released session', async () => {
  const first = page(), second = page()
  current.mockReturnValue(first)
  const assets = createAssets()
  const pending = assets.loadFontFace({family, source})
  current.mockReturnValue(second)
  first.closed = true
  first.register.mockImplementation(() => { throw new Error('font scope released') })
  await expect(pending).rejects.toMatchObject({status: 'error', errMsg: 'loadFontFace:fail font scope released'})
  expect(second.register).not.toHaveBeenCalled()
  const global = assets.loadFontFace({family, source, global: true})
  assets.dispose()
  await expect(global).rejects.toMatchObject({status: 'error'})
  expect(appFonts.register).not.toHaveBeenCalled()
})

it('discards a font download completed after the application closed', async () => {
  const assets = createAssets()
  const late = assets.loadFontFace({family, source})
  assets.dispose()
  await expect(late).rejects.toMatchObject({status: 'error', errMsg: 'loadFontFace:fail application closed'})
  expect(getFileSystemManager().unlinkSync).toHaveBeenCalledWith('file:///cache/font.ttf')
  expect(load).not.toHaveBeenCalled()
})

it('retries failed downloads, invokes fail and complete once, and rejects unsupported resources', async () => {
  const assets = createAssets()
  const fail = jest.fn(), complete = jest.fn()
  download.mockResolvedValueOnce({statusCode: 403, tempFilePath: 'file:///cache/403'})
  await expect(assets.loadFontFace({family, source, fail, complete})).rejects.toMatchObject({status: 'error'})
  expect(fail).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledWith(fail.mock.calls[0][0])
  await expect(assets.loadFontFace({family, source})).resolves.toMatchObject({status: 'loaded'})
  expect(download).toHaveBeenCalledTimes(2)
  await expect(assets.preloadAssets({data: [{type: 'image', src: 'javascript:bad'}]})).rejects.toHaveProperty('errMsg')
  await expect(assets.loadFontFace({family, source, desc: {weight: 'heavy'}})).rejects.toHaveProperty('status', 'error')
  assets.dispose()
})
