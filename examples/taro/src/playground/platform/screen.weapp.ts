import Taro from '@tarojs/taro'
import { useSyncExternalStore } from 'react'

function subscribe(update: () => void) {
  Taro.onWindowResize(update)
  return () => Taro.offWindowResize(update)
}

export function useWindowDimensions() {
  return { width: useSyncExternalStore(subscribe, () => Taro.getWindowInfo().windowWidth) }
}
export const environment = { platform: 'weapp', renderer: '微信小程序' }
