import { getLocation } from '../src/lib/getLocation'
import { createLocationApi } from '../src/lib/location'
import { mockGetCurrentPosition, mockRequestPermission, mockUnwatch, mockWatchPosition } from './__mock__/mockRNCGeolocation'

const fix = {
  coords: { latitude: 39.908823, longitude: 116.39747, altitude: 10, accuracy: 2, speed: 0 },
  timestamp: 123
}

test('single fixes default to WGS-84 and honor explicit GCJ-02 and accuracy options', async () => {
  mockGetCurrentPosition.mockResolvedValueOnce(fix).mockResolvedValueOnce(fix)
  await expect(getLocation()).resolves.toMatchObject({ latitude: fix.coords.latitude, horizontalAccuracy: 2 })
  const complete = jest.fn()
  const result = await getLocation({ type: 'gcj02', isHighAccuracy: true, complete })
  expect(result.latitude).toBeCloseTo(39.910226, 5)
  expect(result.longitude).toBeCloseTo(116.403714, 5)
  expect(mockGetCurrentPosition).toHaveBeenLastCalledWith(expect.objectContaining({ accuracy: { android: 'high', ios: 'best' } }))
  expect(complete).toHaveBeenCalledWith(result)
})

test('permission denial finishes once and never starts a fix', async () => {
  mockGetCurrentPosition.mockClear()
  mockRequestPermission.mockResolvedValueOnce('denied')
  const fail = jest.fn()
  const complete = jest.fn()
  await expect(getLocation({ fail, complete })).rejects.toEqual({ errMsg: 'getLocation:fail permission denied' })
  expect(mockGetCurrentPosition).not.toHaveBeenCalled()
  expect(fail).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledTimes(1)
})

test('watch defaults to GCJ-02 and drops events after an error', async () => {
  const api = createLocationApi()
  const changed = jest.fn()
  const failed = jest.fn()
  api.onLocationChange(changed)
  api.onLocationChangeError(failed)
  await api.startLocationUpdate()
  const [change, error] = (mockWatchPosition as jest.Mock).mock.calls[0]
  change(fix)
  expect(changed.mock.calls[0][0].latitude).toBeCloseTo(39.910226, 5)
  error({ code: 'timeout', message: 'timeout' })
  change(fix)
  expect(changed).toHaveBeenCalledTimes(1)
  expect(failed).toHaveBeenCalledWith(expect.objectContaining({ errCode: 3 }))
  expect(mockUnwatch).toHaveBeenCalledWith('watch-token')
})

test('fuzzy fixes quantize the same source point before conversion, omitting accuracy and motion', async () => {
  const { getFuzzyLocation } = require('../src/lib/getFuzzyLocation')
  const { coordinates } = require('../src/utils/coordinates')
  mockGetCurrentPosition.mockResolvedValueOnce(fix).mockResolvedValueOnce(fix)
  const complete = jest.fn()
  const r = await getFuzzyLocation({ complete })
  expect(r).toEqual({ latitude: 39.9, longitude: 116.4, errMsg: 'getFuzzyLocation:ok' })
  expect(complete).toHaveBeenCalledWith(r)
  expect(mockGetCurrentPosition).toHaveBeenLastCalledWith(expect.objectContaining({
    granularity: 'coarse', accuracy: { android: 'low', ios: 'reduced' }
  }))
  await expect(getFuzzyLocation({ type: 'gcj02' })).resolves.toMatchObject(coordinates(39.9, 116.4, 'gcj02'))
})

test('fuzzy permission denial and invalid coordinate systems never request a fix', async () => {
  const { getFuzzyLocation } = require('../src/lib/getFuzzyLocation')
  mockGetCurrentPosition.mockClear()
  mockRequestPermission.mockResolvedValueOnce('denied')
  await expect(getFuzzyLocation()).rejects.toEqual({ errMsg: 'getFuzzyLocation:fail permission denied' })
  await expect(getFuzzyLocation({ type: 'invalid' })).rejects.toEqual({ errMsg: 'getFuzzyLocation:fail invalid coordinate type' })
  expect(mockGetCurrentPosition).not.toHaveBeenCalled()
})

test('revoking the location scope unsubscribes immediately and ignores late native fixes', async () => {
  let change: (allowed: boolean) => void
  const off = jest.fn()
  const access = { request: jest.fn(async () => {}), allowed: () => true,
    subscribe: jest.fn((_, callback) => { change = callback; return off }) }
  const api = createLocationApi(access)
  const changed = jest.fn(), errors = jest.fn()
  api.onLocationChange(changed)
  api.onLocationChangeError(errors)
  mockWatchPosition.mockClear()
  mockUnwatch.mockClear()
  await api.startLocationUpdate()
  const [update] = (mockWatchPosition as jest.Mock).mock.calls[0]
  update(fix)
  change!(false)
  update(fix)
  expect(access.request).toHaveBeenCalledWith('scope.userLocation', 'startLocationUpdate')
  expect(changed).toHaveBeenCalledTimes(1)
  expect(errors).toHaveBeenCalledWith({ errCode: 1, errMsg: 'onLocationChangeError:fail auth deny' })
  expect(mockUnwatch).toHaveBeenCalledWith('watch-token')
  expect(off).toHaveBeenCalledTimes(1)
})

test('precise and fuzzy scopes are distinct and a late location cannot pass revocation', async () => {
  const { getNativeLocation } = require('../src/lib/getLocation/native')
  const { getNativeFuzzyLocation } = require('../src/lib/getFuzzyLocation/native')
  const access = { request: jest.fn(async scope => {
    if (scope === 'scope.userLocation') throw Error('auth deny')
  }), allowed: jest.fn(() => true) }
  mockGetCurrentPosition.mockClear()
  await expect(getNativeLocation({}, access)).rejects.toEqual({ errMsg: 'getLocation:fail auth deny' })
  expect(mockGetCurrentPosition).not.toHaveBeenCalled()
  mockGetCurrentPosition.mockImplementationOnce(async () => {
    access.allowed.mockReturnValue(false)
    return fix
  })
  await expect(getNativeFuzzyLocation({}, access)).rejects.toEqual({ errMsg: 'getFuzzyLocation:fail auth deny' })
  expect(access.request.mock.calls.map(([key]) => key)).toEqual(['scope.userLocation', 'scope.userFuzzyLocation'])
})
