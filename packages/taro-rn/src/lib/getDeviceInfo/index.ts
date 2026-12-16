import { Platform } from 'react-native'
import DeviceInfo from 'react-native-device-info'

export function getDeviceInfo (): Taro.getDeviceInfo.Result {
  const abi = DeviceInfo.supportedAbisSync?.()?.[0] ?? ''
  return {
    platform: Platform.OS, system: Platform.OS + ' ' + DeviceInfo.getSystemVersion(),
    brand: DeviceInfo.getBrand(), model: DeviceInfo.getModel(),
    deviceAbi: abi, abi, CPUType: DeviceInfo.getHardwareSync?.() ?? '', benchmarkLevel: -1
  }
}
