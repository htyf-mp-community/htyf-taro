import { View } from '@tarojs/components'
import type { CSSProperties, PropsWithChildren } from 'react'

type Point = { x: number, y: number }
type Props = PropsWithChildren<{
  start: Point, end: Point, colors: string[], angle: number, useAngle: boolean, style: CSSProperties
}>

export default function Gradient({ start, end, colors, angle, useAngle, style, children }: Props) {
  const degrees = useAngle ? angle : Math.atan2(end.x - start.x, start.y - end.y) * 180 / Math.PI
  const background = `linear-gradient(${degrees}deg, ${colors.join(', ')})`
  return <View style={{ display: 'flex', ...style, background }}>{children}</View>
}
