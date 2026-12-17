import React from 'react'
import { Keyboard, Platform } from 'react-native'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import { RootSiblingParent } from 'react-native-root-siblings'
import { getApp, onAppHide, offAppHide } from '@htyf-mp/taro-runtime-rn'
import { geocodeAsync, reverseGeocodeAsync } from 'expo-location'
import { mockGetCurrentPosition, mockRequestPermission } from './__mock__/mockRNCGeolocation'
import { choosePoi } from '../src/lib/choosePoi'
import { findCities, selectCity } from '../src/lib/choosePoi/places'
import { dismissLocation } from '../src/lib/mapScreen'
import { requestCoarsePermission } from '../src/utils/locationPermission'

jest.mock('@htyf-mp/taro-runtime-rn', () => ({ getApp: jest.fn(), onAppHide: jest.fn(), offAppHide: jest.fn() }))
jest.mock('expo-location', () => ({ geocodeAsync: jest.fn(), reverseGeocodeAsync: jest.fn() }))
jest.mock('../src/utils/locationPermission', () => ({ requestCoarsePermission: jest.fn(async () => true) }))

const before = (globalThis as any).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
const os = Platform.OS
// jest-expo stubs the native emitter without a subscription handle.
beforeAll(() => { jest.spyOn(Keyboard, 'addListener').mockImplementation(() => ({ remove: jest.fn() } as any)) })
afterAll(() => { jest.restoreAllMocks() })
const coords = { latitude: 39.908823, longitude: 116.39747 }
const address = { name: '广场', formattedAddress: '北京市东城区广场', city: 'Beijing', region: '北京市' }
const access = {
  privacy: jest.fn(async () => {}), request: jest.fn(async () => {}), allowed: jest.fn(() => true),
  subscribe: jest.fn(() => jest.fn())
}
beforeEach(() => {
  jest.clearAllMocks()
  ;(globalThis as any).__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramPermissions: access }
  ;(getApp as jest.Mock).mockReturnValue({ config: { requiredPrivateInfos: ['choosePoi'] } })
  ;(geocodeAsync as jest.Mock).mockResolvedValue([coords])
  ;(reverseGeocodeAsync as jest.Mock).mockResolvedValue([address])
  mockGetCurrentPosition.mockResolvedValue({ coords })
})

afterEach(() => {
  dismissLocation()
  Platform.OS = os
  ;(globalThis as any).__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = before
})

it('requires declaration before a privacy request, and refuses privacy denial before showing the list', async () => {
  ;(getApp as jest.Mock).mockReturnValueOnce({ config: {} })
  const fail = jest.fn(), complete = jest.fn()
  await expect(choosePoi({ fail, complete })).rejects.toMatchObject({ errMsg: /requiredPrivateInfos/ })
  expect(fail).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledWith(fail.mock.calls[0][0])
  expect(access.privacy).not.toHaveBeenCalled()
  access.privacy.mockRejectedValueOnce(Error('privacy denied'))
  await expect(choosePoi({})).rejects.toMatchObject({ errMsg: 'choosePoi:fail privacy denied' })
  expect(access.privacy).toHaveBeenCalledWith('choosePoi')
  expect(offAppHide).toHaveBeenCalledWith((onAppHide as jest.Mock).mock.calls[0][0])
})

it('offers distinct homonyms and real offline centers with no GPS, geocoding or location authorization', async () => {
  const all = findCities('')
  expect(new Set(all.map(r => r[0])).size).toBe(all.length)
  expect(all.filter(row => row[4] != null).length).toBeGreaterThan(340)
  for (const row of all.filter(row => row[4] != null)) {
    const result = await selectCity(row, undefined, () => true)
    expect(result.latitude).toBeGreaterThan(15)
    expect(result.longitude).toBeLessThan(136)
  }
  expect(findCities('SUZHOU').map(x => x[1])).toEqual(['苏州市', '宿州市'])
  const screen = render(<RootSiblingParent />)
  const events: string[] = []
  const task = choosePoi({ success: r => events.push(r.errMsg), complete: () => events.push('complete') })
  const input = await screen.findByLabelText('搜索城市或地点')
  fireEvent.changeText(input, 'chengdu')
  fireEvent.press(await screen.findByText('成都市'))
  await expect(task).resolves.toEqual({ type: 1, city: 510100, name: '成都市', address: '四川省成都市',
    latitude: 30.659462, longitude: 104.065735, errMsg: 'choosePoi:ok' })
  expect(events).toEqual(['choosePoi:ok', 'complete'])
  expect(access.request).not.toHaveBeenCalled()
  expect(mockGetCurrentPosition).not.toHaveBeenCalled()
  expect(geocodeAsync).not.toHaveBeenCalled()
})

it('returns only the selected POI and GCJ-02 coordinates after explicit approval, including search alternatives', async () => {
  const screen = render(<RootSiblingParent />)
  const task = choosePoi({})
  ;(reverseGeocodeAsync as jest.Mock).mockResolvedValueOnce([address, { ...address, name: '另一地点' }])
  fireEvent.press(await screen.findByText('使用当前位置'))
  expect(await screen.findByText('另一地点')).toBeTruthy()
  expect(access.request).toHaveBeenCalledWith('scope.userLocation', 'choosePoi')
  expect(reverseGeocodeAsync).toHaveBeenCalledWith(coords)
  fireEvent.press(screen.getByText('广场'))
  const selection = await task
  expect(selection).toMatchObject({ type: 2, city: 110100, name: '广场', address: address.formattedAddress, errMsg: 'choosePoi:ok' })
  expect(selection.latitude).toBeCloseTo(39.910226, 5)
  expect(selection.longitude).toBeCloseTo(116.403714, 5)
})

it('never discloses the device fix or street if a city is chosen after lookup', async () => {
  const screen = render(<RootSiblingParent />)
  const task = choosePoi({})
  fireEvent.press(await screen.findByText('使用当前位置'))
  await screen.findByText('广场')
  fireEvent.press(screen.getAllByText('北京市')[0])
  await expect(task).resolves.toEqual({ type: 1, city: 110100, address: '北京市', name: '北京市',
    latitude: 39.904989, longitude: 116.405285, errMsg: 'choosePoi:ok' })
})

it('requests only Android coarse access for address search and ignores an older reply after the input changes', async () => {
  Platform.OS = 'android'
  const screen = render(<RootSiblingParent />)
  const task = choosePoi({})
  let resolve
  ;(geocodeAsync as jest.Mock).mockReturnValueOnce(new Promise(r => { resolve = r }))
  const input = await screen.findByLabelText('搜索城市或地点')
  fireEvent.changeText(input, '旧地址')
  fireEvent.press(screen.getByText('查地点'))
  await waitFor(() => expect(geocodeAsync).toHaveBeenCalledWith('旧地址'))
  fireEvent.changeText(input, '广场')
  fireEvent.press(screen.getByText('查地点'))
  await screen.findByText('广场')
  await act(async () => { resolve([{ latitude: 31, longitude: 123 }]) })
  expect(reverseGeocodeAsync).toHaveBeenCalledTimes(1)
  expect(access.request).toHaveBeenCalledWith('scope.userFuzzyLocation', 'choosePoi')
  expect(requestCoarsePermission).toHaveBeenCalled()
  expect(mockGetCurrentPosition).not.toHaveBeenCalled()
  fireEvent.press(screen.getByText('广场'))
  await expect(task).resolves.toMatchObject({ type: 2, name: '广场' })
})

it('keeps the city list usable if precise permission is denied and cancels exactly once on back', async () => {
  const screen = render(<RootSiblingParent />)
  const fail = jest.fn(), complete = jest.fn()
  const task = choosePoi({ fail, complete })
  mockRequestPermission.mockResolvedValueOnce('denied')
  fireEvent.press(await screen.findByText('使用当前位置'))
  await screen.findByText(/仍可选择离线城市/)
  expect(mockGetCurrentPosition).not.toHaveBeenCalled()
  expect(screen.getAllByText('北京市').length).toBeGreaterThan(0)
  fireEvent.press(screen.getByText('取消'))
  await expect(task).rejects.toEqual({ errMsg: 'choosePoi:fail cancel' })
  dismissLocation()
  expect(fail).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledTimes(1)
})

it('dismisses a pending location request on revocation, before it can ask for a native fix', async () => {
  const screen = render(<RootSiblingParent />)
  let grant
  access.request.mockReturnValueOnce(new Promise<void>(r => { grant = r }))
  const task = choosePoi({})
  fireEvent.press(await screen.findByText('使用当前位置'))
  await waitFor(() => expect(access.request).toHaveBeenCalled())
  const [scope, listener] = access.subscribe.mock.calls[0] as any
  expect(scope).toBe('scope.userLocation')
  act(() => listener(false))
  await expect(task).rejects.toMatchObject({ errMsg: 'choosePoi:fail auth deny' })
  await act(async () => { grant() })
  expect(mockRequestPermission).not.toHaveBeenCalled()
  expect(access.subscribe.mock.results[0].value).toHaveBeenCalledTimes(1)
})

it('replaces only the active dialog and ignores delayed privacy approval after the app hides', async () => {
  const screen = render(<RootSiblingParent />)
  let finish
  access.privacy.mockReturnValueOnce(new Promise<void>(r => { finish = r }))
  const first = choosePoi({})
  const second = choosePoi({})
  await expect(first).rejects.toMatchObject({ errMsg: /cancel/ })
  await screen.findByText('选择位置')
  act(() => (onAppHide as jest.Mock).mock.calls[1][0]())
  await expect(second).rejects.toMatchObject({ errMsg: /cancel/ })
  await act(async () => { finish() })
  // Avoid formatting the whole native tree while the portal is still unmounting.
  await waitFor(() => expect(screen.queryAllByText('选择位置').length).toBe(0))
})
