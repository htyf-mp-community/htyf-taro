import * as React from 'react'
import View from '../View'
import { contentInsets, type ListProps } from '../ListView'
import { Section } from '../StickySection'
import { useScrollPosition } from '../scrollPosition'

interface Props extends ListProps {
  offsetTop?: number
  onStickOnTopChange?: (event: { detail: { isStickOnTop: boolean } }) => void
}

export default function StickyHeader ({ padding, offsetTop = 0, onStickOnTopChange, style, onLayout, ...props }: Props) {
  const { start, end } = React.useContext(Section)
  const { top } = useScrollPosition()
  const [layout, setLayout] = React.useState({ y: 0, height: 0 })
  const origin = start + layout.y
  const travel = top + offsetTop - origin
  const limit = end - origin - layout.height
  const stuck = layout.height > 0 && travel >= 0 && travel <= limit
  const previous = React.useRef(false)
  React.useEffect(() => {
    if (previous.current === stuck) return
    previous.current = stuck
    onStickOnTopChange?.({ detail: { isStickOnTop: stuck } })
  }, [stuck, onStickOnTopChange])
  const translateY = Math.max(0, Math.min(travel, limit))
  return <View {...props} style={[contentInsets(padding), style, { zIndex: 1, transform: [{ translateY }] }]}
    onLayout={event => { setLayout(event.nativeEvent.layout); onLayout?.(event) }} />
}
