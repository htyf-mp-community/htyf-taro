import { fireEvent, render } from '@testing-library/react-native'
import * as React from 'react'

import Input from '../components/Input'

describe('<Input /> & <Textarea>', () => {
  it('preserves defaults and explicit overrides without function defaultProps', () => {
    const { getByPlaceholderText, rerender } = render(<Input placeholder="defaults" />)
    expect(getByPlaceholderText('defaults')).toHaveProp('returnKeyType', 'done')
    expect(getByPlaceholderText('defaults')).toHaveProp('maxLength', 140)
    expect(getByPlaceholderText('defaults')).toHaveProp('keyboardType', 'default')
    rerender(<Input placeholder="defaults" confirmType="search" maxlength={-1} />)
    expect(getByPlaceholderText('defaults')).toHaveProp('returnKeyType', 'search')
    expect(getByPlaceholderText('defaults').props.maxLength).toBeUndefined()
  })

  describe('events', () => {
    it('keeps the uncontrolled default on focus and blur and confirms once per return', () => {
      const focus = jest.fn(), blur = jest.fn(), confirm = jest.fn(), key = jest.fn()
      const screen = render(<Input defaultValue='初始值' placeholder='field' onFocus={focus}
        onBlur={blur} onConfirm={confirm} onKeyDown={key} />)
      const input = screen.getByPlaceholderText('field')
      fireEvent(input, 'focus')
      fireEvent(input, 'keyPress', { nativeEvent: { key: 'Enter' } })
      fireEvent(input, 'submitEditing', { nativeEvent: { text: '初始值' } })
      fireEvent(input, 'blur')
      for (const handler of [focus, blur, confirm, key]) {
        expect(handler).toHaveBeenCalledTimes(1)
        expect(handler.mock.calls[0][0].detail.value).toBe('初始值')
      }
      fireEvent.changeText(input, '')
      fireEvent(input, 'submitEditing', { nativeEvent: { text: '' } })
      expect(confirm.mock.calls[1][0].detail.value).toBe('')
    })

    it('onKeyDown', () => {
      const onKeyDown = jest.fn()
      const { getByPlaceholderText } = render(<Input onKeyDown={onKeyDown} placeholder="placeholder" />)
      fireEvent(getByPlaceholderText('placeholder'), 'KeyPress', { nativeEvent: { key: 'Enter' } })
      expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({
        which: 13,
        target: expect.objectContaining({
          value: expect.any(String)
        })
      }))
    })
  })

  describe('prop value changed', () => {
    it('should be new value', async () => {
      const onChange = jest.fn().mockImplementation(res => {
        expect(res).toMatchObject({
          target: expect.objectContaining({
            value: expect.any(String)
          }),
          detail: expect.objectContaining({
            value: expect.any(String)
          })
        })
        return res.detail.value
      })
      const { getByPlaceholderText } = render(<Input onChange={onChange} value={'default text'} placeholder="placeholder" />)
      const input = getByPlaceholderText('placeholder')
      expect(input).toHaveProp('value', 'default text')
      fireEvent.changeText(input, 'new text')
      // expect(input).toHaveProp('value', 'new text')
    })
  })
})
