/**
 * @see https://facebook.github.io/react-native/docs/scrollview.html
 *
 * 注意事项：
 *   一般地，ScrollView 外面要套一个 View 并在这个 View 上设置高度，否则会出现 ScrollView 撑满外层出现不能滚动的假象
 *   hack: scrollTop 在设置过一次后经过滚动再次设置时失效，因为 state 没变，所以这时可以通过设置一个比 0 小的值
 *
 * ✔ scrollX(scroll-x): Either-or
 * ✘ scrollY(scroll-y): Either-or
 * ✔ upperThreshold(upper-threshold)
 * ✔ lowerThreshold(lower-threshold)
 * ✔ scrollTop(scroll-top)
 * ✔ scrollLeft(scroll-left)
 * ✔ scrollIntoView (scroll-into-view)
 * ✔ scrollWithAnimation(scroll-with-animation)
 * ✔ enableBackToTop(enable-back-to-top)
 * ✔ onScrollToUpper(bindscrolltoupper)
 * ✔ onScrollToLower(bindscrolltolower)
 * ✔ onScroll(bindscroll)
 */

import * as React from 'react'
import {
  FlatList,
  GestureResponderEvent,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  ViewStyle
} from 'react-native'

import { createScrollPosition, ScrollPosition } from '../scrollPosition'
import { SheetScroll } from '../DraggableSheet/context'
import { NestedBody, NestedList, NestedRoot } from './NestedScroll'
import type { NestedMotion, ScrollPort } from './nestedMotion'
import { QueryContext, measure } from '../../query'
import { omit } from '../../utils'
import { scrollEvents } from './scrollEvents'
import { ScrollMetrics, ScrollViewProps, ScrollViewState } from './PropsType'

// const SCROLLVIEW_CONT_STYLE = [
//   // Source code of ScrollView, ['alignItems','justifyContent']
//   'alignItems',
//   'justifyContent',
//   // Other
// ]

class _ScrollView extends React.Component<ScrollViewProps<any>, ScrollViewState> {
  static defaultProps = {
    upperThreshold: 50,
    lowerThreshold: 50,
    enableBackToTop: false
  }

  static getDerivedStateFromProps(props: ScrollViewProps<any>, state: ScrollViewState): ScrollViewState | null {
    return state.snapScrollTop !== props.scrollTop || state.snapScrollLeft !== props.scrollLeft
      ? {
        snapScrollTop: props.scrollTop || 0,
        snapScrollLeft: props.scrollLeft || 0
      }
      : null
  }

  state: ScrollViewState = {
    snapScrollTop: 0,
    snapScrollLeft: 0
  }

  _scrollMetrics: ScrollMetrics = {
    contentLength: 0,
    dOffset: 0,
    dt: 10,
    offset: 0,
    offsetX: 0,
    offsetY: 0,
    timestamp: 0,
    velocity: 0,
    visibleLength: 0
  }

  private position = createScrollPosition()
  private events = scrollEvents(() => this.props, (name, event) => this.queryScope?.invokePageMethod(name, event))
  private nestedPort: ScrollPort = {
    drag: this.events.drag,
    top: () => this._scrollMetrics.offsetY,
    limit: () => {
      const { visibleLength, contentLength } = this._scrollMetrics
      return this.props.scrollY === false || this.props.scrollEnabled === false || !visibleLength
        ? 0 : Math.max(0, contentLength - visibleLength)
    },
    move: top => this.scrollNative(0, top, false)
  }
  private draggingFromTop = false
  private syncSheetScroll () {
    if (Platform.OS !== 'android' || this.props.associativeContainer !== 'draggable-sheet' || this.draggingFromTop) return
    const sheetScrolled = this._scrollMetrics.offsetY > 0
    if (sheetScrolled !== !!this.state.sheetScrolled) this.setState({ sheetScrolled })
  }
  $scrollView = React.createRef<any>()
  _scrollEventThrottle = 50
  _hasCallScrollToUpperInRange = true
  _hasCallScrollToLowerInRange = false
  _initialScrollIndexTimeout: ReturnType<typeof setTimeout>

  _selectLength = (metrics: { height: number, width: number }): number => {
    return !this.props.scrollX ? metrics.height : metrics.width
  }

  _selectOffset = (metrics: { x: number, y: number }): number => {
    return !this.props.scrollX ? metrics.y : metrics.x
  }

  _maybeCallOnStartReached = (): void => {
    const { onScrollToUpper, upperThreshold } = this.props
    const { offset } = this._scrollMetrics
    if (onScrollToUpper && offset <= upperThreshold) {
      if (!this._hasCallScrollToUpperInRange) {
        this._hasCallScrollToUpperInRange = true
        this.events.edge(true, offset)
      }
    } else {
      this._hasCallScrollToUpperInRange = false
    }
  }

  _maybeCallOnEndReached = (): void => {
    const { onScrollToLower, lowerThreshold } = this.props
    const { contentLength, visibleLength, offset } = this._scrollMetrics
    const distanceFromEnd = contentLength - visibleLength - offset
    if (onScrollToLower && distanceFromEnd <= lowerThreshold) {
      if (!this._hasCallScrollToLowerInRange) {
        this._hasCallScrollToLowerInRange = true
        this.events.edge(false, distanceFromEnd)
      }
    } else {
      this._hasCallScrollToLowerInRange = false
    }
  }

  _onContentSizeChange = (width: number, height: number): void => {
    this._scrollMetrics.contentLength = this._selectLength({ height, width })
    // this._maybeCallOnStartReached()
    // this._maybeCallOnEndReached()
  }

  _onScrollEndDrag = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const { velocity } = e.nativeEvent
    if (velocity) {
      this._scrollMetrics.velocity = this._selectOffset(velocity)
    }
    this.events.drag(false, this._scrollMetrics.velocity)
  }

  _onMomentumScrollEnd = (): void => {
    this._scrollMetrics.velocity = 0
    // On iOS every non-animated scrollTo can issue a native momentum end.
    // Nested drags drive scrollTo each frame, so settle after the last update.
    if (!this.nestedPort.motion) this.events.finish()
  }

  _onLayout = (e: LayoutChangeEvent): void => {
    this._scrollMetrics.visibleLength = this._selectLength(e.nativeEvent.layout)
    this.position.update(this._scrollMetrics.offsetY, e.nativeEvent.layout.height)
    // this._maybeCallOnStartReached()
    // this._maybeCallOnEndReached()
  }

  _onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const scrollLeft: number = e.nativeEvent.contentOffset.x
    const scrollTop: number = e.nativeEvent.contentOffset.y
    this.position.update(scrollTop, e.nativeEvent.layoutMeasurement.height)
    const scrollHeight: number = e.nativeEvent.contentSize.height
    const scrollWidth: number = e.nativeEvent.contentSize.width
    const deltaX = scrollLeft - this._scrollMetrics.offsetX
    const deltaY = scrollTop - this._scrollMetrics.offsetY

    const timestamp = e.timeStamp ?? Date.now()
    const visibleLength: number = this._selectLength(e.nativeEvent.layoutMeasurement)
    const contentLength: number = this._selectLength(e.nativeEvent.contentSize)
    const offset: number = this._selectOffset(e.nativeEvent.contentOffset)
    const dt: number = Math.max(1, timestamp - this._scrollMetrics.timestamp)
    const dOffset: number = offset - this._scrollMetrics.offset
    const velocity = e.nativeEvent.velocity ? this._selectOffset(e.nativeEvent.velocity) : dOffset / dt
    this._scrollMetrics = {
      contentLength,
      dt,
      dOffset,
      offset,
      offsetX: scrollLeft,
      offsetY: scrollTop,
      timestamp,
      velocity,
      visibleLength
    }
    this.queryScope?.changed()
    this.syncSheetScroll()
    if (this.nestedPort.motion && !deltaX && !deltaY) return
    this.events.update({ scrollLeft, scrollTop, scrollHeight, scrollWidth, deltaX, deltaY }, velocity)
    this._maybeCallOnStartReached()
    this._maybeCallOnEndReached()
  }

  scrollToOffset = (x = 0, y = 0, animated = !!this.props.scrollWithAnimation): void => {
    this.nestedPort.motion?.detach(this.nestedPort)
    this.scrollNative(x, y, animated)
  }

  private scrollNative (x: number, y: number, animated: boolean) {
    const { scrollX, data, renderItem } = this.props
    const node = this.$scrollView.current
    if (node) {
      if (data && renderItem) {
        (node as FlatList<any>).scrollToOffset({ offset: scrollX ? x : y, animated })
      } else {
        (node as ScrollView).scrollTo({ x, y, animated })
      }
    }
  }

  static contextType = QueryContext
  private get queryScope () { return this.context as React.ContextType<typeof QueryContext> }
  private unregister?: () => void
  private scrollVersion = 0
  private async reveal (id: string) {
    const version = ++this.scrollVersion
    const node = this.$scrollView.current
    const view = node?.getNativeScrollRef?.() ?? node
    const target = this.queryScope?.find('#' + id, view)[0]
    if (!target || !view) return
    const [child, parent] = await Promise.all([measure(target.node), measure(view)])
    if (!child || !parent || version !== this.scrollVersion || this.props.scrollIntoView !== id) return
    const { offsetX, offsetY } = this._scrollMetrics
    this.scrollToOffset(this.props.scrollX ? offsetX + child.left - parent.left : 0,
      this.props.scrollX ? 0 : offsetY + child.top - parent.top)
  }

  componentDidMount(): void {
    const node = this.$scrollView.current
    const current = this
    if (node) this.unregister = this.queryScope?.register({
      node: node.getNativeScrollRef?.() ?? node,
      get props () { return current.props },
      scroll: () => ({ scrollTop: this._scrollMetrics.offsetY, scrollLeft: this._scrollMetrics.offsetX })
    })
    if (this.props.scrollIntoView) {
      this._initialScrollIndexTimeout = setTimeout(() => { void this.reveal(this.props.scrollIntoView ?? '') }, 0)
      return
    }
    if (this.state.snapScrollTop || this.state.snapScrollLeft) {
      this._initialScrollIndexTimeout = setTimeout(() => {
        this.scrollToOffset(this.state.snapScrollLeft, this.state.snapScrollTop)
      }, 0)
    }
  }

  getSnapshotBeforeUpdate(prevProps: ScrollViewProps<any>, prevState: ScrollViewState): boolean {
    // A parent may re-render in onScroll. Reapplying a constant scrollTop here
    // would reset the current drag and cancel momentum on every native event.
    if (this.nestedPort.motion) return prevProps.scrollTop !== this.props.scrollTop
    if (prevProps.scrollTop !== undefined) {
      return (
        this._scrollMetrics.offsetY !== this.state.snapScrollTop ||
        this._scrollMetrics.offsetX !== this.state.snapScrollLeft
      )
    }
    return (
      prevState.snapScrollTop !== this.state.snapScrollTop || prevState.snapScrollLeft !== this.state.snapScrollLeft
    )
  }

  componentDidUpdate(_prevProps: ScrollViewProps<any>, _prevState: ScrollViewState, snapshot: boolean): void {
    if (this.props.scrollIntoView && this.props.scrollIntoView !== _prevProps.scrollIntoView) {
      void this.reveal(this.props.scrollIntoView)
    } else if (snapshot) {
      this.scrollToOffset(this.state.snapScrollLeft, this.state.snapScrollTop)
    }
  }

  componentWillUnmount(): void {
    this.events.clear()
    this.unregister?.()
    this.scrollVersion++
    this._initialScrollIndexTimeout && clearTimeout(this._initialScrollIndexTimeout)
  }

  render(): React.ReactNode {
    const { children, style, scrollX, enableBackToTop, contentContainerStyle, data, renderItem } = this.props

    const flattenStyle: ViewStyle & { [key: string]: any } = StyleSheet.flatten(style)
    const wrapperStyle: ViewStyle = omit(flattenStyle, ['alignItems', 'justifyContent'])
    const _contentContainerStyle: ViewStyle & { [key: string]: any } = {}
    if (flattenStyle) {
      flattenStyle.alignItems && (_contentContainerStyle.alignItems = flattenStyle.alignItems)
      flattenStyle.justifyContent && (_contentContainerStyle.justifyContent = flattenStyle.justifyContent)
    }

    const { enhanced, showScrollbar, fastDeceleration, onScroll, onScrollStart, onScrollEnd,
      onScrollStartWorklet, onScrollUpdateWorklet, onScrollEndWorklet } = this.props
    const listen = enhanced || onScroll || onScrollStart || onScrollEnd ||
      onScrollStartWorklet || onScrollUpdateWorklet || onScrollEndWorklet
    const scrollElementProps = {
      ...(listen && { onScrollBeginDrag: () => this.events.drag(true) }),
      ...(enhanced && fastDeceleration && { decelerationRate: 'fast' as const }),
      ...(enhanced && showScrollbar !== undefined && {
        showsHorizontalScrollIndicator: showScrollbar, showsVerticalScrollIndicator: showScrollbar
      }),
      horizontal: scrollX,
      onContentSizeChange: this._onContentSizeChange,
      onLayout: this._onLayout,
      onScroll: this._onScroll,
      onScrollEndDrag: this._onScrollEndDrag,
      onMomentumScrollEnd: this._onMomentumScrollEnd,
      scrollEventThrottle: this._scrollEventThrottle,
      scrollsToTop: !!enableBackToTop,
      style: wrapperStyle,
      contentContainerStyle: [_contentContainerStyle, contentContainerStyle],
      ...omit(this.props, [
        // props
        'style',
        'scrollX',
        'scrollY',
        'type',
        'minDragDistance',
        'enhanced',
        'fastDeceleration',
        'showScrollbar',
        'onScrollStart',
        'onScrollEnd',
        'onScrollStartWorklet',
        'onScrollUpdateWorklet',
        'onScrollEndWorklet',
        'onDragStart',
        'onDragging',
        'onDragEnd',
        'associativeContainer',
        'upperThreshold',
        'lowerThreshold',
        'scrollIntoView',
        'scrollTop',
        'scrollLeft',
        'scrollWithAnimation',
        'enableBackToTop',
        'onScrollToUpper',
        'onScrollToLower',
        'onScroll',
        'contentContainerStyle',
        // SProps
        'horizontal',
        'onContentSizeChange',
        'onLayout',
        'onScroll',
        'onScrollEndDrag',
        'onMomentumScrollEnd',
        'scrollsToTop',
        'style',
        'contentContainerStyle',
        'data',
        'renderItem',
        'keyExtractor'
      ]),
      ref: this.$scrollView
    }

    const renderScroll = (sheet: React.ContextType<typeof SheetScroll>, motion?: NestedMotion | null, content = children,
      independent?: NestedMotion) => {
      const enabled = this.props.scrollY !== false && this.props.scrollEnabled !== false
      // Android intercepts a downward drag even when the list has nowhere to go.
      // Let the panel route the first drag at zero, then restore native scrolling.
      const atTop = Platform.OS === 'android' && !this.state.sheetScrolled
      const shared = motion ? {
        ...scrollElementProps,
        style: this.props.type === 'nested' ? { flex: 1 } : wrapperStyle,
        scrollEnabled: false,
        bounces: false,
        scrollEventThrottle: 16,
        onTouchStart: (event: GestureResponderEvent) => {
          if (this.props.type !== 'nested') motion.touch(this.nestedPort)
          this.props.onTouchStart?.(event)
        }
      } : sheet ? {
        ...scrollElementProps,
        bounces: false,
        scrollEventThrottle: 16,
        scrollEnabled: sheet.expanded && enabled && !atTop,
        onTouchStart: (event: GestureResponderEvent) => {
          sheet.begin({
            top: () => this._scrollMetrics.offsetY,
            dragFromTop: atTop && enabled ? distance => {
              this.draggingFromTop = true
              this.events.drag(true)
              this.scrollToOffset(0, distance, false)
            } : undefined,
            endDrag: () => {
              this.draggingFromTop = false
              this.events.drag(false, this._scrollMetrics.velocity)
              this.syncSheetScroll()
            }
          })
          this.props.onTouchStart?.(event)
        }
      } : independent ? {
        ...scrollElementProps,
        onTouchStart: (event: GestureResponderEvent) => {
          independent.touch(this.nestedPort, false)
          this.props.onTouchStart?.(event)
        }
      } : scrollElementProps
      return data && renderItem ? (
        <FlatList {...shared} data={data} renderItem={renderItem} keyExtractor={(_item, index) => index + ''} />
      ) : (
        <ScrollPosition.Provider value={this.position}>
          <ScrollView {...shared}>{content}</ScrollView>
        </ScrollPosition.Provider>
      )
    }
    if (this.props.type === 'nested' && !scrollX && !(data && renderItem)) {
      return <NestedRoot port={this.nestedPort} style={wrapperStyle} minDragDistance={this.props.minDragDistance} content={children}>
        {(motion, slots) => renderScroll(null, motion, slots)}
      </NestedRoot>
    }
    if (this.props.associativeContainer === 'nested-scroll-view' && !scrollX) {
      return <NestedList port={this.nestedPort}>{motion => renderScroll(null, motion)}</NestedList>
    }
    if (this.props.associativeContainer === 'draggable-sheet' && !scrollX) {
      return <SheetScroll.Consumer>{renderScroll}</SheetScroll.Consumer>
    }
    if (scrollX) return renderScroll(null)
    return <NestedBody.Consumer>{parent => parent
      ? <NestedBody.Provider value={null}>{renderScroll(null, null, children, parent)}</NestedBody.Provider>
      : renderScroll(null)}</NestedBody.Consumer>
  }
}

export default _ScrollView
