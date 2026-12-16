import { Linking, Platform } from 'react-native'
import { invoke } from '../../utils/result'

export function openSystemBluetoothSetting (opts: Taro.openSystemBluetoothSetting.Option = {}) {
  return invoke('openSystemBluetoothSetting', opts, async () => {
    if (Platform.OS !== 'android') throw new Error('not supported')
    await Linking.sendIntent('android.settings.BLUETOOTH_SETTINGS')
    return {}
  })
}
