import { PixelRatio } from 'react-native'
import { getDeviceInfo } from '../getDeviceInfo'
import { getAppBaseInfo } from '../getAppBaseInfo'
import { getWindowInfo } from '../getWindowInfo'

export function getSystemInfoSync (): Taro.getSystemInfoSync.Result {
  const layout = getWindowInfo()
  return {
    ...getDeviceInfo(), ...getAppBaseInfo(), ...layout,
    fontSizeSetting: PixelRatio.getFontScale(),
    deviceOrientation: layout.windowHeight >= layout.windowWidth ? 'portrait' : 'landscape'
  } as Taro.getSystemInfoSync.Result
}
