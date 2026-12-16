import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'
import type { EventOnScroll, ScrollViewProps } from './PropsType'

type Detail = EventOnScroll['detail']
type Worklet = string | ((event: EventOnScroll) => void)

// Both native drags and nested drags use the measured native offsets. A
// programmatic scroll can produce updates without any native momentum event.
export function scrollEvents (props: () => ScrollViewProps<unknown>, invoke: (name: string, event: unknown) => unknown) {
  let last: Detail | undefined
  let dragging = false
  let moved = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function send (type: string, detail: object, callback?: Function, worklet?: Worklet, legacy?: object) {
    if (!callback && !worklet) return
    const event = { ...getWxAppEvent(undefined, props(), type), ...legacy, detail: { ...detail } }
    if (callback) dispatchTouch(callback, event)
    if (worklet) {
      const fn = typeof worklet === 'string' ? (value: unknown) => invoke(worklet, value) : worklet
      dispatchTouch(fn, event)
    }
  }

  function stopTimer () {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }

  function finish () {
    stopTimer()
    if (!last || dragging) return
    const detail = last
    last = undefined
    send('scrollend', { ...detail, isDrag: false }, props().onScrollEnd, props().onScrollEndWorklet)
  }

  function settle () {
    stopTimer()
    if (!last || dragging) return
    const options = props()
    if (options.onScrollStart || options.onScrollEnd || options.onScrollStartWorklet || options.onScrollEndWorklet) {
      timer = setTimeout(finish, Math.max(100, (options.scrollEventThrottle ?? 50) * 2))
    } else last = undefined
  }

  function drag (active: boolean, velocity = 0) {
    if (dragging === active) return
    dragging = active
    if (active) {
      stopTimer()
      return
    }
    if (moved && last && props().enhanced) {
      const { scrollTop, scrollLeft } = last
      send('dragend', { scrollTop, scrollLeft, velocity }, props().onDragEnd)
    }
    moved = false
    settle()
  }

  function update (offsets: Omit<Detail, 'isDrag'>, velocity: number) {
    const options = props()
    const detail = { ...offsets, isDrag: dragging }
    const start = !last
    last = detail
    if (dragging && options.enhanced) {
      const { scrollTop, scrollLeft } = detail
      if (!moved) send('dragstart', { scrollTop, scrollLeft, velocity }, options.onDragStart)
      moved = true
      send('dragging', { scrollTop, scrollLeft, velocity }, options.onDragging)
    }
    if (start) send('scrollstart', detail, options.onScrollStart, options.onScrollStartWorklet)
    send('scroll', detail, options.onScroll, options.onScrollUpdateWorklet)
    settle()
  }

  function edge (upper: boolean, distance: number) {
    const options = props()
    if (upper) {
      send('scrolltoupper', { direction: options.scrollX ? 'left' : 'top' },
        options.onScrollToUpper, undefined, { distanceFromTop: distance })
    } else {
      send('scrolltolower', { direction: options.scrollX ? 'right' : 'bottom' },
        options.onScrollToLower, undefined, { distanceFromEnd: distance })
    }
  }
  return {
    drag, update, finish, edge,
    clear () { stopTimer(); last = undefined; dragging = moved = false }
  }
}
