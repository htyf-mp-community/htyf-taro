import { render, waitFor } from '@testing-library/react-native'
import * as React from 'react'

import { _Camera } from '../components/Camera'

jest.mock('expo-camera', () => ({
  Camera: { requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }) },
  CameraView: 'CameraView',
}))

describe('Camera', () => {
  it('shows permission denial', async () => {
    const screen = render(<_Camera id='id' ratio='' />)
    await waitFor(() => expect(screen.getByText('No access to camera')).toBeTruthy())
  })
})

it('dispatches recording interruptions to the mounted camera only', async () => {
  const { QueryContext, QueryScope } = require('../query')
  const scope = new QueryScope()
  const onStop = jest.fn()
  require('expo-camera').Camera.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: true })
  const screen = render(<QueryContext.Provider value={scope}>
    <_Camera id='main' onStop={onStop} />
  </QueryContext.Provider>)
  await waitFor(() => expect(screen.UNSAFE_getByType(_Camera).instance.state.hasPermission).toBe(true))
  const handle = scope.cameraLocator('main')()
  handle.recordingInterrupted()
  expect(onStop).toHaveBeenCalledTimes(1)
  screen.unmount()
  handle.recordingInterrupted()
  expect(onStop).toHaveBeenCalledTimes(1)
})

it('unregisters the camera on page exit and reports denied access', async () => {
  const { QueryContext, QueryScope } = require('../query')
  const scope = new QueryScope()
  const onError = jest.fn()
  const screen = render(<QueryContext.Provider value={scope}>
    <_Camera id='main' onError={onError} />
  </QueryContext.Provider>)
  await waitFor(() => expect(onError).toHaveBeenCalledWith({ detail: { errMsg: 'permission denied' } }))
  expect(scope.cameraLocator()()).toBe(scope.cameraLocator('main')())
  screen.unmount()
  expect(() => scope.cameraLocator()()).toThrow(/not found/)
})
