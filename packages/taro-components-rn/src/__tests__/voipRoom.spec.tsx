import React from 'react'
import { render } from '@testing-library/react-native'
import VoipRoom from '../components/VoipRoom'

const host = globalThis as any
const previous = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
afterEach(() => {
  if (previous === undefined) delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  else host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = previous
})

it('selects camera and remote modes and keeps the mounted owner when another window opens', () => {
  let props: any
  const onError = jest.fn()
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramVoipRoom: (p: any) => { props = p; return null } }
  const view = render(<VoipRoom id='self' onError={onError} />)
  expect(props).toMatchObject({ mode: 'camera', devicePosition: 'front', objectFit: 'fill' })
  const other = jest.fn()
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramVoipRoom: other }
  view.rerender(<VoipRoom id='peer' mode='video' openId='b' objectFit='cover' onError={onError} />)
  expect(other).not.toHaveBeenCalled()
  expect(props).toMatchObject({ mode: 'video', openId: 'b', objectFit: 'cover' })
  props.onFailure()
  expect(onError.mock.calls[0][0]).toMatchObject({ type: 'error', detail: { errCode: -1000 } })
  view.unmount()
})

it('reports missing service and rejects a missing remote member', () => {
  delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  const onError = jest.fn()
  const view = render(<VoipRoom onError={onError} />)
  expect(onError).toHaveBeenCalledTimes(1)
  view.unmount()
  const native = jest.fn()
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramVoipRoom: native }
  const remote = render(<VoipRoom mode='video' onError={onError} />)
  expect(onError).toHaveBeenCalledTimes(2)
  expect(native).not.toHaveBeenCalled()
  remote.unmount()
})
