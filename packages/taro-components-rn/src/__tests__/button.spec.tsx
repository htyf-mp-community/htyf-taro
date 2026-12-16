import { fireEvent, render } from '@testing-library/react-native'
import * as React from 'react'

import Button from '../components/Button'

describe('<Button />', () => {
  it('uses the current app error boundary for click and long press handlers', () => {
    const host = globalThis as any
    const previous = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
    const first = jest.fn(), second = jest.fn()
    const onClick = jest.fn(), onLongPress = jest.fn()
    try {
      host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramErrors: { invoke: first } }
      const { getByText } = render(<Button onClick={onClick} onLongPress={onLongPress}>HANDLERS</Button>)
      fireEvent.press(getByText('HANDLERS'))
      host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramErrors: { invoke: second } }
      fireEvent(getByText('HANDLERS'), 'longPress')
      expect(first).toHaveBeenCalledWith(onClick, undefined, [expect.objectContaining({ type: 'tap' })])
      expect(second).toHaveBeenCalledWith(onLongPress, undefined, [expect.objectContaining({ type: 'longpress' })])
    } finally {
      if (previous === undefined) delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
      else host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = previous
    }
  })

  it('render default', () => {
    const { getByTestId, getAllByText, getByRole } = render(<Button>BUTTON</Button>)
    expect(getAllByText('BUTTON')).toHaveLength(1)
    expect(() => getByTestId('loading')).toThrow(
      'Unable to find an element with testID: loading'
    )
    expect(getByRole('button', { disabled: false })).toBeTruthy()
  })

  it('render loading button', () => {
    const { getByTestId, getByLabelText } = render(<Button loading />)
    expect(getByTestId('loading')).toHaveStyle({
      marginRight: 0
    })
    expect(getByLabelText('loading image').props.source.testUri).toContain('loading.png')
  })

  it('render loading & warn button with text', () => {
    const { getByTestId, getByLabelText } = render(<Button type='warn' loading >BUTTON</Button>)
    expect(getByTestId('loading')).toHaveStyle({
      marginRight: 5
    })
    expect(getByLabelText('loading image').props.source.testUri).toContain('loading-warn.png')
  })

  it('disabled button', () => {
    const { getAllByA11yState } = render(<Button disabled />)
    expect(getAllByA11yState({ disabled: true })).toHaveLength(1)
  })

  it('mini size', () => {
    const { getByText, getByRole } = render(<Button size="mini">BUTTON</Button>)
    const text = getByText('BUTTON')
    const view = getByRole('button', { disabled: false })
    expect(view).toContainElement(text)
    expect(view).toHaveStyle({
      height: 30
    })
  })

  it('plain button', () => {
    const { getByA11yState } = render(<Button plain />)
    const view = getByA11yState({ disabled: false })
    expect(view).toHaveStyle({
      backgroundColor: 'transparent'
    })
  })

  it('plain and disabled button', () => {
    const { getByText } = render(<Button disabled plain>BUTTON</Button>)
    const text = getByText('BUTTON')
    expect(text).toHaveStyle({
      color: 'rgba(53,53,53,0.6)'
    })
  })

  it('type primary and disabled', () => {
    const { getByText } = render(<Button type="primary" disabled>BUTTON</Button>)
    const text = getByText('BUTTON')
    expect(text).toHaveStyle({
      color: 'rgba(255,255,255,0.6)'
    })
  })

  it('onClick', () => {
    const onClick = jest.fn()
    const { getByText } = render(<Button onClick={onClick}>BUTTON</Button>)
    fireEvent.press(getByText('BUTTON'))
    expect(onClick).toHaveBeenCalled()
  })
})

it('dispatches the privacy event only for an enabled matching button after its own host confirms', () => {
  const host = globalThis as any
  const previous = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  let confirm: () => void
  const gate = jest.fn((_id: string, callback: () => void) => { confirm = callback })
  const agree = jest.fn()
  try {
    host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramPrivacyButton: gate }
    const screen = render(<Button id='yes' openType='agreePrivacyAuthorization' onAgreePrivacyAuthorization={agree}>同意</Button>)
    host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = {}
    fireEvent.press(screen.getByText('同意'))
    expect(gate).toHaveBeenCalledWith('yes', expect.any(Function))
    expect(agree).not.toHaveBeenCalled()
    confirm!()
    expect(agree).toHaveBeenCalledWith(expect.objectContaining({ type: 'agreeprivacyauthorization',
      currentTarget: expect.objectContaining({ id: 'yes' }) }))
    screen.rerender(<Button id='yes' disabled openType='agreePrivacyAuthorization' onAgreePrivacyAuthorization={agree}>同意</Button>)
    fireEvent.press(screen.getByText('同意'))
    screen.rerender(<Button id='normal' onAgreePrivacyAuthorization={agree}>同意</Button>)
    fireEvent.press(screen.getByText('同意'))
    expect(gate).toHaveBeenCalledTimes(1)
    screen.unmount()
    confirm!()
    expect(agree).toHaveBeenCalledTimes(1)
  } finally {
    host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = previous
  }
})

it('forwards a share button id and dataset to the owning window and keeps normal clicks working', () => {
  const host = globalThis as any
  const previous = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  const share = jest.fn(async () => {})
  const click = jest.fn()
  try {
    host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { shareMiniProgramButton: share }
    const screen = render(<Button id='details' openType='share' data-item-id='42' onClick={click}>分享</Button>)
    fireEvent.press(screen.getByText('分享'))
    expect(share).toHaveBeenCalledWith({id: 'details', dataset: {itemId: '42'}})
    expect(click).toHaveBeenCalledTimes(1)
    screen.rerender(<Button disabled openType='share'>分享</Button>)
    fireEvent.press(screen.getByText('分享'))
    expect(share).toHaveBeenCalledTimes(1)
    screen.unmount()
  } finally {
    host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = previous
  }
})
