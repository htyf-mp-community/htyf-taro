import * as React from 'react'
import GridView from '../GridView'
import { childCount, rows, type BuilderProps } from '../builder'

type Props = Omit<React.ComponentProps<typeof GridView>, 'children'> & BuilderProps

export default function GridBuilder ({ list, childCount: total, children, onItemBuild, onItemDispose, ...grid }: Props) {
  return <GridView {...grid}>
    {rows({ list, children, onItemBuild, onItemDispose }, 0, childCount(list, total))}
  </GridView>
}
