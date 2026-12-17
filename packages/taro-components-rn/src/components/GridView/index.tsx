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
  const container = {
    ...props,
    onLayout: (event: Parameters<NonNullable<Props['onLayout']>>[0]) => {
      setWidth(event.nativeEvent.layout.width)
      onLayout?.(event)
    },
    style: [insets, style]
  }

  // onLayout reports pixel-rounded widths. Using them as the flex-wrap boundary
  // can move the last cell onto the next line on fractional-width screens.
  if (type === 'aligned') {
    const lines: React.ReactNode[] = []
    for (let start = 0; start < items.length; start += count) {
      const line = items.slice(start, start + count)
      lines.push(<Cell key={start} style={{ flexDirection: 'row', columnGap: crossAxisGap }}>
        {line.map((item, i) => <Cell key={React.isValidElement(item) ? item.key ?? i : i}
          style={line.length === count ? { flex: 1 } : { width: cellWidth }}>
          {item}
        </Cell>)}
      </Cell>)
    }
    return <View {...container}><Cell style={{ rowGap: mainAxisGap }}>{lines}</Cell></View>
  }

  const positions = gridPositions(items.map((_, i) => heights[i] ?? 1), columns, mainAxisGap)
  return <View {...container}>
    <Cell style={{ height: positions.height }}>
      {items.map((item, index) => {
        const { top, column } = positions.cells[index]
        return <Cell key={React.isValidElement(item) ? item.key ?? index : index}
          style={{ width: cellWidth, position: 'absolute', top, left: column * (cellWidth + crossAxisGap) }}
          onLayout={event => {
            const height = event.nativeEvent.layout.height
            setHeights(previous => {
              if (previous[index] === height) return previous
              const next = previous.slice()
              next[index] = height
              return next
            })
          }}
        >{item}</Cell>
      })}
    </Cell>
  </View>
}
