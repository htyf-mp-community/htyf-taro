import { getMapLocator } from '@htyf-mp/taro-runtime-rn'
import { Dimensions } from 'react-native'
import { invoke } from '../../utils/result'
import { getLocation } from '../getLocation'
import { point } from '../mapPoint'

export function createMapContext (id: string) {
  const locate = getMapLocator(id)
  return {
    getCenterLocation: (opts: Taro.MapContext.GetCenterLocationOption = {}) =>
      invoke('getCenterLocation', opts, async () => (await locate().getCamera()).center),
    getRegion: (opts: Taro.MapContext.GetRegionOption = {}) => invoke('getRegion', opts, async () => {
      const { northEast, southWest } = await locate().getMapBoundaries()
      return { northeast: northEast, southwest: southWest }
    }),
    getSkew: (opts: Taro.MapContext.GetSkewOption = {}) =>
      invoke('getSkew', opts, async () => ({ skew: (await locate().getCamera()).pitch })),
    getRotate: (opts: Taro.MapContext.GetRotateOption = {}) =>
      invoke('getRotate', opts, async () => ({ rotate: (await locate().getCamera()).heading })),
    getScale: (opts: Taro.MapContext.GetScaleOption = {}) => invoke('getScale', opts, async () => {
      const map = locate()
      const { zoom } = await map.getCamera()
      if (zoom != null) return { scale: zoom }
      // Apple Maps reports altitude only. Estimate the zoom from the visible horizontal span.
      const { northEast, southWest } = await map.getMapBoundaries()
      const span = (northEast.longitude - southWest.longitude + 360) % 360
      if (!span) throw new Error('scale unavailable')
      return { scale: Math.log2(Dimensions.get('window').width * 360 / (256 * span)) }
    }),
    moveToLocation: (opts: Taro.MapContext.MoveToLocationOption = {}) => invoke('moveToLocation', opts, async () => {
      const target = opts.latitude == null && opts.longitude == null ? await getLocation({ type: 'gcj02' }) : opts
      locate().animateCamera({ center: point(target) })
      return {}
    }),
    includePoints: (opts: Taro.MapContext.IncludePointsOption) => invoke('includePoints', opts, () => {
      if (!opts.points?.length) throw new Error('missing points')
      const [top = 0, right = top, bottom = top, left = right] = opts.padding ?? []
      locate().fitToCoordinates(opts.points.map(point), { edgePadding: { top, right, bottom, left }, animated: true })
      return {}
    }),
    setBoundary: (opts: Taro.MapContext.SetBoundaryOption) => invoke('setBoundary', opts, () => {
      locate().setMapBoundaries(point(opts.northeast), point(opts.southwest))
      return {}
    }),
    toScreenLocation: (opts: Taro.MapContext.ToScreenLocationOption) =>
      invoke('toScreenLocation', opts, () => locate().pointForCoordinate(point(opts))),
    fromScreenLocation: (opts: Taro.MapContext.FromScreenLocationOption) =>
      invoke('fromScreenLocation', opts, () => locate().coordinateForPoint({ x: opts.x, y: opts.y }))
  } satisfies Partial<Taro.MapContext>
}
