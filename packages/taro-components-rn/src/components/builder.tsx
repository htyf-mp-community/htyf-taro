import * as React from 'react'
import { View } from 'react-native'
import type { ListProps } from './ListView'

type Notify = (event: { detail: { index: number } }) => void
export interface BuilderProps extends Omit<ListProps, 'children'> {
  list: unknown[]
  childCount?: number
  children?: React.ReactNode | ((item: unknown, index: number) => React.ReactNode)
  onItemBuild?: Notify
  onItemDispose?: Notify
}

export function childCount (list: unknown[], count = list.length) {
  return Number.isSafeInteger(count) && count >= 0 ? count : list.length
}

function Item ({ index, onItemBuild, onItemDispose, height, children }:
Pick<BuilderProps, 'onItemBuild' | 'onItemDispose'> & { index: number, height?: number, children: React.ReactNode }) {
  const latest = React.useRef(onItemDispose)
  latest.current = onItemDispose
  React.useEffect(() => {
    const event = { detail: { index } }
    onItemBuild?.(event)
    return () => latest.current?.(event)
  }, [index])
  return height ? <View style={{ height }}>{children}</View> : <>{children}</>
}

export function rows ({ list, children, onItemBuild, onItemDispose }: BuilderProps,
  first: number, end: number, height?: number) {
  const rendered = typeof children === 'function' ? null : React.Children.toArray(children)
  const cells: React.ReactNode[] = []
  for (let index = first; index < end; index++) {
    const child = typeof children === 'function' ? children(list[index], index) : rendered?.[index]
    cells.push(<Item key={index} index={index} height={height} onItemBuild={onItemBuild} onItemDispose={onItemDispose}>
      {child}
    </Item>)
  }
  return cells
}
