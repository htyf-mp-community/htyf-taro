import { Image } from '@tarojs/components'
import { Children, isValidElement, type ReactNode, type SVGProps } from 'react'

// Only the local Artwork primitives are accepted. WeChat Image renders SVG data URIs.
export const Circle = 'circle', Defs = 'defs', Ellipse = 'ellipse', LinearGradient = 'linearGradient'
export const Rect = 'rect', Stop = 'stop', Path = 'path'
export function G(props: SVGProps<SVGGElement> & { rotation?: number, origin?: string }) {
  return <g {...props} />
}
const tags = new Set([Circle, Defs, Ellipse, LinearGradient, Rect, Stop, 'g', Path])
function serialize(children: ReactNode): string {
  return Children.toArray(children).map(child => {
    if (!isValidElement<Record<string, unknown>>(child)) return ''
    const tag = child.type === G ? 'g' : child.type
    if (typeof tag !== 'string' || !tags.has(tag)) return ''
    const { children: nested, rotation, origin, ...attrs } = child.props
    if (rotation != null) attrs.transform = 'rotate(' + rotation + ' ' + origin + ')'
    if (child.type === Path && attrs.y != null) {
      attrs.transform = 'translate(0 ' + attrs.y + ')'
      delete attrs.y
    }
    const attributes = Object.entries(attrs).map(([key, value]) => {
      const name = key.replace(/[A-Z]/g, s => '-' + s.toLowerCase())
      const text = String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
      return ' ' + name + '="' + text + '"'
    }).join('')
    return '<' + tag + attributes + '>' + serialize(nested as ReactNode) + '</' + tag + '>'
  }).join('')
}

type Props = { width: number | string, height: number | string, viewBox: string, preserveAspectRatio?: string, children: ReactNode }
export default function Svg({ width, height, viewBox, children, preserveAspectRatio = 'xMidYMid meet' }: Props) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '" preserveAspectRatio="' +
    preserveAspectRatio + '">' + serialize(children) + '</svg>'
  return <Image mode='scaleToFill' style={{ width, height, flexShrink: 0 }} src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)} />
}
