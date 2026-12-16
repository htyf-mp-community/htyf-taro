import * as React from 'react'
import type { View as NativeView } from 'react-native'
import { QueryContext } from '../../query'
import View from '../View'
import type { MotionProps } from './motion'
import { Elements, type Element } from './registry'

export const PanelElements = React.createContext<Elements | null>(null)
type Props = Omit<React.ComponentProps<typeof View>, 'transform'> & MotionProps & {
  mapkey?: string
  transform?: boolean
}

export default function ShareElement (props: Props) {
  const { mapkey, transform, duration, easingFunction, rectTweenType, onFrameWorklet,
    transitionOnGesture, shuttleOnPush, shuttleOnPop, style, ...rest } = props
  const scope = React.useContext(QueryContext)
  const registry = React.useContext(PanelElements) ?? scope?.layers
  const node = React.useRef<NativeView>(null)
  const [hidden, hide] = React.useState(false)
  const latest = React.useRef<MotionProps>({})
  latest.current = { duration, easingFunction, rectTweenType, onFrameWorklet,
    transitionOnGesture, shuttleOnPush, shuttleOnPop }
  const entry = React.useMemo<Element>(() => ({
    node, hide, options: () => latest.current,
    frame (data) {
      const callback = latest.current.onFrameWorklet
      if (!callback) return
      const run = () => typeof callback === 'function' ? callback(data) : scope?.invokePageMethod(callback, data)
      type Client = { miniProgramErrors?: { invoke (fn: Function, receiver: unknown, args: unknown[]): unknown } }
      const errors = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: Client }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__?.miniProgramErrors
      return errors ? errors.invoke(run, undefined, []) : run()
    }
  }), [scope])
  React.useLayoutEffect(() => {
    if (registry && mapkey && transform) return registry.register(String(mapkey), entry)
  }, [entry, registry, mapkey, transform])
  return <View {...rest} ref={node} collapsable={false} style={hidden ? [style, { opacity: 0 }] : style} />
}
