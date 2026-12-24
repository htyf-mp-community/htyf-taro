import AntPicker from '@ant-design/react-native/lib/picker'
import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import { Text } from 'react-native'
import Picker from '../components/Picker'

it('keeps the index when selector labels are identical', () => {
  const onChange = jest.fn()
  const range = [{ id: 1, name: '同名' }, { id: 2, name: '同名' }]
  const screen = render(<Picker mode='selector' range={range} rangeKey='name' onChange={onChange}>
    <Text>选择</Text>
  </Picker>)
  const picker = () => screen.UNSAFE_getByType(AntPicker).props
  const second = picker().data[1]
  act(() => picker().onChange([second.value]))
  expect(onChange).toHaveBeenCalledWith({ detail: { value: 1 } })
  expect(picker().value).toEqual([second.value])
})

it('keeps duplicate choices distinct in column changes and confirmed values', () => {
  const onChange = jest.fn(), onColumnChange = jest.fn()
  const screen = render(<Picker mode='multiSelector' range={[['甲', '甲'], ['乙', '乙']]}
    value={[1, 1]} onChange={onChange} onColumnChange={onColumnChange}>
    <Text>选择</Text>
  </Picker>)
  const picker = screen.UNSAFE_getByType(AntPicker).props
  act(() => {
    picker.onPickerChange(picker.value, 1)
    picker.onChange(picker.value)
  })
  expect(onColumnChange).toHaveBeenCalledWith({ detail: { column: 1, value: 1 } })
  expect(onChange).toHaveBeenCalledWith({ detail: { value: [1, 1] } })
})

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
  const labels = () => picker().value.map((v: number, column: number) => picker().data[column][v].label)
  act(() => {
    picker().onPickerChange([1, 1], 0)
    picker().onPickerChange([1, 0], 1)
    picker().onVisibleChange(false)
  })
  expect(onColumnChange).toHaveBeenNthCalledWith(1, { detail: { column: 0, value: 1 } })
  expect(onColumnChange).toHaveBeenNthCalledWith(2, { detail: { column: 1, value: 0 } })
  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(onChange).not.toHaveBeenCalled()
  expect(labels()).toEqual(['饭', '牛肉'])
  act(() => {
    picker().onOk()
    picker().onChange([1, 0])
    picker().onVisibleChange(false)
  })
  expect(onChange).toHaveBeenCalledWith({ detail: { value: [1, 0] } })
  expect(onCancel).toHaveBeenCalledTimes(1)
  screen.rerender(page([1, 0]))
  expect(labels()).toEqual(['粥', '猪肉'])
  screen.rerender(page([1, 0], [['面', '粉'], ['鸡肉', '牛肉']]))
  expect(labels()).toEqual(['粉', '鸡肉'])
})

it('uses the confirmed native value for a single selector, including index zero', () => {
  const onChange = jest.fn()
  const screen = render(<Picker mode='selector' range={['美国', '中国']} defaultValue={1} onChange={onChange}>
    <Text>选择</Text>
  </Picker>)
  const picker = () => screen.UNSAFE_getByType(AntPicker).props
  expect(picker().data[picker().value[0]].label).toBe('中国')
  act(() => picker().onChange([picker().data[0].value]))
  expect(onChange).toHaveBeenCalledWith({ detail: { value: 0 } })
  expect(picker().data[picker().value[0]].label).toBe('美国')
})
