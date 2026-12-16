import * as React from 'react'
import { View as Cell } from 'react-native'
import View from '../View'
import { contentInsets, type ListProps } from '../ListView'

interface Props extends ListProps {
  type?: 'aligned' | 'masonry'
  crossAxisCount?: number
  mainAxisGap?: number
  crossAxisGap?: number
  maxCrossAxisExtent?: number
}

export function gridPositions (heights: number[], count: number, gap: number) {
  const ends = Array<number>(count).fill(0)
  const cells = heights.map(height => {
    const column = ends.indexOf(Math.min(...ends))
    const top = ends[column]
    ends[column] += height + gap
    return { column, top }
  })
  return { cells, height: Math.max(0, Math.max(...ends) - gap) }
}

export default function GridView ({
  type = 'aligned', crossAxisCount = 2, mainAxisGap = 0, crossAxisGap = 0, maxCrossAxisExtent,
  children, padding, style, onLayout, ...props
}: Props) {
  const [width, setWidth] = React.useState(0)
  const [heights, setHeights] = React.useState<number[]>([])
  const insets = contentInsets(padding)
  const inner = Math.max(0, width - insets.paddingLeft - insets.paddingRight)
  const count = maxCrossAxisExtent && maxCrossAxisExtent > 0
    ? Math.max(1, Math.ceil((inner + crossAxisGap) / (maxCrossAxisExtent + crossAxisGap)))
    : Math.max(1, Math.floor(crossAxisCount) || 1)
  const columns = Math.min(count, Math.max(1, React.Children.count(children)))
  const cellWidth = Math.max(0, (inner - (count - 1) * crossAxisGap) / count)
  const items = React.Children.toArray(children)
  const masonry = type === 'masonry'
  const positions = gridPositions(items.map((_, i) => heights[i] ?? 1), columns, mainAxisGap)
  return <View {...props} onLayout={event => {
    setWidth(event.nativeEvent.layout.width)
    onLayout?.(event)
  }} style={[insets, style]}>
    <Cell style={masonry ? { height: positions.height } : {
      flexDirection: 'row', flexWrap: 'wrap', rowGap: mainAxisGap, columnGap: crossAxisGap
    }}>
      {items.map((item, index) => {
        const { top, column } = positions.cells[index]
        return <Cell key={React.isValidElement(item) ? item.key ?? index : index}
          style={[{ width: cellWidth }, masonry && { position: 'absolute', top, left: column * (cellWidth + crossAxisGap) }]}
          onLayout={masonry ? event => {
            const height = event.nativeEvent.layout.height
            setHeights(previous => {
              if (previous[index] === height) return previous
              const next = previous.slice()
              next[index] = height
              return next
            })
          } : undefined}
        >{item}</Cell>
      })}
    </Cell>
  </View>
}
