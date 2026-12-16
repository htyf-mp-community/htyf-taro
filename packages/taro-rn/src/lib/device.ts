import { AccessibilityInfo, Dimensions, Linking, Platform } from 'react-native'
import DeviceInfo from 'react-native-device-info'
import { withHost } from '../utils/host'
import { invoke } from '../utils/result'
import { getSystemInfoSync } from './getSystemInfoSync'

function battery (value: number, isCharging: boolean) {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('battery level unavailable')
  return { level: Math.round(value * 100), isCharging }
}

export function getBatteryInfoSync () {
  if (Platform.OS === 'ios') throw new Error('getBatteryInfoSync:fail not supported')
  return battery(DeviceInfo.getBatteryLevelSync(), DeviceInfo.isBatteryChargingSync())
}

export function getBatteryInfo (opts: Taro.getBatteryInfo.Option = {}) {
  return invoke('getBatteryInfo', opts, async () => {
    const [value, charging] = await Promise.all([DeviceInfo.getBatteryLevel(), DeviceInfo.isBatteryCharging()])
    const info = battery(value, charging)
    const lowPower = Platform.OS === 'ios' ? DeviceInfo.getPowerStateSync?.()?.lowPowerMode : undefined
    return typeof lowPower === 'boolean' ? { ...info, isLowPowerModeEnabled: lowPower } : info
  })
}

export function getSystemSetting (): Taro.getSystemSetting.Result {
  const { height, width } = Dimensions.get('window')
  return { locationEnabled: DeviceInfo.isLocationEnabledSync(), deviceOrientation: height >= width ? 'portrait' : 'landscape' }
}

export const getSystemInfoAsync = withHost('getSystemInfoAsync', (opts: Taro.getSystemInfoAsync.Option = {}) =>
  invoke('getSystemInfoAsync', opts, getSystemInfoSync))

export function checkIsOpenAccessibility (opts: Taro.checkIsOpenAccessibility.Option = {}) {
  return invoke('checkIsOpenAccessibility', opts, async () => ({ open: await AccessibilityInfo.isScreenReaderEnabled() }))
}

export function openAppAuthorizeSetting (opts: Taro.openAppAuthorizeSetting.Option = {}) {
  return invoke('openAppAuthorizeSetting', opts, async () => { await Linking.openSettings(); return {} })
}

export function nextTick (callback: () => void) {
  if (typeof callback !== 'function') throw new TypeError('nextTick:fail invalid callback')
  setTimeout(callback, 0)
}
