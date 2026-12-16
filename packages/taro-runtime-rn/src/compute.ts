import { Dimensions } from 'react-native'
import DeviceInfo from 'react-native-device-info'

import type { AppConfig } from './types/index'

type TransformConfig = Partial<Pick<AppConfig, 'designWidth' | 'deviceRatio'>> & {
  targetUnit?: string
  baseFontSize?: number
  unitPrecision?: number
}

const defaultRatio: Record<string, number> = { 640: 2.34 / 2, 750: 1, 828: 1.81 / 2 }
const uiWidth = DeviceInfo.isTablet() ? 750 : 375
const settings = new WeakMap<object, TransformConfig>()
const runtime = globalThis as typeof globalThis & {
  __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: object
  __taroAppConfig?: { appConfig?: AppConfig, taroVersion?: string }
}

function current () {
  return runtime.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ ?? runtime
}

function transformConfig (): TransformConfig {
  return settings.get(current()) ?? runtime.__taroAppConfig?.appConfig ?? {}
}

export function getAppInfo () {
  return {
    platform: 'rn',
    taroVersion: runtime.__taroAppConfig?.taroVersion || 'unknown',
    designWidth: transformConfig().designWidth ?? 750
  }
}

/** Keep runtime overrides local to this SDK client. Never rewrite the shared app manifest. */
export function initPxTransform (config: TransformConfig): void {
  const { designWidth = 750, deviceRatio = defaultRatio, targetUnit, baseFontSize = 20, unitPrecision } = config
  settings.set(current(), { designWidth, deviceRatio: { ...deviceRatio }, targetUnit, baseFontSize, unitPrecision })
}

export function pxTransform (size: number): number | string {
  const config = transformConfig()
  const ratio = config.deviceRatio ?? defaultRatio
  const width = typeof config.designWidth === 'function' ? config.designWidth(size) : config.designWidth || 750
  if (!Object.prototype.hasOwnProperty.call(ratio, width)) {
    throw new Error(`deviceRatio 配置中不存在 ${width} 的设置！`)
  }
  const input = ~~size
  const unit = config.targetUnit
  if (unit) {
    // Explicit CSS units use Taro's design-space scale, independent of the RN viewport.
    const divisor = unit === 'rem' ? 2 * (config.baseFontSize ?? 20) : unit === 'px' ? 2 : 1
    const value = input / ((1 / ratio[width]) * divisor)
    const precision = config.unitPrecision || 5
    return (precision >= 0 && precision <= 100 ? Number(value.toFixed(precision)) : value) + unit
  }
  // React Native style values are numbers. Read the live width on every conversion.
  const dp = input * ratio[width] * Dimensions.get('window').width / (uiWidth * 2)
  const precision = config.unitPrecision
  return precision != null && precision >= 0 && precision <= 100 ? Number(dp.toFixed(precision)) : dp
}
