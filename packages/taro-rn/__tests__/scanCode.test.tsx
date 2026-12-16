import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { RootSiblingParent } from 'react-native-root-siblings'

import { scanCode } from '../src/lib/scanCode'

describe('scanCode', () => {
  it('settles once on close and respects onlyFromCamera', async () => {
    // @ts-ignore
    const { getByLabelText, queryByLabelText } = render(<RootSiblingParent />)
    const fail = jest.fn()
    const complete = jest.fn()
    const task = scanCode({ onlyFromCamera: true, fail, complete })
    const close = await waitFor(() => getByLabelText('Close'))
    expect(queryByLabelText('Album')).toBeNull()
    fireEvent.press(close)
    await expect(task).rejects.toEqual({ errMsg: 'scanCode:fail cancel' })
    expect(fail).toHaveBeenCalledTimes(1)
    expect(complete).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(queryByLabelText('Close')).toBeNull())
  })
})

it('revoking camera permission closes the live scanner and completes only once', async () => {
  const key = '__DGZ_GLOBAL_CURRENT_MP_CLIENT__'
  const original = globalThis[key]
  let revoke: (value: boolean) => void
  const remove = jest.fn(), complete = jest.fn()
  globalThis[key] = { miniProgramPermissions: { allowed: () => true, request: async () => {},
    subscribe: (_, listener) => { revoke = listener; return remove } } }
  const screen = render(<RootSiblingParent />)
  try {
    const task = scanCode({ onlyFromCamera: true, complete })
    await waitFor(() => expect(screen.getByLabelText('Close')).toBeTruthy())
    const { act } = require('@testing-library/react-native')
    act(() => revoke!(false))
    await expect(task).rejects.toEqual({ errMsg: 'scanCode:fail auth deny' })
    await waitFor(() => expect(screen.queryByLabelText('Close')).toBeNull())
    expect(remove).toHaveBeenCalledTimes(1)
    expect(complete).toHaveBeenCalledTimes(1)
  } finally {
    screen.unmount()
    globalThis[key] = original
  }
})
