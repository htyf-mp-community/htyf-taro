import { Dimensions, PixelRatio, StatusBar } from 'react-native'
import { initialWindowMetrics } from 'react-native-safe-area-context'
import { hostClient } from '../../utils/host'

export function getWindowInfo (): Taro.getWindowInfo.Result & { screenTop?: number } {
  const host = hostClient()?.getWindowInfo?.()
  if (host) return host
  const { width, height } = Dimensions.get('window')
  const screen = Dimensions.get('screen')
  const insets = initialWindowMetrics?.insets
  const top = insets?.top ?? StatusBar.currentHeight ?? 0
  const left = insets?.left ?? 0
  const right = width - (insets?.right ?? 0)
  const bottom = height - (insets?.bottom ?? 0)
  return {
    pixelRatio: PixelRatio.get(), screenWidth: screen.width, screenHeight: screen.height,
    windowWidth: width, windowHeight: height, statusBarHeight: top, screenTop: 0,
    safeArea: { top, left, right, bottom, width: right - left, height: bottom - top }
  }
}
