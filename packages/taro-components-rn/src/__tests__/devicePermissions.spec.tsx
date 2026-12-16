import { act, render, waitFor } from '@testing-library/react-native'
import * as React from 'react'
import { Camera } from 'expo-camera'
import { _Camera } from '../components/Camera'
import Map from '../components/Map'

jest.mock('expo-camera', () => ({
  Camera: { requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }) },
  CameraView: 'CameraView'
}))
jest.mock('react-native-maps', () => ({ __esModule: true, default: 'MapView' }))

const original = (globalThis as any).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
function install () {
  const subscribers = new globalThis.Map<string, (next: boolean) => void>()
  const access = {
    allowed: jest.fn(() => true),
    request: jest.fn(async () => {}),
    subscribe: jest.fn((key, fn) => {
      subscribers.set(key, fn)
      return () => subscribers.delete(key)
    })
  }
  const authorize = jest.fn(async () => ({}))
  ;(globalThis as any).__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramPermissions: access, taro: { authorize } }
  return { access, subscribers, authorize }
}

afterEach(() => {
  ;(globalThis as any).__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = original
  jest.clearAllMocks()
})

it('does not ask the OS for camera access after the mini-program permission is denied', async () => {
  const { access } = install()
  access.request.mockRejectedValueOnce(Error('auth deny'))
  const onError = jest.fn()
  const screen = render(<_Camera id='camera' onError={onError} />)
  await waitFor(() => expect(screen.getByText('No access to camera')).toBeTruthy())
  expect(Camera.requestCameraPermissionsAsync).not.toHaveBeenCalled()
  expect(onError).toHaveBeenCalledWith({ detail: { errMsg: 'auth deny' } })
  screen.unmount()
})

it('a camera follows the original app and drops stale barcode callbacks after permission is revoked', async () => {
  const { subscribers } = install()
  const onScanCode = jest.fn()
  const screen = render(<_Camera id='camera' mode='scanCode' onScanCode={onScanCode} />)
  await waitFor(() => expect(screen.UNSAFE_getByType('CameraView' as any)).toBeTruthy())
  const scan = screen.UNSAFE_getByType('CameraView' as any).props.onBarcodeScanned
  scan({ data: 'first' })
  install()
  act(() => subscribers.get('scope.camera')!(false))
  expect(screen.getByText('No access to camera')).toBeTruthy()
  scan({ data: 'late' })
  expect(onScanCode).toHaveBeenCalledTimes(1)
  act(() => subscribers.get('scope.camera')!(true))
  await waitFor(() => expect(screen.UNSAFE_getByType('CameraView' as any)).toBeTruthy())
  screen.unmount()
  expect(subscribers.size).toBe(0)
})

it('the map keeps the location layer off until authorized, and disables it on revoke', async () => {
  const { subscribers, authorize } = install()
  const screen = render(<Map longitude={1} latitude={2} showLocation={false} />)
  const shown = () => screen.UNSAFE_getByType('MapView' as any).props.showsUserLocation
  expect(shown()).toBe(false)
  expect(authorize).not.toHaveBeenCalled()
  screen.rerender(<Map longitude={1} latitude={2} showLocation />)
  await waitFor(() => expect(shown()).toBe(true))
  expect(authorize).toHaveBeenCalledWith({ scope: 'scope.userLocation' })
  act(() => subscribers.get('scope.userLocation')!(false))
  expect(shown()).toBe(false)
  screen.unmount()
  expect(subscribers.size).toBe(0)
})

it('a location reply after showLocation is turned off cannot re-enable the indicator', async () => {
  const { authorize, subscribers } = install()
  let grant!: () => void
  authorize.mockImplementationOnce(() => new Promise(resolve => { grant = () => resolve({}) }))
  const screen = render(<Map longitude={1} latitude={2} showLocation />)
  screen.rerender(<Map longitude={1} latitude={2} showLocation={false} />)
  await act(async () => { grant() })
  expect(screen.UNSAFE_getByType('MapView' as any).props.showsUserLocation).toBe(false)
  expect(subscribers.size).toBe(0)
  screen.unmount()
})
