import { getDeviceInfo } from '../getDeviceInfo'
import { getAppBaseInfo } from '../getAppBaseInfo'
import { getWindowInfo } from '../getWindowInfo'

export function getSystemInfoSync (): Taro.getSystemInfoSync.Result {
  const layout = getWindowInfo()
  return {
    ...getDeviceInfo(), ...getAppBaseInfo(), ...layout,
    deviceOrientation: layout.windowHeight >= layout.windowWidth ? 'portrait' : 'landscape'
  } as Taro.getSystemInfoSync.Result
}
