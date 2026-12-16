import { Linking, PermissionsAndroid, Platform } from 'react-native'
import { getFuzzyLocation } from '../src/lib/getFuzzyLocation'
import { openSystemBluetoothSetting } from '../src/lib/openSystemBluetoothSetting'
import { sendSms } from '../src/lib/sendSms'
import { preciseLocationGranted } from '../src/utils/locationPermission'
import { mockGetCurrentPosition, mockRequestPermission } from './__mock__/mockRNCGeolocation'

const platform = Platform.OS
afterEach(() => {
  Object.assign(Platform, { OS: platform })
  jest.restoreAllMocks()
})

it('opens a composer with an encoded message and prevents recipient parameters', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
  const content = '你好 &body= + #'
  const success = jest.fn()
  const complete = jest.fn()
  const result = await sendSms({ phoneNumber: '+86 (10) 123-456', content, success, complete })
  expect(open).toHaveBeenCalledWith('sms:+8610123456&body=' + encodeURIComponent(content))
  expect(success).toHaveBeenCalledWith(result)
  expect(complete).toHaveBeenCalledTimes(1)
  await expect(sendSms({ phoneNumber: '100?body=oops' })).rejects.toEqual({ errMsg: 'sendSms:fail invalid phoneNumber' })
  expect(open).toHaveBeenCalledTimes(1)
  Object.assign(Platform, { OS: 'android' })
  open.mockRejectedValueOnce(new Error('no handler'))
  await expect(sendSms({ content })).rejects.toEqual({ errMsg: 'sendSms:fail no handler' })
  expect(open).toHaveBeenLastCalledWith('sms:?body=' + encodeURIComponent(content))
})

it('opens the system Bluetooth panel only on Android', async () => {
  const intent = jest.spyOn(Linking, 'sendIntent').mockResolvedValue(undefined)
  await expect(openSystemBluetoothSetting()).rejects.toMatchObject({ errMsg: 'openSystemBluetoothSetting:fail not supported' })
  expect(intent).not.toHaveBeenCalled()
  Object.assign(Platform, { OS: 'android' })
  await expect(openSystemBluetoothSetting()).resolves.toEqual({ errMsg: 'openSystemBluetoothSetting:ok' })
  expect(intent).toHaveBeenCalledWith('android.settings.BLUETOOTH_SETTINGS')
})

it('asks Android only for coarse access and stops at denial', async () => {
  Object.assign(Platform, { OS: 'android' })
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false)
  const request = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('denied')
  await expect(getFuzzyLocation()).rejects.toMatchObject({ errMsg: 'getFuzzyLocation:fail permission denied' })
  expect(request).toHaveBeenCalledWith('android.permission.ACCESS_COARSE_LOCATION')
  expect(mockRequestPermission).not.toHaveBeenCalled()
  expect(mockGetCurrentPosition).not.toHaveBeenCalled()
})

it('distinguishes reduced and full location authorization on both platforms', () => {
  const check = (details: object) => preciseLocationGranted({ granted: true, ...details } as any)
  expect(check({ ios: { accuracy: 'reduced' } })).toBe(false)
  expect(check({ android: { accuracy: 'coarse' } })).toBe(false)
  expect(check({ ios: { accuracy: 'full' } })).toBe(true)
  expect(check({ android: { accuracy: 'fine' } })).toBe(true)
  expect(check({ granted: false })).toBe(false)
})

it('reports the two scopes independently and does not accept approximate fixes as precise access', async () => {
  const reduced = { granted: true, status: 'granted', android: { accuracy: 'coarse' } } as const
  jest.doMock('expo-location', () => ({
    getForegroundPermissionsAsync: async () => reduced,
    requestForegroundPermissionsAsync: async () => reduced
  }))
  const { getSetting, authorize } = require('../src/lib/permission')
  const expected = { 'scope.userLocation': false, 'scope.userFuzzyLocation': true }
  await expect(getSetting()).resolves.toMatchObject({ authSetting: expected, miniprogramAuthSetting: expected })
  await expect(authorize({ scope: 'scope.userLocation' })).rejects.toMatchObject({ errMsg: 'authorize:fail permission denied' })
})
