import * as React from 'react'
import { Image, type View } from 'react-native'
import { measure } from '../../query'
import { capturePicture } from '../Snapshot/picture'
import { flightPath, rect, valid, type Rect } from './motion'
import type { Elements } from './registry'

export type Flight = {
  key: string
  begin: Rect
  image: string
  duration: number
  hide (active: boolean): void
  draw (progress: number): void
  update?: (value: Rect) => void
}

export async function prepareFlights (root: View, page: Elements, panel: Elements, entering: boolean, gesture: boolean) {
  const pairs = page.pairs(panel)
  if (!pairs.length) return []
  const origin = await measure(root)
  if (!origin) return []
  const local = (r: Rect) => rect(r.left - origin.left, r.top - origin.top, r.width, r.height)
  const pending = pairs.map(async pair => {
    const { key } = pair
    const [from, to] = entering ? [pair.page, pair.panel] : [pair.panel, pair.page]
    if (!from.node.current || !to.node.current) return
    const prop = entering ? 'shuttleOnPush' : 'shuttleOnPop'
    const shuttle = (from.options()[prop] ?? to.options()[prop]) === 'from' ? from : to
    const options = shuttle.options()
    if (gesture && !(options.transitionOnGesture ?? (shuttle === from ? to : from).options().transitionOnGesture)) return
    const duration = options.duration ?? 300
    if (!Number.isFinite(duration) || duration <= 0) return
    const [a, b] = await Promise.all([measure(from.node.current), measure(to.node.current)])
    if (!valid(a) || !valid(b) || !shuttle.node.current) return
    // Keep stateful children mounted exactly once. Only a temporary image crosses
    // the native Modal boundary. Unsupported surfaces fall back to a normal panel.
    const image = await capturePicture(shuttle.node, shuttle === from ? a : b).catch(() => undefined)
    if (!image || page.get(key) !== pair.page || panel.get(key) !== pair.panel) return
    const begin = local(a), end = local(b)
    const path = flightPath(begin, end, options)
    const flight: Flight = {
      key, begin, image, duration,
      hide (active) { from.hide(active); to.hide(active) },
      draw (progress) {
        const current = path(progress)
        let value: Partial<Rect> | undefined
        if (options.onFrameWorklet && shuttle.node.current) {
          value = shuttle.frame({ begin: { ...begin }, end: { ...end }, current: { ...current },
            progress, direction: entering ? 0 : 1 }) as Partial<Rect> | undefined
        }
        flight.update?.(valid(value) ? rect(value.left, value.top, value.width, value.height) : current)
      }
    }
    return flight
  })
  return (await Promise.all(pending)).filter((item): item is Flight => !!item)
}

export function Shuttle ({ flight, loaded }: { flight: Flight, loaded: (flight: Flight, success: boolean) => void }) {
  const [box, update] = React.useState(flight.begin)
  React.useLayoutEffect(() => {
    flight.update = update
    update(flight.begin)
    return () => { flight.update = undefined }
  }, [flight])
  const { left, top, width, height } = box
  return <Image source={{ uri: flight.image }} fadeDuration={0} resizeMode='stretch' accessible={false}
    style={{ position: 'absolute', left, top, width, height }}
    onLoad={() => loaded(flight, true)} onError={() => loaded(flight, false)} />
}
