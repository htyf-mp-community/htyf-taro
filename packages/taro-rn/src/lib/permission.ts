import { Camera } from 'expo-camera'
import { getMediaLibraryPermissionsAsync, requestMediaLibraryPermissionsAsync } from 'expo-image-picker'
import { getForegroundPermissionsAsync, requestForegroundPermissionsAsync } from 'expo-location'
import { AppState, Linking } from 'react-native'
import { withHost } from '../utils/host'
import { requestAlbumWrite } from './album'
import { invoke } from '../utils/result'
import { preciseLocationGranted, requestCoarsePermission } from '../utils/locationPermission'

const scopes = {
  'scope.userLocation': [getForegroundPermissionsAsync, requestForegroundPermissionsAsync],
  'scope.record': [Camera.getMicrophonePermissionsAsync, Camera.requestMicrophonePermissionsAsync],
  'scope.writePhotosAlbum': [getMediaLibraryPermissionsAsync, requestMediaLibraryPermissionsAsync],
  'scope.camera': [Camera.getCameraPermissionsAsync, Camera.requestCameraPermissionsAsync]
} as const

async function readSettings () {
  const authSetting: Record<string, boolean> = {}
  await Promise.all((Object.keys(scopes) as (keyof typeof scopes)[]).map(async key => {
    const get = scopes[key][0]
    if (!get) return
    const permission = await get()
    if (permission.status === 'undetermined') return
    if (key === 'scope.userLocation') {
      authSetting['scope.userFuzzyLocation'] = permission.granted
      authSetting[key] = preciseLocationGranted(permission)
    } else {
      authSetting[key] = permission.granted
    }
  }))
  // HTYF has no WeChat subscription templates. Never imply that a template is authorized.
  return { authSetting, miniprogramAuthSetting: { ...authSetting },
    subscriptionsSetting: { mainSwitch: false, itemSettings: {} } }
}

export function authorize (opts: Taro.authorize.Option) {
  return invoke('authorize', opts, async () => {
    if (opts.scope === 'scope.writePhotosAlbum') {
      if (!await requestAlbumWrite()) throw new Error('permission denied')
      return {}
    }
    if (opts.scope === 'scope.userFuzzyLocation') {
      if (!await requestCoarsePermission()) throw new Error('permission denied')
      return {}
    }
    const request = scopes[opts.scope as keyof typeof scopes]?.[1]
    if (!request) throw new Error('unsupported scope')
    const permission = await request()
    if (!permission.granted || (opts.scope === 'scope.userLocation' && !preciseLocationGranted(permission))) {
      throw new Error('permission denied')
    }
    return {}
  })
}

export function getSetting (opts: Taro.getSetting.Option = {}) {
  return invoke('getSetting', opts, readSettings)
}

export function createSettings () {
  const pending = new Set<() => void>()
  function openSetting (opts: Taro.openSetting.Option = {}) {
    return invoke('openSetting', opts, () => new Promise<Awaited<ReturnType<typeof readSettings>>>((resolve, reject) => {
      function finish () {
        if (!pending.delete(cancel)) return false
        subscription.remove()
        return true
      }
      function cancel () {
        if (finish()) reject(new Error('cancel'))
      }
      const subscription = AppState.addEventListener('change', state => {
        if (state === 'active' && finish()) void readSettings().then(resolve, reject)
      })
      pending.add(cancel)
      void Promise.resolve().then(() => {
        if (pending.has(cancel)) return Linking.openSettings()
      }).catch(error => { if (finish()) reject(error) })
    }))
  }
  return { openSetting, dispose: () => pending.forEach(cancel => cancel()) }
}

export const openSetting = withHost('openSetting', createSettings().openSetting)
