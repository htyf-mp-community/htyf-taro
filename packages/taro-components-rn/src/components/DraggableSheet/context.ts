import { createContext } from 'react'

export type SheetList = {
  top: () => number
  dragFromTop?: (distance: number) => void
  endDrag?: () => void
}

export const SheetScroll = createContext<{
  expanded: boolean
  begin: (list: SheetList) => void
} | null>(null)
