import { getMapLocator } from '@htyf-mp/taro-runtime-rn'
import { Dimensions, Linking, Platform } from 'react-native'
import { type Callbacks, invoke } from '../../utils/result'
import { getLocation } from '../getLocation'
import { point } from '../mapPoint'

export function createMapContext (id: string) {
  const locate = getMapLocator(id)
  function change (name: string, opts: Callbacks<object>) {
    return invoke(name, opts, async () => {
      await locate.command(name, opts)
      return {}
    })
  }
  function serviceUnavailable (name: string, opts: Callbacks<object>) {
    return invoke(name, opts, () => { throw Error('Tencent map layer service not configured') })
  }
  return {
    addMarkers: opts => change('addMarkers', opts),
    removeMarkers: opts => change('removeMarkers', opts),
    translateMarker: opts => change('translateMarker', opts),
    moveAlong: opts => change('moveAlong', opts),
    initMarkerCluster: (opts = {}) => change('initMarkerCluster', opts),
    on: (event, callback) => { locate.command('on', { event, callback }) },
    addArc: opts => change('addArc', opts),
    removeArc: opts => change('removeArc', opts),
    addGroundOverlay: opts => change('addGroundOverlay', opts),
    updateGroundOverlay: opts => change('updateGroundOverlay', opts),
    removeGroundOverlay: opts => change('removeGroundOverlay', opts),
    setLocMarkerIcon: (opts = { iconPath: '' }) => change('setLocMarkerIcon', opts),
    setCenterOffset: opts => change('setCenterOffset', opts),
    openMapApp: opts => invoke('openMapApp', opts, async () => {
      const { latitude, longitude } = point(opts)
      const label = encodeURIComponent(opts.destination || '')
      const pair = latitude + ',' + longitude
      const url = Platform.OS === 'ios' ? 'maps://?daddr=' + pair + '&q=' + label
        : 'geo:' + pair + '?q=' + pair + '(' + label + ')'
      await Linking.openURL(url)
      return {}
    }),
    addCustomLayer: opts => serviceUnavailable('addCustomLayer', opts),
    removeCustomLayer: opts => serviceUnavailable('removeCustomLayer', opts),
    addVisualLayer: opts => serviceUnavailable('addVisualLayer', opts),
    removeVisualLayer: opts => serviceUnavailable('removeVisualLayer', opts),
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
  } satisfies Taro.MapContext
}
