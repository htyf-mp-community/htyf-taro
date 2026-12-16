import * as React from 'react'
import { View, type GestureResponderEvent, type ViewProps } from 'react-native'
import { QueryContext, useQueryNode } from '../../query'
import { GestureGroup, type Handler, type Kind, type Detail, type Pointer } from './recognizer'

type Props = ViewProps & {
  id?: string, className?: string, tag?: string, simultaneousHandlers?: string[], nativeView?: string
  onGestureWorklet?: string | ((event: Detail) => void)
  shouldAcceptGestureWorklet?: string | (() => boolean)
  shouldResponseOnMoveWorklet?: string | ((event: Pointer) => boolean)
}

type Chain = { group: GestureGroup, handlers: Handler[] }
const Parent = React.createContext<Chain | null>(null)
// Native touch events bubble through the nested views. The innermost view submits
// its entire chain once, so a double tap can take precedence over a single tap.
const seen = new WeakSet<object>()

function gesture (kind: Kind) {
  function GestureHandler (props: Props) {
    const {
      onGestureWorklet, shouldAcceptGestureWorklet, shouldResponseOnMoveWorklet,
      tag, simultaneousHandlers, nativeView, className, children, ...view
    } = props
    const scope = React.useContext(QueryContext)
    const parent = React.useContext(Parent)
    const group = React.useMemo(() => parent?.group ?? new GestureGroup(), [parent?.group])
    const ref = useQueryNode<View>(props)
    const latest = React.useRef(props)
    React.useLayoutEffect(() => { latest.current = props })
    const handler = React.useMemo<Handler>(() => ({
      kind,
      get tag () { return latest.current.tag },
      get simultaneousHandlers () { return latest.current.simultaneousHandlers },
      get nativeView () { return latest.current.nativeView },
      notify (event) {
        const fn = latest.current.onGestureWorklet
        if (typeof fn === 'function') fn(event)
        else if (fn) scope?.invokePageMethod(fn, event)
      },
      accept () {
        const fn = latest.current.shouldAcceptGestureWorklet
        return (typeof fn === 'function' ? fn() : fn ? scope?.invokePageMethod(fn) : true) !== false
      },
      move (event) {
        const fn = latest.current.shouldResponseOnMoveWorklet
        return (typeof fn === 'function' ? fn(event) : fn ? scope?.invokePageMethod(fn, event) : true) !== false
      }
    }), [scope])
    const chain = React.useMemo(() => ({ group, handlers: [handler, ...(parent?.handlers ?? [])] }), [group, handler, parent])
    React.useLayoutEffect(() => () => group.detach(handler), [group, handler])
    function handle (type: 'start' | 'move' | 'end' | 'cancel', { nativeEvent }: GestureResponderEvent) {
      if (seen.has(nativeEvent)) return
      seen.add(nativeEvent)
      const touches = nativeEvent.changedTouches?.length ? nativeEvent.changedTouches : [nativeEvent]
      const points = touches.map(({ identifier, pageX, pageY, timestamp, force }) => ({
        identifier: Number(identifier), pageX, pageY, timestamp: Number(timestamp ?? nativeEvent.timestamp), force
      }))
      if (type === 'start') group.start(chain.handlers, points)
      if (type === 'move') group.move(points)
      if (type === 'end') group.end(points)
      if (type === 'cancel') group.reset(true)
    }
    return <Parent.Provider value={chain}>
      <View {...view} ref={ref} collapsable={false} nativeID={view.nativeID ?? props.id}
        onTouchStart={e => { handle('start', e); view.onTouchStart?.(e) }}
        onTouchMove={e => { handle('move', e); view.onTouchMove?.(e) }}
        onTouchEnd={e => { handle('end', e); view.onTouchEnd?.(e) }}
        onTouchCancel={e => { handle('cancel', e); view.onTouchCancel?.(e) }}
        onMoveShouldSetResponder={e => view.onMoveShouldSetResponder?.(e) ?? group.claimsResponder(handler)}
        onResponderTerminate={e => { group.reset(true); view.onResponderTerminate?.(e) }}>
        {children}
      </View>
    </Parent.Provider>
  }
  GestureHandler.displayName = kind + '-gesture-handler'
  return GestureHandler
}
export const TapGestureHandler = gesture('tap')
export const DoubleTapGestureHandler = gesture('double-tap')
export const LongPressGestureHandler = gesture('long-press')
export const ForcePressGestureHandler = gesture('force-press')
export const HorizontalDragGestureHandler = gesture('horizontal-drag')
export const VerticalDragGestureHandler = gesture('vertical-drag')
export const PanGestureHandler = gesture('pan')
export const ScaleGestureHandler = gesture('scale')
