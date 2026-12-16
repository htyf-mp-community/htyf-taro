import type { DeviceAccess } from '../utils/deviceAccess'
import { createAlbumApi } from './album'
import { getNativeLocation } from './getLocation/native'
import { getNativeFuzzyLocation } from './getFuzzyLocation/native'
import { createCompass } from './compass'
import { createSettings } from './permission'
import { videoInfo } from './videoInfo'
import { imageInfo } from './imageInfo'
import { compress } from './compress'
import { fromByteArray } from 'base64-js'
import { createFileApi } from './files'
import { createMediaApi } from './mediaPicker'
import { createAccelerometerApi } from './accelerometer'
import { createDeviceMotionApi } from './deviceMotion'
import { createGyroscopeApi } from './gyroscope'
import { createLocationApi } from './location'
import { createSocketApi } from './sockets'
import { createRecorder } from './getRecorderManager'
import { createAudioSession } from './audioContext'
import { createHttpApi } from './http'
import { uploadFile, downloadFile } from './transfers'

export function createNativeSession (
  appId: string, select: Parameters<typeof createMediaApi>[0], watchRecorder?: Parameters<typeof createRecorder>[1],
  access?: DeviceAccess, cache?: import('./http').RequestCache
) {
  const files = createFileApi(appId)
  const { chooseAvatar, ...media } = createMediaApi(select, files.allowTemp, access)
  const http = createHttpApi(cache)
  const settings = createSettings()
  const sockets = createSocketApi()
  const recorder = createRecorder(files.allowTemp, watchRecorder, access)
  const resources = new Set<{ abort(): void }>()
  const audio = createAudioSession(files.uploadPath)
  const motion = {
    ...createAccelerometerApi(), ...createDeviceMotionApi(), ...createGyroscopeApi(), ...createLocationApi(access), ...createCompass()
  }
  function track<T extends Promise<unknown> & { abort(): void }> (task: T) {
    resources.add(task)
    const release = () => resources.delete(task)
    void task.then(release, release)
    return task
  }
  return {
    chooseAvatar,
    api: {
      openSetting: settings.openSetting,
      getVideoInfo: (opts: Taro.getVideoInfo.Option) => videoInfo(opts, files),
      getImageInfo: (opts: Taro.getImageInfo.Option) =>
        imageInfo(opts, files, url => track(downloadFile({ url }, files.downloadPath))),
      compressImage: (opts: Taro.compressImage.Option) => compress(opts, files.allowTemp, files.imageSource),
      getLocation: (opts?: Taro.getLocation.Option) => getNativeLocation(opts, access),
      getFuzzyLocation: (opts?: Taro.getFuzzyLocation.Option) => getNativeFuzzyLocation(opts, access),
      ...files.api, ...media,
      ...createAlbumApi(files.albumPath, access),
      ...motion, connectSocket: sockets.connectSocket,
      sendSocketMessage: sockets.sendSocketMessage, closeSocket: sockets.closeSocket,
      onSocketOpen: sockets.onSocketOpen, onSocketClose: sockets.onSocketClose,
      onSocketMessage: sockets.onSocketMessage, onSocketError: sockets.onSocketError,
      ...recorder.api,
      ...audio.api,
      ...http,
      request: (opts: Taro.request.Option) => track(http.request(opts)),
      uploadFile: (opts: Taro.uploadFile.Option) => track(uploadFile(opts, files.uploadPath)),
      downloadFile: (opts: Taro.downloadFile.Option) => track(downloadFile(opts, files.downloadPath))
    },
    supportsRequestCache: !!cache,
    sharePath: files.albumPath,
    captureLive: files.captureLive,
    compressVideo: files.compressVideo,
    editVideo: files.editVideo,
    imageSource: files.imageSource,
    contactPhoto (path: string) {
      return files.withReader(path, ({ size, read }) => {
        if (size <= 0 || size > 5 * 1024 * 1024) throw Error('invalid contact photo size')
        return fromByteArray(read(0, size))
      })
    },
    interrupt: audio.interrupt,
    dispose () {
      for (const task of resources) task.abort()
      resources.clear()
      http.cleanInterceptors()
      audio.dispose()
      settings.dispose()
      files.dispose()
      sockets.dispose()
      recorder.dispose()
      motion.offAccelerometerChange()
      motion.offGyroscopeChange()
      motion.offDeviceMotionChange()
      motion.offLocationChangeError()
      motion.offCompassChange()
      motion.offLocationChange()
      void Promise.allSettled([motion.stopAccelerometer(), motion.stopGyroscope(),
        motion.stopDeviceMotionListening(), motion.stopLocationUpdate(), motion.stopCompass()])
    }
  }
}
