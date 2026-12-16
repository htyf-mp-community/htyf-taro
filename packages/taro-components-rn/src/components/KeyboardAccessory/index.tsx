import * as React from 'react'
import { InputAccessoryView, Keyboard, Platform, View, type ViewProps } from 'react-native'
import RootPortal from '../RootPortal'

type Props = ViewProps & { focused?: boolean }

export default function KeyboardAccessory ({ focused, ...props }: Props) {
  const [bottom, setBottom] = React.useState<number>()
  React.useEffect(() => {
    if (Platform.OS === 'ios' || !focused) return
    const show = Keyboard.addListener('keyboardDidShow', e => setBottom(e.endCoordinates.screenY))
    const hide = Keyboard.addListener('keyboardDidHide', () => setBottom(undefined))
    setBottom(Keyboard.metrics?.()?.screenY)
    return () => { show.remove(); hide.remove() }
  }, [focused])
  const [height, setHeight] = React.useState(0)
  if (Platform.OS === 'ios') return <InputAccessoryView {...props} />
  if (!focused || bottom === undefined) return null
  return <RootPortal>
    <View {...props} onLayout={event => {
      setHeight(event.nativeEvent.layout.height)
      props.onLayout?.(event)
    }} style={[props.style, { position: 'absolute', left: 0, right: 0, top: Math.max(0, bottom - height) }]} />
  </RootPortal>
}
