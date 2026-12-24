import { Camera } from 'expo-camera'
import {
  CameraType, launchCameraAsync, launchImageLibraryAsync, requestMediaLibraryPermissionsAsync,
  type ImagePickerAsset, type ImagePickerOptions, type MediaType
} from 'expo-image-picker'
import { checkAccess, type DeviceAccess } from '../utils/deviceAccess'
import { invoke } from '../utils/result'

type Options = Taro.chooseImage.Option | Taro.chooseVideo.Option | Taro.chooseMedia.Option
type SelectSource = (items: string[]) => Promise<number | undefined>

function isVideo (asset: ImagePickerAsset) {
  return asset.type === 'video' || asset.mimeType?.startsWith('video/')
}

async function prepareVideo (asset: ImagePickerAsset, compress: boolean, check: () => void) {
  const { MediaToolkit } = require('react-native-media-toolkit') as typeof import('react-native-media-toolkit')
  const encoded = compress ? await MediaToolkit.compressVideo(asset.uri, { quality: 'medium' }) : undefined
  check()
  const tempFilePath = encoded?.uri ?? asset.uri
  const cover = await MediaToolkit.getThumbnail(tempFilePath, { timeMs: 0, maxWidth: 720, quality: 88 })
  check()
  if (!cover.uri) throw new Error('video thumbnail unavailable')
  return {
    tempFilePath, thumbTempFilePath: cover.uri, fileType: 'video' as const,
    size: encoded?.size ?? cover.size ?? asset.fileSize ?? 0,
    duration: (encoded?.duration ?? cover.duration ?? asset.duration ?? 0) / 1000,
    width: encoded?.width ?? cover.width ?? asset.width, height: encoded?.height ?? cover.height ?? asset.height
  }
}

export function createMediaApi (select: SelectSource, allowTemp?: (path: string) => void, access?: DeviceAccess) {
  async function pick (referrer: string, opts: Options, mediaTypes: MediaType[], count: number, avatarValid?: () => boolean) {
    const sources: string[] = opts.sourceType ?? ['album', 'camera']
    let camera = sources.includes('camera')
    if (camera && sources.includes('album')) {
      const choice = await select(['拍摄', '从手机相册选择'])
      if (choice !== 0 && choice !== 1) throw new Error('cancel')
      camera = choice === 0
    } else if (!camera && !sources.includes('album')) {
      throw new Error('invalid sourceType')
    }
    // The owner may have changed while the source sheet was open.
    avatarValid?.()
    if (!camera && access?.privacy) await access.privacy(referrer)
    const recording = camera && mediaTypes.includes('videos')
    if (camera && access) {
      await access.request('scope.camera', referrer)
      if (recording) await access.request('scope.record', referrer)
    }
    function check () {
      if (avatarValid && !avatarValid()) throw new Error('cancel')
      if (camera) checkAccess(access, 'scope.camera')
      if (recording) checkAccess(access, 'scope.record')
    }
    check()
    const avatar = !!avatarValid
    // The system photo picker can return one selected image without album-wide permission.
    if (camera ? !(await Camera.requestCameraPermissionsAsync()).granted :
      !avatar && !(await requestMediaLibraryPermissionsAsync()).granted) throw new Error('permission denied')
    if (recording && !(await Camera.requestMicrophonePermissionsAsync()).granted) throw new Error('permission denied')
    check()
    const limit = camera ? 1 : Math.max(1, Math.min(referrer === 'chooseMedia' ? 20 : 9, Math.floor(count) || 1))
    const compressed = 'sizeType' in opts && opts.sizeType?.[0] === 'compressed'
    const options: ImagePickerOptions = {
      ...(avatar && { allowsEditing: true, aspect: [1, 1] as [number, number] }),
      mediaTypes, quality: compressed ? 0.7 : 1,
      videoMaxDuration: 'maxDuration' in opts ? opts.maxDuration : undefined,
      cameraType: 'camera' in opts && opts.camera === 'front' ? CameraType.front : CameraType.back,
      allowsMultipleSelection: limit > 1, selectionLimit: limit
    }
    const result = await (camera ? launchCameraAsync : launchImageLibraryAsync)(options)
    check()
    if (result.canceled || !result.assets?.length) throw new Error('cancel')
    const assets = result.assets.slice(0, limit)
    return { assets, check }
  }

  function register (files: { tempFilePath: string, thumbTempFilePath: string }[]) {
    for (const file of files) {
      allowTemp?.(file.tempFilePath)
      if (file.thumbTempFilePath) allowTemp?.(file.thumbTempFilePath)
    }
  }

  return {
    async chooseAvatar (valid: () => boolean) {
      const { assets: [image] } = await pick('chooseAvatar', {}, ['images'], 1, valid)
      if (!valid() || !image.uri) throw new Error('cancel')
      allowTemp?.(image.uri)
      return image.uri
    },
    chooseImage (opts: Taro.chooseImage.Option = {}) {
      return invoke('chooseImage', opts, async () => {
        const { assets } = await pick('chooseImage', opts, ['images'], opts.count ?? 9)
        assets.forEach(asset => allowTemp?.(asset.uri))
        return {
          tempFilePaths: assets.map(item => item.uri),
          tempFiles: assets.map(item => ({ path: item.uri, size: item.fileSize ?? 0, type: item.mimeType }))
        }
      })
    },
    chooseVideo (opts: Taro.chooseVideo.Option = {}) {
      return invoke('chooseVideo', opts, async () => {
        const { assets: [video], check } = await pick('chooseVideo', opts, ['videos'], 1)
        const file = await prepareVideo(video, opts.compressed !== false, check)
        register([file])
        return file
      })
    },
    chooseMedia (opts: Taro.chooseMedia.Option = {}) {
      return invoke('chooseMedia', opts, async () => {
        const single = opts.mediaType?.length === 1 && opts.mediaType[0]
        const types: MediaType[] = single === 'image' ? ['images'] : single === 'video' ? ['videos'] : ['images', 'videos']
        const { assets, check } = await pick('chooseMedia', opts, types, opts.count ?? 9)
        const tempFiles: Taro.chooseMedia.ChooseMedia[] = []
        // Process in selection order without starting up to 20 concurrent encoders.
        for (const asset of assets) {
          tempFiles.push(isVideo(asset)
            ? await prepareVideo(asset, opts.sizeType?.[0] === 'compressed', check)
            : { tempFilePath: asset.uri, size: asset.fileSize ?? 0, duration: 0, width: asset.width,
              height: asset.height, thumbTempFilePath: '', fileType: 'image' as const })
        }
        register(tempFiles)
        const type = tempFiles.every(item => item.fileType === tempFiles[0].fileType) ? tempFiles[0].fileType : 'mix'
        return { tempFiles, type }
      })
    }
  }
}
