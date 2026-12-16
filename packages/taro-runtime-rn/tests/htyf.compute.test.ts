import { afterEach, expect, it, vi } from 'vitest'
import { getInitPxTransform, getPxTransform } from '@tarojs/api/dist/tools'
import { getAppInfo, initPxTransform, pxTransform } from '../src/compute'

const viewport = vi.hoisted(() => ({ width: 375 }))
vi.mock('react-native', () => ({ Dimensions: { get: () => viewport } }))
vi.mock('react-native-device-info', () => ({ default: { isTablet: () => false } }))

afterEach(() => {
  viewport.width = 375
  vi.unstubAllGlobals()
})

it('reads build metadata and the active sandbox width, retaining a callable designWidth', () => {
  const a = {}
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', a)
  vi.stubGlobal('__taroAppConfig', undefined)
  expect(getAppInfo()).toEqual({ platform: 'rn', taroVersion: 'unknown', designWidth: 750 })
  vi.stubGlobal('__taroAppConfig', { taroVersion: '4.3.3', appConfig: { designWidth: 640 } })
  getAppInfo().platform = 'test'
  expect(getAppInfo()).toEqual({ platform: 'rn', taroVersion: '4.3.3', designWidth: 640 })
  const width = () => 828
  initPxTransform({ designWidth: width })
  expect(getAppInfo().designWidth).toBe(width)
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', {})
  expect(getAppInfo().designWidth).toBe(640)
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', a)
  expect(getAppInfo().designWidth).toBe(width)
})

it('keeps native numeric layout, observes width changes and does not share overrides across programs', () => {
  const a = {}, b = {}
  const manifest = { appConfig: { designWidth: 400, deviceRatio: { 400: 2 } } }
  vi.stubGlobal('__taroAppConfig', manifest)
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', a)
  expect(pxTransform(12)).toBe(12)
  const deviceRatio = { 600: 1.25, 750: 1 }
  initPxTransform({ designWidth: n => Number(n) > 10 ? 600 : 750, deviceRatio })
  deviceRatio[600] = 7
  expect(pxTransform(12)).toBe(7.5)
  expect(pxTransform(10)).toBe(5)
  viewport.width = 750
  expect(pxTransform(12)).toBe(15)
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', b)
  expect(pxTransform(12)).toBe(24)
  initPxTransform({ designWidth: 1000 })
  expect(() => pxTransform(12)).toThrow(/1000/)
  initPxTransform({})
  expect(pxTransform(12)).toBe(12)
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', a)
  expect(pxTransform(12)).toBe(15)
  expect(manifest.appConfig.deviceRatio).toEqual({ 400: 2 })
})

it('matches the installed Taro implementation for explicit CSS units', () => {
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', {})
  const reference = {}
  for (const targetUnit of ['rpx', 'px', 'rem']) {
    for (const unitPrecision of [undefined, 0, 2, 6, -1]) {
      const options = { targetUnit, unitPrecision, baseFontSize: 18, designWidth: 828 }
      getInitPxTransform(reference)(options)
      initPxTransform(options)
      for (const size of [-10, 0, 16.8, 99, 117]) expect(pxTransform(size)).toBe(getPxTransform(reference)(size))
    }
  }
})
