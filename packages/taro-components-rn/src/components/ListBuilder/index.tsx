import * as React from 'react'
import { View } from 'react-native'
import ListView from '../ListView'
import { childCount, rows, type BuilderProps } from '../builder'
import { useScrollPosition } from '../scrollPosition'

interface Props extends BuilderProps {
  type: 'static' | 'dynamic'
  childHeight?: number
}

export default function ListBuilder (props: Props) {
  const { list, childCount: total, type, childHeight, onItemBuild, onItemDispose, onLayout, children, ...view } = props
  const { top, height } = useScrollPosition()
  const [start, setStart] = React.useState(0)
  const count = childCount(list, total)
  const size = type === 'static' && childHeight && childHeight > 0 ? childHeight : undefined
  const relative = top - start - (view.padding?.[0] ?? 0)
  const first = size && height ? Math.max(0, Math.min(count, Math.floor(relative / size) - 1)) : 0
  const end = size && height ? Math.max(first, Math.min(count, Math.ceil((relative + height) / size) + 1)) : count
  return <ListView {...view} onLayout={event => { setStart(event.nativeEvent.layout.y); onLayout?.(event) }}>
    {!!size && first > 0 && <View style={{ height: first * size }} />}
    {rows({ list, children, onItemBuild, onItemDispose }, first, end, size)}
    {!!size && count > end && <View style={{ height: (count - end) * size }} />}
  </ListView>
}
