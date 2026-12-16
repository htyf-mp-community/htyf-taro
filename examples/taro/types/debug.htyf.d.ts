// The example can resolve a different peer instance of Taro.
import '@tarojs/taro'
import type { RealtimeLogState } from '@htyf-mp/taro-rn/types/overlay'

declare module '@tarojs/taro' {
  interface RealtimeLogManager extends RealtimeLogState {}
}
