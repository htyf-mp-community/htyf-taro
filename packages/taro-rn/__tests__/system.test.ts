import { getSystemInfo } from '../src/lib/getSystemInfo'
import { getSystemInfoSync } from '../src/lib/getSystemInfoSync'
import { PixelRatio } from 'react-native'
import { getAppBaseInfo } from '../src/lib/getAppBaseInfo'

const Taro = { getSystemInfo, getSystemInfoSync }

describe('system', () => {
  it('separates the scaled font size in px from the unitless scale', async () => {
    const scale = jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1.25)
    try {
      const expected = { fontSizeSetting: 20, fontSizeScaleFactor: 1.25 }
      expect(getAppBaseInfo()).toMatchObject(expected)
      expect(getSystemInfoSync()).toMatchObject(expected)
      await expect(getSystemInfo({})).resolves.toMatchObject(expected)
    } finally { scale.mockRestore() }
  })
  describe('getSystemInfoSync', () => {
    test('能同步返回正确的系统信息', () => {
      const expectRes = {
        brand: expect.any(String),
        model: expect.any(String),
        pixelRatio: expect.any(Number),
        safeArea: expect.any(Object),
        screenWidth: expect.any(Number),
        screenHeight: expect.any(Number),
        windowWidth: expect.any(Number),
        windowHeight: expect.any(Number),
        statusBarHeight: expect.any(Number),
        language: expect.any(String),
        version: expect.any(String),
        system: expect.any(String),
        platform: expect.any(String),
        fontSizeSetting: expect.any(Number),
        SDKVersion: expect.stringMatching(/^\d+\.\d+\.\d+/)
      }

      const res = Taro.getSystemInfoSync()
      expect(res).toEqual(expect.objectContaining(expectRes))
    })
  })

  describe('getSystemInfo', () => {
    test('能异步返回正确的系统信息', () => {
      const success = jest.fn()
      const fail = jest.fn()
      const complete = jest.fn()
      const expectRes = {
        brand: expect.any(String),
        model: expect.any(String),
        pixelRatio: expect.any(Number),
        safeArea: expect.any(Object),
        screenWidth: expect.any(Number),
        screenHeight: expect.any(Number),
        windowWidth: expect.any(Number),
        windowHeight: expect.any(Number),
        statusBarHeight: expect.any(Number),
        language: expect.any(String),
        version: expect.any(String),
        system: expect.any(String),
        platform: expect.any(String),
        fontSizeSetting: expect.any(Number),
        SDKVersion: expect.stringMatching(/^\d+\.\d+\.\d+/)
      }

      expect.assertions(4)

      return Taro.getSystemInfo({
        success,
        fail,
        complete
      }).then((res) => {
        expect(success.mock.calls.length).toBe(1)
        expect(fail.mock.calls.length).toBe(0)
        expect(complete.mock.calls.length).toBe(1)
        expect(res).toEqual(expect.objectContaining(expectRes))
      })
    })
  })
})
