import { createNativeSession } from '../src/native'
import { request } from '../src/lib/request'
import { mockRequestPermission, mockUnwatch, mockWatchPosition } from './__mock__/mockRNCGeolocation'

it('releases only the current app’s network, recorder and location session', async () => {
  const a = createNativeSession('test', async () => undefined)
  const b = createNativeSession('test', async () => undefined)
  expect(a.api.getRecorderManager()).toBe(a.api.getRecorderManager())
  expect(a.api.getRecorderManager()).not.toBe(b.api.getRecorderManager())
  const before = global.fetch
  global.fetch = jest.fn(() => new Promise(() => {}))
  globalThis.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { taro: a.api }
  try {
    const task = request({ url: 'https://example.com' })
    const otherTask = b.api.request({ url: 'https://example.com' })
    await a.api.startLocationUpdate()
    a.dispose()
    await expect(task).rejects.toEqual({ errMsg: 'request:fail abort' })
    expect(mockUnwatch).toHaveBeenCalledTimes(1)
    expect(global.fetch.mock.calls[1][1].signal.aborted).toBe(false)
    b.dispose()
    await expect(otherTask).rejects.toEqual({ errMsg: 'request:fail abort' })
  } finally {
    delete globalThis.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
    global.fetch = before
  }
})

it('never starts a watch when an app closes during permission prompt', async () => {
  const session = createNativeSession('test', async () => undefined)
  mockWatchPosition.mockClear()
  mockRequestPermission.mockResolvedValueOnce('granted')
  const pending = session.api.startLocationUpdate()
  session.dispose()
  await expect(pending).rejects.toMatchObject({ errMsg: 'startLocationUpdate:fail cancelled' })
  expect(mockWatchPosition).not.toHaveBeenCalled()
})

jest.mock('expo-audio', () => ({}))

it('rejects pending settings requests on teardown and releases AppState listeners', async () => {
  const { AppState, Linking } = require('react-native')
  const remove = jest.fn()
  const change = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove })
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined)
  try {
    const session = createNativeSession('test', async () => undefined)
    const pending = session.api.openSetting()
    await Promise.resolve()
    expect(open).toHaveBeenCalledTimes(1)
    session.dispose()
    await expect(pending).rejects.toMatchObject({ errMsg: 'openSetting:fail cancel' })
    expect(remove).toHaveBeenCalledTimes(1)
  } finally { change.mockRestore(); open.mockRestore() }
})

it('Taro storage and event exports share the active host subscription instead of opening a second listener', () => {
  const { onNetworkStatusChange } = require('../src/lib/onNetworkStatusChange')
  const { offNetworkStatusChange } = require('../src/lib/offNetworkStatusChange')
  const { onKeyboardHeightChange } = require('../src/lib/onKeyboardHeightChange')
  const { getStorageSync } = require('../src/lib/getStorageSync')
  const { onWindowResize } = require('../src/lib/onWindowResize')
  const api = {
    getStorageSync: jest.fn(() => 'sandbox-value'),
    onWindowResize: jest.fn(), onNetworkStatusChange: jest.fn(), offNetworkStatusChange: jest.fn(),
    onKeyboardHeightChange: jest.fn()
  }
  globalThis.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { taro: api }
  try {
    const fn = jest.fn()
    onNetworkStatusChange(fn)
    onWindowResize(fn)
    onKeyboardHeightChange(fn)
    offNetworkStatusChange(fn)
    expect(getStorageSync('key')).toBe('sandbox-value')
    expect(api.onNetworkStatusChange).toHaveBeenCalledWith(fn)
    expect(api.offNetworkStatusChange).toHaveBeenCalledWith(fn)
    expect(api.onWindowResize).toHaveBeenCalledWith(fn)
    expect(api.onKeyboardHeightChange).toHaveBeenCalledWith(fn)
  } finally { delete globalThis.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ }
})

it('contact photos can only read a live session’s own buffer and enforce the size bound', () => {
  const a = createNativeSession('first', async () => undefined)
  const b = createNativeSession('second', async () => undefined)
  try {
    const photo = a.api.createBufferURL(new Uint8Array([1, 2, 3]))
    expect(a.contactPhoto(photo)).toBe('AQID')
    expect(() => b.contactPhoto(photo)).toThrow()
    expect(() => a.contactPhoto(a.api.createBufferURL(new Uint8Array(0)))).toThrow('size')
    expect(() => a.contactPhoto(a.api.createBufferURL(new Uint8Array(5 * 1024 * 1024 + 1)))).toThrow('size')
    a.api.revokeBufferURL(photo)
    expect(() => a.contactPhoto(photo)).toThrow()
  } finally {
    a.dispose()
    b.dispose()
  }
})
