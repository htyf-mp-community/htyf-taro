/**
 * 地图组件【EXPERIMENTAL】
 *
 * 依赖宿主配置的原生地图服务
 *
 * @see https://developers.weixin.qq.com/miniprogram/dev/component/map.html
 * @see https://docs.expo.io/versions/v27.0.0/sdk/map-view
 * @see https://github.com/react-community/react-native-maps
 *
 * 颜色并不支持8位十六进制
 *
 * ✔ longitude
 * ✔ latitude
 * ✔ scale
 * ✔ markers (部分支持)
 * ✔ polyline (部分属性支持)
 * ✔ polygons (不支持 zIndex)
 * ✔ circles
 * ✔ includePoints
 * ✔ showLocation
 * ✘ subkey
 * ✘ enable3D
 * ✔ showCompass
 * ✔ enableOverlooking
 * ✔ enableZoom
 * ✔ enableScroll
 * ✔ enableRotate
 * ✔ onMarkerClick (onMarkerTap)
 * ✔ onCalloutClick (onCalloutTap)
 * ✘ onControlClick (onControlTap)
 * ✔ onRegionChange (不支持 causedBy)
 * ✔ onClick (onTap)
 * ✔ onUpdated
 * ✔ onPoiClick (onPoiTap)
 * ✔ onError (坐标无效、地图初始化超时)
 */

import * as React from 'react'
import { MapFeatures } from './features.htyf'
import {
  Dimensions,
  Text,
  View
} from 'react-native'
// @ts-ignore // The type definitions for MapView have not been created.
import MapView, { Callout, Circle, MapEvent, Marker, Overlay, Polygon, Polyline, Region } from 'react-native-maps'

import { permissionClient } from '../devicePermissions'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'
import { QueryContext } from '../../query'
import { noop } from '../../utils'

const { width, height } = Dimensions.get('window')
const ASPECT_RATIO = width / height
export function regionForScale (latitude: number, longitude: number, scale = 16) {
  const longitudeDelta = width * 360 / (256 * Math.pow(2, Math.max(5, Math.min(18, scale))))
  return { latitude, longitude, longitudeDelta, latitudeDelta: longitudeDelta / ASPECT_RATIO }
}

/**
 * 标记点气泡 callout
 */
type Callouts = {
  content?: string
  color?: string
  fontSize?: number
  borderRadius?: number
  borderWidth?: number
  borderColor?: string
  bgColor?: string
  padding?: number
  display?: 'BYCLICK' | 'ALWAYS'
  textAlign?: 'left' | 'right' | 'center'
}

/**
 * 标记点
 */
type Marker = {
  id?: number
  latitude: number
  longitude: number
  title?: string
  // zIndex?: number;
  iconPath?: string
  rotate?: number
  alpha?: number
  // width?: number;
  // height?: number;
  callout?: Callouts
  // label?: Label;
  anchor?: { x: number, y: number }
}

/**
 * 多段线
 */
type Polyline = {
  points: Array<{ latitude: number, longitude: number }>
  color?: string
  width?: number
  // dottedLine?: boolean;
  // arrowLine?: boolean;
  // arrowIconPath?: string;
  // borderColor?: string;
  // borderWidth?: number;
}

/**
 * 多边形
 */
type Polygon = {
  points: Array<{ latitude: number, longitude: number }>
  strokeWidth?: number
  strokeColor?: string
  fillColor?: string
  // zIndex?: number;
}

/**
 * 圆形
 */
type Circle = {
  latitude: number
  longitude: number
  color?: string
  fillColor?: string
  radius: number
  strokeWidth?: number
}

/**
 * 坐标
 */
type Coordinate = {
  latitude: number
  longitude: number
}

type MapCallback<T> = (event: { type: string, detail: T }) => void
type MarkerDetail = { markerId?: number }
function validCenter ({ latitude, longitude }: Coordinate) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180
}

export interface Props {
  id?: string
  style?: React.ComponentProps<typeof View>['style']
  longitude: number
  latitude: number
  scale?: number
  markers?: Array<Marker>
  polyline?: Array<Polyline>
  polygons?: Array<Polygon>
  circles?: Array<Circle>
  includePoints?: Array<Coordinate>
  showLocation?: boolean
  subkey?: string
  enable3D?: boolean
  showCompass?: boolean
  enableOverlooking?: boolean
  enableZoom?: boolean
  enableScroll?: boolean
  enableRotate?: boolean

  onMarkerClick? (markerId?: number): void
  onMarkerTap?: MapCallback<MarkerDetail>
  onCalloutTap?: MapCallback<MarkerDetail>
  onCallOutTap?: MapCallback<MarkerDetail>
  onPoiTap?: MapCallback<Coordinate & { name: string }>
  onError?: MapCallback<{ errMsg: string }>
  onTap?: MapCallback<Coordinate>

  onCalloutClick? (markerId?: number): void

  onControlClick? (controlId?: number): void

  onRegionChange? (event: { type: 'begin' | 'end', timeStamp: number, causedBy?: 'scale' | 'drag' | 'update' }): void

  onClick? (event: Coordinate & { detail: Coordinate }): void

  onUpdated? (): void

  onPoiClick? (): void
}

export interface State {
  networkState: string
  locationAllowed: boolean
  position?: Coordinate
  size?: { width: number, height: number }
  span?: number
}

class _Map extends React.Component<Props, State> {
  static contextType = QueryContext
  private get queryScope () { return this.context as React.ContextType<typeof QueryContext> }
  private features = new MapFeatures(() => this.props.markers || [], () => this.forceUpdate())
  private clusters: ReturnType<MapFeatures['group']>['clusters'] = []
  private nativeMap = React.createRef<MapView>()
  private unregister?: () => void
  private readonly client = permissionClient()
  private stopLocation?: () => void
  private readyTimer?: ReturnType<typeof setTimeout>
  private ready = false
  private revision = 0

  componentDidMount () {
    this.bindMap()
    this.watchReadiness()
    if (this.props.showLocation) this.updateLocation()
  }

  componentWillUnmount () {
    clearTimeout(this.readyTimer)
    ++this.revision
    this.stopLocation?.()
    this.unregister?.()
    this.features.dispose()
  }

  private updateLocation () {
    const access = this.client?.miniProgramPermissions
    if (!access) return
    this.stopLocation?.()
    ++this.revision
    this.setState({ locationAllowed: false, position: undefined })
    if (!this.props.showLocation) return
    this.stopLocation = access.subscribe('scope.userLocation', allowed => {
      if (allowed) void this.requestLocation()
      else {
        ++this.revision
        this.setState({ locationAllowed: false, position: undefined })
      }
    })
    void this.requestLocation()
  }

  private async requestLocation () {
    const revision = ++this.revision
    try {
      await this.client?.taro?.authorize?.({ scope: 'scope.userLocation' })
      if (revision === this.revision && this.client?.miniProgramPermissions?.allowed('scope.userLocation')) {
        this.setState({ locationAllowed: true })
      }
    } catch {
      // Keep the map usable without revealing the user's location.
      if (revision === this.revision) this.setState({ locationAllowed: false })
    }
  }

  private bindMap () {
    this.unregister?.()
    const node = this.nativeMap.current
    if (node && this.props.id) this.unregister = this.queryScope?.registerMap(this.props.id, node, this.features.command)
  }

  private reportError = (message: string) => {
    clearTimeout(this.readyTimer)
    this.props.onError?.({ ...getWxAppEvent(undefined, this.props, 'error'), detail: { errMsg: 'map:fail ' + message } })
  }

  private watchReadiness () {
    clearTimeout(this.readyTimer)
    if (!validCenter(this.props)) {
      this.ready = false
      this.reportError('invalid coordinates')
    } else if (!this.ready && this.props.onError) {
      // react-native-maps does not expose a portable failure callback for tile providers.
      this.readyTimer = setTimeout(() => this.reportError('initialization timeout'), 15000)
    }
  }

  private tap<T> (type: string, callback: MapCallback<T> | undefined, detail: T) {
    if (callback) dispatchTouch(callback, { ...getWxAppEvent(undefined, this.props, type), detail })
  }

  componentDidUpdate (prev: Props) {
    this.features.announce(this.clusters)
    const { latitude, longitude, scale, id, includePoints } = this.props
    if (prev.showLocation !== this.props.showLocation) this.updateLocation()
    const changed = validCenter(prev) !== validCenter(this.props)
    if (prev.id !== id || changed) this.bindMap()
    if (changed || !!prev.onError !== !!this.props.onError) this.watchReadiness()
    if (!validCenter(this.props)) return
    if (prev.includePoints !== includePoints && includePoints?.length) {
      this.nativeMap.current?.fitToCoordinates(includePoints, { animated: true })
    } else if (prev.latitude !== latitude || prev.longitude !== longitude || prev.scale !== scale) {
      this.nativeMap.current?.animateToRegion(regionForScale(latitude, longitude, scale), 250)
    }
  }

  static defaultProps: Props = {
    longitude: 0,
    latitude: 0,
    scale: 16,
    markers: [],
    polyline: [],
    polygons: [],
    circles: [],
    includePoints: [],
    subkey: '',
    enableZoom: true,
    enableScroll: true,
    onMarkerClick: noop,
    onCalloutClick: noop,
    onControlClick: noop,
    onRegionChange: noop,
    onClick: noop,
    onUpdated: noop,
    onPoiClick: noop
  }

  state: State = {
    networkState: '',
    locationAllowed: false
  }

  _onRegionChange = (): void => {
    const { onRegionChange } = this.props
    onRegionChange && onRegionChange({
      type: 'begin',
      timeStamp: Date.now()
    })
  }

  _onRegionChangeComplete = (region?: Region): void => {
    if (region?.longitudeDelta && region.longitudeDelta !== this.state.span) this.setState({ span: region.longitudeDelta })
    const { onRegionChange } = this.props
    onRegionChange && onRegionChange({
      type: 'end',
      timeStamp: Date.now()
    })
  }

  _onClick = (e: MapEvent): void => {
    const { onClick, onTap } = this.props
    const detail = e.nativeEvent.coordinate
    const event = { ...getWxAppEvent(undefined, this.props), ...detail, detail }
    if (onClick) dispatchTouch(onClick, event)
    if (onTap && !Object.is(onTap, onClick)) dispatchTouch(onTap, event)
  }

  _onMapReady = (): void => {
    clearTimeout(this.readyTimer)
    this.ready = true
    const { onUpdated, includePoints } = this.props
    if (includePoints?.length) this.nativeMap.current?.fitToCoordinates(includePoints, { animated: false })
    onUpdated && onUpdated()
  }

  _onPoiClick = (event: { nativeEvent: { coordinate: Coordinate, name?: string } }): void => {
    const { onPoiClick } = this.props
    onPoiClick && onPoiClick()
    const { coordinate, name } = event.nativeEvent
    this.tap('poitap', this.props.onPoiTap, { ...coordinate, name: name ?? '' })
  }

  getCallout = (marker: Marker): React.ReactNode | null => {
    const { onCalloutClick } = this.props
    const { id, callout } = marker
    if (!callout) return null
    return (
      <Callout
        onPress={() => {
          onCalloutClick && onCalloutClick(id)
          this.tap('callouttap', this.props.onCalloutTap ?? this.props.onCallOutTap, { markerId: id })
        }}
      >
        <View
          style={{
            borderRadius: callout.borderRadius,
            borderWidth: callout.borderWidth,
            borderColor: callout.borderColor,
            backgroundColor: callout.bgColor,
            padding: callout.padding
          }}
        >
          <Text
            style={{
              fontSize: callout.fontSize,
              color: callout.color,
              textAlign: callout.textAlign
            }}
          >
            {callout.content}
          </Text>
        </View>
      </Callout>
    )
  }

  render (): React.ReactNode {
    if (!validCenter(this.props)) return null
    const {
      latitude,
      longitude,
      polyline,
      polygons,
      circles,
      showLocation,
      showCompass,
      enableZoom,
      enableScroll,
      enableRotate,
      onMarkerClick
    } = this.props

    const size = this.state.size || { width, height }
    const [x, y] = this.features.offset
    const dx = (x - 0.5) * 2 * size.width, dy = (y - 0.5) * 2 * size.height
    const span = this.state.span || regionForScale(latitude, longitude, this.props.scale).longitudeDelta
    const { pins, clusters } = this.features.group(span, size.width || width)
    this.clusters = clusters
    const allowed = showLocation && (!this.client?.miniProgramPermissions || this.state.locationAllowed)
    return (
      <MapView
        ref={this.nativeMap}
        style={[{ flex: 1 }, this.props.style]}
        initialRegion={regionForScale(latitude, longitude, this.props.scale)}
        pitchEnabled={this.props.enableOverlooking}
        minZoomLevel={5}
        maxZoomLevel={18}
        onLayout={e => {
          const { width, height } = e.nativeEvent.layout
          if (width !== size.width || height !== size.height) this.setState({ size: { width, height } })
        }}
        mapPadding={{ left: Math.max(0, dx), right: Math.max(0, -dx), top: Math.max(0, dy), bottom: Math.max(0, -dy) }}
        showsUserLocation={allowed}
        onUserLocationChange={allowed && this.features.icon ? e => {
          const p = e.nativeEvent.coordinate
          if (p && this.props.showLocation && (!this.client?.miniProgramPermissions || this.state.locationAllowed)) {
            this.setState({ position: { latitude: p.latitude, longitude: p.longitude } })
          }
        } : undefined}
        showsCompass={showCompass}
        zoomEnabled={enableZoom}
        scrollEnabled={enableScroll}
        rotateEnabled={enableRotate}
        onRegionChange={this._onRegionChange}
        onRegionChangeComplete={this._onRegionChangeComplete}
        onPress={this._onClick}
        onMapReady={this._onMapReady}
        onPoiClick={this._onPoiClick}
      >
        {allowed && this.features.icon && this.state.position &&
          <Marker coordinate={this.state.position} image={{ uri: this.features.icon }} anchor={{ x: 0.5, y: 0.5 }} />}
        {[...this.features.overlays].sort((a, b) => (a[1].zIndex || 0) - (b[1].zIndex || 0)).map(([id, layer]) => {
          const { northeast: ne, southwest: sw } = layer.bounds
          return layer.visible === false ? null : <Overlay key={'ground-' + id} image={{ uri: layer.src }}
            bounds={[[ne.latitude, ne.longitude], [sw.latitude, sw.longitude]]}
            opacity={layer.opacity} />
        })}
        {[...this.features.arcs].map(([id, arc]) => <Polyline key={'arc-' + id} coordinates={arc.points}
          strokeColor={arc.color} strokeWidth={arc.width} />)}
        {this.features.defaultStyle && clusters.map(cluster => (
          <Marker key={'cluster-' + cluster.clusterId} coordinate={{ latitude: cluster.center.lat, longitude: cluster.center.lng }}
            onPress={() => {
              const points = this.features.tap(cluster)
              if (points.length) this.nativeMap.current?.fitToCoordinates(points, { animated: true })
            }}>
            <View style={{ backgroundColor: '#3158d5', padding: 9, borderRadius: 18 }}>
              <Text style={{ color: 'white', fontWeight: '600' }}>{cluster.markerIds.length}</Text>
            </View>
          </Marker>
        ))}
        {(pins as Marker[]).map((marker) => (
          <Marker
            key={marker.id}
            coordinate={{
              latitude: marker.latitude,
              longitude: marker.longitude
            }}
            title={marker.title}
            image={marker.iconPath ? { uri: marker.iconPath } : undefined}
            rotation={marker.rotate}
            opacity={marker.alpha}
            anchor={marker.anchor}
            onPress={() => {
              onMarkerClick && onMarkerClick(marker.id)
              this.tap('markertap', this.props.onMarkerTap, { markerId: marker.id })
            }}
          >
            {this.getCallout(marker)}
          </Marker>
        ))}
        {(polyline || []).map((p, index) => (
          <Polyline
            key={`polyline_${index}`}
            coordinates={p.points}
            strokeColor={p.color}
            strokeWidth={p.width}
          />
        ))}
        {(polygons || []).map((p, index) => (
          <Polygon
            key={`polygon_${index}`}
            coordinates={p.points}
            strokeColor={p.strokeColor}
            strokeWidth={p.strokeWidth}
            fillColor={p.fillColor}
          />
        ))}
        {(circles || []).map((c, index) => (
          <Circle
            key={`circle_${index}`}
            center={{ latitude: c.latitude, longitude: c.longitude }}
            strokeColor={c.color}
            fillColor={c.fillColor}
            radius={c.radius}
            strokeWidth={c.strokeWidth}
          />
        ))}
      </MapView>
    )
  }
}

export default _Map
