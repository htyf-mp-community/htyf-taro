import { imageHeader, imageInfo } from '../src/lib/imageInfo'
const files = { imageSource: (path: string) => path, uploadPath: (path: string) => path, readHeader: () => new Uint8Array() }
const getImageInfo = options => imageInfo(options, files,
  async () => ({ tempFilePath: 'file:///tmp/photo.png', statusCode: 200 }))
import { saveImageToPhotosAlbum } from '../src/lib/saveImageToPhotosAlbum'
import { saveVideoToPhotosAlbum } from '../src/lib/saveVideoToPhotosAlbum'

const Taro = {
  getImageInfo,
  saveImageToPhotosAlbum,
  saveVideoToPhotosAlbum,
}

// 原生模块导出缺少 react_native_1.NativeModules.RNCCameraRoll setup mock

describe('media', () => {
  describe('getImageInfo', () => {
    test('能正确获取图片信息', () => {
      const url = 'https://img12.360buyimg.com/ling/jfs/t19387/224/2632923601/58290/3bbe4eda/5b03f63cN17d4a46c.png'
      const width = 320
      const height = 240
      const success = jest.fn()
      const fail = jest.fn()
      const complete = jest.fn()

      expect.assertions(8)
      return Taro.getImageInfo({
        src: url,
        success,
        fail,
        complete
      }).then((res) => {
        const expectRes = {
          width,
          height,
          path: 'file:///tmp/photo.png',
          orientation: 'up',
          type: 'png', errMsg: 'getImageInfo:ok'
        }
        expect(success.mock.calls.length).toBe(1)
        expect(success.mock.calls[0][0]).toMatchObject(expectRes)
        expect(fail.mock.calls.length).toBe(0)
        expect(complete.mock.calls.length).toBe(1)
        expect(complete.mock.calls[0][0]).toMatchObject(expectRes)
        expect(res.width).toEqual(width)
        expect(res.height).toEqual(height)
        expect(res.path).toEqual('file:///tmp/photo.png')
      })
    })
  })

  describe('saveImageToPhotosAlbum', () => {
    test('能够正常保存图片', () => {
      const url = 'test.io/a.png'
      const expectMsg = 'saveImageToPhotosAlbum:ok'

      const success = jest.fn()
      const fail = jest.fn()
      const complete = jest.fn()

      expect.assertions(6)
      return Taro.saveImageToPhotosAlbum({
        filePath: url,
        success,
        fail,
        complete
      }).then((res) => {
        const path = `photo://${url}`
        expect(success.mock.calls.length).toBe(1)
        expect(success.mock.calls[0][0]).toEqual({ errMsg: expectMsg, path })
        expect(fail.mock.calls.length).toBe(0)
        expect(complete.mock.calls.length).toBe(1)
        expect(complete.mock.calls[0][0]).toEqual({ errMsg: expectMsg, path })
        // @ts-ignore
        expect(res.path).toEqual(path)
      })
    })
  })

  describe('saveVideoToPhotosAlbum', () => {
    test('能够正常保存视频', () => {
      const url = 'test.io/a.mp4'
      const expectMsg = 'saveVideoToPhotosAlbum:ok'

      const success = jest.fn()
      const fail = jest.fn()
      const complete = jest.fn()

      expect.assertions(6)
      return Taro.saveVideoToPhotosAlbum({
        filePath: url,
        success,
        fail,
        complete
      }).then((res) => {
        const path = `video://${url}`
        expect(success.mock.calls.length).toBe(1)
        expect(success.mock.calls[0][0]).toEqual({ errMsg: expectMsg, path })
        expect(fail.mock.calls.length).toBe(0)
        expect(complete.mock.calls.length).toBe(1)
        expect(complete.mock.calls[0][0]).toEqual({ errMsg: expectMsg, path })
        // @ts-ignore
        expect(res.path).toEqual(path)
      })
    })
  })
})

jest.mock('react-native-media-toolkit', () => ({ MediaToolkit: {
  compressVideo: jest.fn(async () => ({ uri: 'file:///compressed.mp4', size: 50, width: 120, height: 180, duration: 2000 })),
  getThumbnail: jest.fn(async () => ({ uri: 'file:///cover.jpg' }))
} }))

describe('media pickers', () => {
  const { createMediaApi } = require('../src/lib/mediaPicker')
  const { launchImageLibraryAsync, launchCameraAsync } = require('expo-image-picker')
  const picker = createMediaApi(async () => undefined)
  const asset = { uri: 'clip', type: 'video', fileSize: 88, width: 200, height: 300, duration: 2500 }
  const { MediaToolkit } = require('react-native-media-toolkit')

  it('selects up to twenty mixed items in order and registers video covers', async () => {
    const allow = jest.fn()
    const api = createMediaApi(async () => 1, allow)
    const images = Array.from({ length: 21 }, (_, i) => ({ type: 'image', uri: 'file:///' + i + '.jpg' }))
    launchImageLibraryAsync.mockResolvedValueOnce({ assets: [images[0], asset, ...images.slice(1)] })
    const res = await api.chooseMedia({ count: 25, sourceType: ['album'], sizeType: ['compressed'] })
    expect(launchImageLibraryAsync).toHaveBeenLastCalledWith(expect.objectContaining({ selectionLimit: 20 }))
    expect(res.type).toBe('mix')
    expect(res.tempFiles).toHaveLength(20)
    expect(res.tempFiles[1]).toMatchObject({ tempFilePath: 'file:///compressed.mp4', size: 50,
      width: 120, height: 180, duration: 2, thumbTempFilePath: 'file:///cover.jpg' })
    expect(allow).toHaveBeenCalledWith('file:///compressed.mp4')
    expect(allow).toHaveBeenCalledWith('file:///cover.jpg')
    launchImageLibraryAsync.mockResolvedValueOnce({ assets: images })
    expect((await api.chooseImage({ count: 20, sourceType: ['album'] })).tempFiles).toHaveLength(9)
  })

  it('compresses chooseVideo by default and preserves the original when requested', async () => {
    MediaToolkit.compressVideo.mockClear()
    launchImageLibraryAsync.mockResolvedValueOnce({ assets: [asset] }).mockResolvedValueOnce({ assets: [asset] })
    const original = await picker.chooseVideo({ sourceType: ['album'], compressed: false })
    expect(original.tempFilePath).toBe('clip')
    expect(MediaToolkit.compressVideo).not.toHaveBeenCalled()
    const compressed = await picker.chooseVideo({ sourceType: ['album'] })
    expect(compressed.tempFilePath).toBe('file:///compressed.mp4')
    expect(MediaToolkit.compressVideo).toHaveBeenCalledTimes(1)
    expect(MediaToolkit.getThumbnail).toHaveBeenLastCalledWith(compressed.tempFilePath, expect.any(Object))
  })

  it('fails atomically when a selected video cannot be processed', async () => {
    const allow = jest.fn(), fail = jest.fn(), complete = jest.fn(), success = jest.fn()
    const api = createMediaApi(async () => 1, allow)
    launchImageLibraryAsync.mockResolvedValueOnce({ assets: [{ uri: 'file:///photo.jpg', type: 'image' }, asset] })
    MediaToolkit.compressVideo.mockRejectedValueOnce(new Error('encode failed'))
    await expect(api.chooseMedia({ sourceType: ['album'], sizeType: ['compressed'], fail, complete, success }))
      .rejects.toMatchObject({ errMsg: expect.stringContaining('encode failed') })
    expect(allow).not.toHaveBeenCalled()
    expect(success).not.toHaveBeenCalled()
    expect(fail).toHaveBeenCalledTimes(1)
    expect(complete).toHaveBeenCalledTimes(1)
  })

  it('keeps the chooseMedia envelope for a video-only selection and converts milliseconds', async () => {
    launchImageLibraryAsync.mockResolvedValueOnce({ assets: [asset] })
    const result = await picker.chooseMedia({ sourceType: ['album'], mediaType: ['video'] })
    expect(result).toMatchObject({ errMsg: 'chooseMedia:ok', type: 'video',
      tempFiles: [{ tempFilePath: 'clip', fileType: 'video', duration: 2.5, size: 88 }] })
  })

  it('passes camera and count, and preserves the distinct chooseVideo response', async () => {
    launchCameraAsync.mockResolvedValueOnce({ assets: [asset] })
    const result = await picker.chooseVideo({ sourceType: ['camera'], camera: 'front', compressed: false })
    expect(launchCameraAsync).toHaveBeenCalledWith(expect.objectContaining({ cameraType: 'front', selectionLimit: 1 }))
    expect(result).toMatchObject({ tempFilePath: 'clip', duration: 2.5, errMsg: 'chooseVideo:ok' })
  })

  it('cancelling source selection calls fail and complete once', async () => {
    const fail = jest.fn()
    const complete = jest.fn()
    await expect(picker.chooseImage({ fail, complete })).rejects.toEqual({ errMsg: 'chooseImage:fail cancel' })
    expect(fail).toHaveBeenCalledTimes(1)
    expect(complete).toHaveBeenCalledTimes(1)
  })
})

it('uses original JPEG dimensions and EXIF rotation, including truncated metadata', () => {
  const bytes = Uint8Array.from([
    255, 216, 255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0,
    1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0,
    255, 192, 0, 8, 8, 1, 44, 2, 88, 3, 255, 217
  ])
  expect(imageHeader(bytes, 'unknown')).toEqual({ type: 'jpeg', orientation: 'right', width: 600, height: 300 })
  expect(imageHeader(bytes.subarray(0, 24), 'unknown')).toEqual({ type: 'jpeg', orientation: 'up' })
})

it('checks camera and microphone separately and never asks for album write when picking', async () => {
  const { createMediaApi } = require('../src/lib/mediaPicker')
  const { launchImageLibraryAsync, launchCameraAsync } = require('expo-image-picker')
  const { Camera } = require('expo-camera')
  const photo = { canceled: false, assets: [{ uri: 'local', type: 'image' }] }
  launchCameraAsync.mockClear().mockResolvedValueOnce(photo)
  launchImageLibraryAsync.mockResolvedValueOnce(photo)
  Camera.requestMicrophonePermissionsAsync.mockClear()
  const access = { request: jest.fn(async key => {
    if (key === 'scope.record') throw Error('auth deny')
  }), allowed: () => true }
  const picker = createMediaApi(async () => 1, undefined, access)
  await picker.chooseImage({})
  expect(access.request).not.toHaveBeenCalled()
  await picker.chooseImage({ sourceType: ['camera'] })
  await expect(picker.chooseVideo({ sourceType: ['camera'] })).rejects.toEqual({ errMsg: 'chooseVideo:fail auth deny' })
  expect(launchCameraAsync).toHaveBeenCalledTimes(1)
  expect(Camera.requestMicrophonePermissionsAsync).not.toHaveBeenCalled()
  expect(access.request.mock.calls.map(([scope]) => scope)).toEqual(['scope.camera', 'scope.camera', 'scope.record'])
})

it('saves only a scoped local file after write consent and honors callback order on denial', async () => {
  const { createAlbumApi } = require('../src/lib/album')
  const { CameraRoll } = require('@react-native-camera-roll/camera-roll')
  CameraRoll.save.mockClear()
  const access = { request: jest.fn(async () => {}).mockRejectedValueOnce(Error('auth deny')), allowed: () => true }
  const api = createAlbumApi(path => {
    if (path !== 'wxfile://usr/test.jpg') throw Error('outside')
    return 'file:///owned/test.jpg'
  }, access)
  await expect(api.saveImageToPhotosAlbum({ filePath: 'https://invalid/test' })).rejects.toMatchObject({ errMsg: /invalid/ })
  await expect(api.saveImageToPhotosAlbum({ filePath: 'file:///private/test' })).rejects.toMatchObject({ errMsg: /outside/ })
  expect(access.request).not.toHaveBeenCalled()
  const calls: string[] = []
  await expect(api.saveVideoToPhotosAlbum({ filePath: 'wxfile://usr/test.jpg', fail: () => calls.push('fail'),
    complete: () => calls.push('complete') })).rejects.toEqual({ errMsg: 'saveVideoToPhotosAlbum:fail auth deny' })
  expect(calls).toEqual(['fail', 'complete'])
  expect(CameraRoll.save).not.toHaveBeenCalled()
  await api.saveImageToPhotosAlbum({ filePath: 'wxfile://usr/test.jpg' })
  expect(access.request).toHaveBeenCalledWith('scope.writePhotosAlbum', 'saveImageToPhotosAlbum')
  expect(CameraRoll.save).toHaveBeenCalledWith('file:///owned/test.jpg', { type: 'photo' })
})

it('denial of the privacy contract precedes every album picker and never requests access to photos', async () => {
  const { createMediaApi } = require('../src/lib/mediaPicker')
  const { requestMediaLibraryPermissionsAsync, launchImageLibraryAsync } = require('expo-image-picker')
  launchImageLibraryAsync.mockClear()
  requestMediaLibraryPermissionsAsync.mockClear()
  const privacy = jest.fn(async () => { throw Error('privacy permission is not authorized') })
  const picker = createMediaApi(async () => 1, undefined, { privacy })
  for (const name of ['chooseImage', 'chooseVideo', 'chooseMedia']) {
    await expect(picker[name]({ sourceType: ['album'] })).rejects.toEqual({ errMsg: name + ':fail privacy permission is not authorized' })
    expect(privacy).toHaveBeenCalledWith(name)
  }
  expect(requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled()
  expect(launchImageLibraryAsync).not.toHaveBeenCalled()
})
