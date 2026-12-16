import * as React from 'react'
import { PanResponder, View as NativeView, type StyleProp, type ViewStyle } from 'react-native'
import View from '../View'
import { ScrollPosition } from '../scrollPosition'
import { createNestedMotion, type NestedMotion, type ScrollPort } from './nestedMotion'

export const NestedBody = React.createContext<NestedMotion | null>(null)
const Container = React.createContext<NestedMotion | null>(null)
type Props = React.ComponentProps<typeof View>

function firstChild (children: React.ReactNode) {
  return React.Children.toArray(children).find(child => typeof child !== 'string' || child.trim())
}

export function NestedScrollHeader ({ children, ...props }: Props) {
  return <View {...props}>{firstChild(children)}</View>
}

export function NestedScrollBody ({ children, style, ...props }: Props) {
  const motion = React.useContext(Container)
  const position = React.useContext(ScrollPosition)
  const viewport = React.useSyncExternalStore(position.subscribe, () => position.read().height)
  return <NestedBody.Provider value={motion}>
    <View {...props} style={[motion && { height: viewport, flexShrink: 0 }, style]}>{firstChild(children)}</View>
  </NestedBody.Provider>
}

export function NestedList ({ port, children }: {
  port: ScrollPort
  children: (motion: NestedMotion | null) => React.ReactNode
}) {
  const motion = React.useContext(NestedBody)
  React.useLayoutEffect(() => {
    port.motion = motion ?? undefined
    return () => { motion?.detach(port); port.motion = undefined }
  }, [motion, port])
  return <NestedBody.Provider value={null}>{children(motion)}</NestedBody.Provider>
}

export function NestedRoot ({ port, style, minDragDistance = 18, content, children }: {
  port: ScrollPort
  style?: StyleProp<ViewStyle>
  minDragDistance?: number
  content: React.ReactNode
  children: (motion: NestedMotion, slots: React.ReactNode) => React.ReactNode
}) {
  const motion = React.useMemo(() => createNestedMotion(port), [port])
  React.useLayoutEffect(() => {
    port.motion = motion
    return () => { motion.cancel(); port.motion = undefined }
  }, [motion, port])
  const pan = React.useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: () => { motion.cancel(); return false },
    onMoveShouldSetPanResponderCapture: (_, { dx, dy, numberActiveTouches }) =>
      numberActiveTouches === 1 && Math.abs(dy) > Math.abs(dx) &&
      Math.abs(dy) >= minDragDistance && motion.canMove(),
    onPanResponderGrant: () => motion.grant(),
    onPanResponderMove: (_, { dy }) => motion.move(dy),
    onPanResponderRelease: (_, { vy }) => motion.release(vy),
    onPanResponderTerminate: motion.cancel,
    onPanResponderReject: motion.cancel
  }), [motion, minDragDistance])
  // Register only direct body slots. Descendant lists opt in explicitly,
  // including those inside a tab or swiper in the body.
  const slots = React.Children.map(content, child => React.isValidElement(child) && child.type === NestedScrollBody
    ? <Container.Provider value={motion}>{child}</Container.Provider> : child)
  return <NativeView {...pan.panHandlers} style={[{ flexGrow: 1, flexShrink: 1, overflow: 'hidden' }, style]}>
    {children(motion, slots)}
  </NativeView>
}
