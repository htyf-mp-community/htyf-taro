import * as React from 'react'
import View from '../View'
import { contentInsets, type ListProps } from '../ListView'

export const Section = React.createContext({ start: 0, end: Infinity })

export default function StickySection ({ pushPinnedHeader = true, padding, children, onLayout, style, ...props }:
ListProps & { pushPinnedHeader?: boolean }) {
  const [bounds, setBounds] = React.useState({ y: 0, height: 0 })
  const section = { start: bounds.y, end: pushPinnedHeader ? bounds.y + bounds.height : Infinity }
  return <View {...props} style={[contentInsets(padding), style]} onLayout={event => {
    setBounds(event.nativeEvent.layout)
    onLayout?.(event)
  }}>
    <Section.Provider value={section}>{children}</Section.Provider>
  </View>
}
