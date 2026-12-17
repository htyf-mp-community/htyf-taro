import AntPickerView from '@ant-design/react-native/lib/picker-view'
import type { PickerColumn, PickerValue } from '@ant-design/react-native/lib/picker-view/PropsType'
import * as React from 'react'

import { useWindowDimensions } from 'react-native'
import { viewStyle } from '../../utils'
import type { PickerViewProps } from './PropsType'

function labelOf (node: React.ReactNode): string {
  return React.Children.toArray(node).map(child =>
    React.isValidElement<React.PropsWithChildren>(child) ? labelOf(child.props.children) : String(child)
  ).join('')
}

function columnsOf (children: React.ReactNode): PickerColumn[] {
  return React.Children.toArray(children).map(child => {
    const items = React.isValidElement<React.PropsWithChildren>(child) ? child.props.children : child
    return React.Children.toArray(items).map((item, value) => ({ label: labelOf(item), value }))
  })
}

export default function PickerView ({ data, children, value, defaultValue, onChange, style, indicatorStyle, ...props }: PickerViewProps) {
  const { width } = useWindowDimensions()
  const columns = data?.length ? (Array.isArray(data[0]) ? data as PickerColumn[] : [data as PickerColumn]) : columnsOf(children)
  if (!columns.length || columns.some(column => !column.length)) return null
  const normalize = (indexes?: number[]) => indexes && columns.map((column, i) =>
    Math.max(0, Math.min(column.length - 1, indexes[i] ?? 0))
  )
  return (
    <AntPickerView
      {...props}
      style={viewStyle(style, width)}
      indicatorStyle={viewStyle(indicatorStyle, width)}
      cols={columns.length}
      cascade={false}
      data={columns}
      value={data?.length ? value : normalize(value)}
      defaultValue={data?.length ? defaultValue : normalize(defaultValue)}
      onChange={(values: PickerValue[]) => onChange?.({ detail: { value: values } })}
    />
  )
}
