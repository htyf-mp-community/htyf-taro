import { Appearance, PixelRatio } from 'react-native'
import DeviceInfo from 'react-native-device-info'

export function getNativeAppBaseInfo (): Taro.getAppBaseInfo.Result & { fontSizeSetting: number, fontSizeScaleFactor: number } {
  const fontSizeScaleFactor = PixelRatio.getFontScale()
  return {
    fontSizeScaleFactor,
    fontSizeSetting: Math.round(16 * fontSizeScaleFactor),
    SDKVersion: require('../../../package.json').version,
    version: DeviceInfo.getVersion(),
    language: Intl.DateTimeFormat().resolvedOptions().locale,
    enableDebug: !!__DEV__,
    theme: Appearance.getColorScheme() === 'dark' ? 'dark' : 'light'
  }
}
