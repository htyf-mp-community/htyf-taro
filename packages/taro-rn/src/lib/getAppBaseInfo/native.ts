import { Appearance } from 'react-native'
import DeviceInfo from 'react-native-device-info'

export function getNativeAppBaseInfo (): Taro.getAppBaseInfo.Result {
  return {
    SDKVersion: require('../../../package.json').version,
    version: DeviceInfo.getVersion(),
    language: Intl.DateTimeFormat().resolvedOptions().locale,
    enableDebug: !!__DEV__,
    theme: Appearance.getColorScheme() === 'dark' ? 'dark' : 'light'
  }
}
