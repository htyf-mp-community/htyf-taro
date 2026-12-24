import * as React from 'react'
import { View } from 'react-native'
import type { CarouselRef } from 'react-native-reanimated-carousel'
import pagination from './pagination'
import type { SwiperProps } from './PropsType'

// PagerView has a platform-defined transition speed. Use the host's timed
// carousel for explicit durations, including gesture settling and autoplay.
export function TimedCarousel (props: SwiperProps & { onSelected(index: number): void }) {
  const { Carousel } = require('react-native-reanimated-carousel') as typeof import('react-native-reanimated-carousel')
  const { children, style, current, vertical = false, interval, indicatorDots, autoplay, circular } = props
  const data = React.useMemo(() => React.Children.toArray(children), [children])
  const count = data.length
  const index = Math.max(0, Math.min(current, count - 1))
  const duration = Number.isFinite(props.duration) ? Math.max(0, props.duration!) : 500
  const ref = React.useRef<CarouselRef>(null)
  const selected = React.useRef(index)
  const [dot, setDot] = React.useState(index)
  const onSnap = (next: number) => {
    if (next === selected.current) return
    selected.current = next
    setDot(next)
    props.onSelected(next)
  }
  React.useEffect(() => {
    if (count && selected.current !== index) {
      ref.current?.scrollTo({ index, animated: duration > 0 })
      if (!duration) onSnap(index)
    }
  }, [index, count])
  if (!count) return null
  return <View style={style}>
    <Carousel ref={ref} data={data} defaultIndex={index} style={{ width: '100%', height: '100%' }}
      orientation={vertical ? 'vertical' : 'horizontal'} loop={!!circular && count > 1}
      animation={{ type: 'timing', duration }} autoplay={!!autoplay && count > 1} autoplayInterval={interval}
      renderItem={({ item }) => <View style={{ flex: 1 }}>{item}</View>} onSnapToItem={onSnap} />
    {indicatorDots && pagination({ current: dot, count, vertical,
      dotStyle: { backgroundColor: props.indicatorColor }, dotActiveStyle: { backgroundColor: props.indicatorActiveColor } })}
  </View>
}
