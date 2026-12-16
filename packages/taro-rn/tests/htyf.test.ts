import { afterEach, describe, expect, it, vi } from 'vitest'
import { setStorage } from '../src/lib/setStorage'
import { getStorage } from '../src/lib/getStorage'
import { setStorageSync } from '../src/lib/setStorageSync'
import { getStorageSync } from '../src/lib/getStorageSync'
import { getStorageInfoSync } from '../src/lib/getStorageInfoSync'
import { removeStorageSync } from '../src/lib/removeStorageSync'
import { clearStorageSync } from '../src/lib/clearStorageSync'

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }))
vi.mock('expo-file-system/legacy', () => ({}))
vi.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const data = new Map()
    return {
      getString: (key) => data.get(key), set: (key, value) => data.set(key, value),
      remove: (key) => data.delete(key), clearAll: () => data.clear(), getAllKeys: () => [...data.keys()]
    }
  }
}))

afterEach(() => { vi.unstubAllGlobals() })

const bind = (appId: string) => vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { appId })
describe('HTYF storage', () => {
  it('isolates async writes by SDK appId and still reads the legacy appid', async () => {
    bind('first')
    await setStorage({ key: 'shared', data: false })
    bind('second')
    await expect(getStorage({ key: 'shared' })).rejects.toMatchObject({ errMsg: expect.stringContaining('not found') })
    vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { appid: 'first' })
    expect((await getStorage({ key: 'shared' })).data).toBe(false)
  })
  it('shares JSON encoding, missing values and key removal across sync and async APIs', async () => {
    bind('third')
    for (const value of [0, false, '', null, { a: [1, 2] }]) {
      setStorageSync('key', value)
      expect((await getStorage({ key: 'key' })).data).toEqual(value)
      await setStorage({ key: 'key', data: value })
      expect(getStorageSync('key')).toEqual(value)
    }
    expect(getStorageInfoSync().keys).toEqual(['key'])
    removeStorageSync('key')
    expect(getStorageSync('key')).toBe('')
    setStorageSync('key', 'third')
    bind('fourth')
    setStorageSync('key', 'fourth')
    clearStorageSync()
    expect(getStorageInfoSync().keys).toEqual([])
    bind('third')
    expect(getStorageSync('key')).toBe('third')
  })
})

it('reports implemented APIs only', async () => {
  const { canIUse } = await import('../src/lib/canIUse')
  expect(canIUse('setStorageSync')).toBe(true)
  expect(canIUse('getLaunchOptionsSync')).toBe(true)
  expect(canIUse('createSelectorQuery')).toBe(true)
  expect(canIUse('getUserProfile')).toBe(false)
  expect(canIUse('noSuchTaroApi')).toBe(false)
})

it('checks data capabilities before forwarding and preserves synchronous report semantics outside a host', async () => {
  const { canIUse } = await import('../src/lib/canIUse')
  const { reportEvent, reportMonitor, reportPerformance, getExptInfoSync, getCommonConfig } = await import('../src/hostApis')
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', undefined)
  expect(canIUse('reportEvent')).toBe(false)
  expect(() => reportEvent('test', {})).toThrow('reportEvent:fail not supported')
  expect(() => reportMonitor('1', 1)).toThrow('reportMonitor:fail not supported')
  expect(() => getExptInfoSync()).toThrow('getExptInfoSync:fail not supported')
  await expect(getCommonConfig({ mode: 0 })).rejects.toMatchObject({ errMsg: 'getCommonConfig:fail not supported' })
  const report = vi.fn()
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', { taro: {
    canIUse: (name: string) => name === 'getCommonConfig.object.mode.1' || name === 'reportPerformance',
    reportPerformance: report
  } })
  expect(canIUse('getCommonConfig.object.mode.1')).toBe(true)
  expect(canIUse('getCommonConfig.object.mode.0')).toBe(false)
  expect(canIUse('reportPerformance')).toBe(true)
  expect(reportPerformance(1, 2, 'checkout')).toBeUndefined()
  expect(report).toHaveBeenCalledWith(1, 2, 'checkout')
})

it('does not clear the default database for a host client without an app ID', () => {
  vi.stubGlobal('__DGZ_GLOBAL_CURRENT_MP_CLIENT__', {})
  expect(() => clearStorageSync()).toThrow(/appId/)
  vi.stubGlobal('__APP_DEFINE_APPID__', 'packaged')
  setStorageSync('key', 17)
  vi.unstubAllGlobals()
  bind('packaged')
  expect(getStorageSync('key')).toBe(17)
})
