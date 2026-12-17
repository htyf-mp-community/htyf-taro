import { useState } from 'react'
import { PickerView, PickerViewColumn, View } from '@tarojs/components'
import './picker-view.scss'

const firstYear = 1990
const years = Array.from({ length: new Date().getFullYear() - firstYear + 1 }, (_, i) => firstYear + i)
const months = Array.from({ length: 12 }, (_, i) => i + 1)

export function daysInMonth(yearIndex: number, monthIndex: number) {
  return new Date(firstYear + yearIndex, monthIndex + 1, 0).getDate()
}

export default function Picks() {
  const [value, setValue] = useState([0, 0, 0])
  const [year, month, day] = value
  const days = Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1)

  return (
    <View>
      <View className='value'>选中的值: {years[year]}年{months[month]}月{days[day]}日</View>
      <PickerView value={value} onChange={e => {
        const [y, m, d] = e.detail.value
        setValue([y, m, Math.min(d, daysInMonth(y, m) - 1)])
      }}>
        <PickerViewColumn>{years.map(n => <View key={n}>{n}年</View>)}</PickerViewColumn>
        <PickerViewColumn>{months.map(n => <View key={n}>{n}月</View>)}</PickerViewColumn>
        <PickerViewColumn>{days.map(n => <View key={n}>{n}日</View>)}</PickerViewColumn>
      </PickerView>
    </View>
  )
}
