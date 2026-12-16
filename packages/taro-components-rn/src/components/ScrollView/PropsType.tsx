import * as React from 'react'
import { GestureResponderEvent, ListRenderItem, StyleProp, ViewStyle } from 'react-native'

export type ScrollMetrics = {
  contentLength: number
  dOffset: number
  dt: number
  offset: number
  offsetX: number
  offsetY: number
  timestamp: number
  velocity: number
  visibleLength: number
}

export type EventOnScrollToUpper = {
  distanceFromTop: number
  detail: { direction: 'top' | 'left' }
}

export type EventOnScrollToLower = {
  distanceFromEnd: number
  detail: { direction: 'bottom' | 'right' }
}

export type EventOnScroll = {
  detail: {
    scrollLeft: number
    scrollTop: number
    scrollHeight: number
    scrollWidth: number
    deltaX: number
    deltaY: number
    isDrag: boolean
  }
}

export type EventOnDrag = {
  detail: { scrollLeft: number, scrollTop: number, velocity: number }
}
type ScrollHandler = (evt: EventOnScroll) => void

export interface ScrollViewState {
  snapScrollTop: number
  snapScrollLeft: number
  sheetScrolled?: boolean
}

export interface ScrollViewProps<ItemT> {
  children?: React.ReactNode
  style?: StyleProp<ViewStyle>
  id?: string
  className?: string
  scrollIntoView?: string
  scrollX?: boolean
  scrollY?: boolean
  type?: 'list' | 'custom' | 'nested'
  minDragDistance?: number
  associativeContainer?: 'draggable-sheet' | 'nested-scroll-view' | 'pop-gesture'
  upperThreshold: number
  lowerThreshold: number
  scrollTop?: number
  scrollLeft?: number
  scrollWithAnimation?: boolean
  enableBackToTop: boolean
  enhanced?: boolean
  showScrollbar?: boolean
  fastDeceleration?: boolean
  pagingEnabled?: boolean
  bounces?: boolean
  onScrollStart?: ScrollHandler
  onScrollEnd?: ScrollHandler
  onScrollStartWorklet?: string | ScrollHandler
  onScrollUpdateWorklet?: string | ScrollHandler
  onScrollEndWorklet?: string | ScrollHandler
  onDragStart?: (evt: EventOnDrag) => void
  onDragging?: (evt: EventOnDrag) => void
  onDragEnd?: (evt: EventOnDrag) => void
  onScrollToUpper?: (evt: EventOnScrollToUpper) => void
  onScrollToLower?: (evt: EventOnScrollToLower) => void
  onScroll?: (evt: EventOnScroll) => void
  // RN 属性
  scrollEnabled?: boolean
  onTouchStart?: (event: GestureResponderEvent) => void
  contentContainerStyle?: StyleProp<ViewStyle>
  scrollEventThrottle?: number
  data?: ReadonlyArray<ItemT> | null
  renderItem?: ListRenderItem<ItemT>
}
