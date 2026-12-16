// Augment the example's own Taro when pnpm installs the runtime with different peers.
import '@tarojs/taro'
import type { BatteryEvents } from '@htyf-mp/taro-rn/types/overlay'

declare module '@tarojs/taro' {
  namespace getBatteryInfo {
    interface SuccessCallbackResult {
      isLowPowerModeEnabled?: boolean
    }
  }
  interface TaroStatic extends BatteryEvents {}
}
