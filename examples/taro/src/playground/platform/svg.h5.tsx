import type { SVGProps } from 'react'

// Artwork uses native rotation/origin and a vertical offset on SVG paths.
export default 'svg' as const
export const Circle = 'circle', Defs = 'defs', Ellipse = 'ellipse', LinearGradient = 'linearGradient'
export const Rect = 'rect', Stop = 'stop'

export function G({ rotation, origin, ...props }: SVGProps<SVGGElement> & { rotation?: number, origin?: string }) {
  return <g {...props} transform={rotation == null ? props.transform : `rotate(${rotation} ${origin?.replace(',', ' ') ?? '0 0'})`} />
}

export function Path({ y, ...props }: SVGProps<SVGPathElement>) {
  return <path {...props} transform={y ? `translate(0 ${y})` : props.transform} />
}
