import { requestMediaLibraryPermissionsAsync } from 'expo-image-picker'
import { Platform } from 'react-native'
import { checkAccess, type DeviceAccess } from '../utils/deviceAccess'
import { invoke } from '../utils/result'

const scope = 'scope.writePhotosAlbum'

export async function requestAlbumWrite () {
  // CameraRoll inserts new media via MediaStore on Android 10 and above.
  // Saving an app-owned file does not require reading the user's library.
  if (Platform.OS === 'android' && Number(Platform.Version) >= 29) return true
  return (await requestMediaLibraryPermissionsAsync(true)).granted
}

export function createAlbumApi (resolve: (path: string) => string, access?: DeviceAccess) {
  function save (type: 'photo' | 'video', opts: Taro.saveImageToPhotosAlbum.Option | Taro.saveVideoToPhotosAlbum.Option) {
    const method = type === 'photo' ? 'saveImageToPhotosAlbum' : 'saveVideoToPhotosAlbum'
    return invoke(method, opts, async () => {
      if (!opts?.filePath || typeof opts.filePath !== 'string' || /^https?:/i.test(opts.filePath)) throw Error('invalid filePath')
      const path = resolve(opts.filePath)
      if (access) await access.request(scope, method)
      if (!await requestAlbumWrite()) throw Error('permission denied')
      checkAccess(access, scope)
      const { CameraRoll } = require('@react-native-camera-roll/camera-roll') as typeof import('@react-native-camera-roll/camera-roll')
      const url = await CameraRoll.save(path, { type })
      checkAccess(access, scope)
      return { path: url }
    })
  }
  return {
    saveImageToPhotosAlbum: (opts: Taro.saveImageToPhotosAlbum.Option) => save('photo', opts),
    saveVideoToPhotosAlbum: (opts: Taro.saveVideoToPhotosAlbum.Option) => save('video', opts)
  }
}
