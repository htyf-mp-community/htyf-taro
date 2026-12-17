import AntPicker from '@ant-design/react-native/lib/picker'
import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import { Text } from 'react-native'
import Picker from '../components/Picker'

it('only commits multi-selector values on confirmation and reports the wheel that moved', () => {
  const onColumnChange = jest.fn()
  const onChange = jest.fn()
  const onCancel = jest.fn()
  const range = [['饭', '粥'], ['猪肉', '牛肉']]
  const page = (value: number[], data = range) => <Picker mode='multiSelector' range={data}
    value={value} onColumnChange={onColumnChange} onChange={onChange} onCancel={onCancel}>
    <Text>选择</Text>
  </Picker>
  const screen = render(page([0, 1]))
  const picker = () => screen.UNSAFE_getByType(AntPicker).props
  act(() => {
    picker().onPickerChange(['粥', '牛肉'], 0)
    picker().onPickerChange(['粥', '猪肉'], 1)
    picker().onVisibleChange(false)
  })
  expect(onColumnChange).toHaveBeenNthCalledWith(1, { detail: { column: 0, value: 1 } })
  expect(onColumnChange).toHaveBeenNthCalledWith(2, { detail: { column: 1, value: 0 } })
  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(onChange).not.toHaveBeenCalled()
  expect(picker().value).toEqual(['饭', '牛肉'])
  act(() => {
    picker().onOk()
    picker().onChange(['粥', '猪肉'])
    picker().onVisibleChange(false)
  })
  expect(onChange).toHaveBeenCalledWith({ detail: { value: [1, 0] } })
  expect(onCancel).toHaveBeenCalledTimes(1)
  screen.rerender(page([1, 0]))
  expect(picker().value).toEqual(['粥', '猪肉'])
  screen.rerender(page([1, 0], [['面', '粉'], ['鸡肉', '牛肉']]))
  expect(picker().value).toEqual(['粉', '鸡肉'])
})

it('uses the confirmed native value for a single selector, including index zero', () => {
  const onChange = jest.fn()
  const screen = render(<Picker mode='selector' range={['美国', '中国']} defaultValue={1} onChange={onChange}>
    <Text>选择</Text>
  </Picker>)
  const picker = () => screen.UNSAFE_getByType(AntPicker).props
  expect(picker().value).toEqual(['中国'])
  act(() => picker().onChange(['美国']))
  expect(onChange).toHaveBeenCalledWith({ detail: { value: 0 } })
  expect(picker().value).toEqual(['美国'])
})
