import { render } from '@testing-library/react-native'
import AntPickerView from '@ant-design/react-native/lib/picker-view'
import * as React from 'react'
import { View } from 'react-native'

import PickerView from '../components/PickerView'
import PickerViewColumn from '../components/PickerViewColumn'

describe('PickerView', () => {
  it('PickerView render', () => {
    const years: number[] = []
    const months: number[] = []
    const days: number[] = []
    for (let i = 2010; i <= 2020; i++) {
      years.push(i)
    }
    for (let i = 1; i <= 12; i++) {
      months.push(i)
    }
    for (let i = 1; i <= 30; i++) {
      days.push(i)
    }
    const onChange = jest.fn()
    const component = render(
      <PickerView onChange={onChange} value={[2, -1, 35]} indicatorStyle='height: 50px;' style='width: 100%; height: 300px;'>
        <PickerViewColumn>
          {years.map(item => {
            return (
              <View key={item}>{item}年</View>
            )
          })}
        </PickerViewColumn>
        <PickerViewColumn>
          {months.map(item => {
            return (
              <View key={item}>{item}月</View>
            )
          })}
        </PickerViewColumn>
        <PickerViewColumn>
          {days.map(item => {
            return (
              <View key={item}>{item}日</View>
            )
          })}
        </PickerViewColumn>
      </PickerView>
    )
    const picker = component.UNSAFE_getByType(AntPickerView)
    const { data } = picker.props
    expect(picker.props.cols).toBe(3)
    expect(picker.props.cascade).toBe(false)
    expect(picker.props.style).toEqual({ width: '100%', height: 300 })
    expect(picker.props.indicatorStyle).toEqual({ height: 50 })
    expect(picker.props.value).toEqual([2, 0, 29])
    picker.props.onChange([1, 2, 0])
    expect(onChange).toHaveBeenCalledWith({ detail: { value: [1, 2, 0] } })
    expect(data).toHaveLength(3)
    expect(data[0][0]).toEqual({ label: '2010年', value: 0 })
    expect(data[1][0]).toEqual({ label: '1月', value: 0 })
    expect(data[2][0]).toEqual({ label: '1日', value: 0 })
  })

  it('keeps zero and nested labels in single-item columns and handles empty data', () => {
    const screen = render(<PickerView defaultValue={[3]}>
      <PickerViewColumn><View>{0}</View></PickerViewColumn>
      <PickerViewColumn><View><View>一</View>月</View></PickerViewColumn>
    </PickerView>)
    const { data, defaultValue } = screen.UNSAFE_getByType(AntPickerView).props
    expect(data).toEqual([[{ value: 0, label: '0' }], [{ value: 0, label: '一月' }]])
    expect(defaultValue).toEqual([0, 0])
    screen.rerender(<PickerView><PickerViewColumn /></PickerView>)
    expect(screen.toJSON()).toBeNull()
  })

  it('keeps explicit data values independent of their array indexes', () => {
    const data = [{ value: 42, label: 'answer' }]
    const screen = render(<PickerView data={data} value={[42]} />)
    const props = screen.UNSAFE_getByType(AntPickerView).props
    expect(props.cols).toBe(1)
    expect(props.data).toEqual([data])
    expect(props.value).toEqual([42])
  })
})
