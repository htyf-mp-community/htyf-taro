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
 */

import * as React from 'react'
import {
  Dimensions,
  Text,
  View
} from 'react-native'
// @ts-ignore // The type definitions for MapView have not been created.
import MapView, { Callout, Circle, MapEvent, Marker, Polygon, Polyline } from 'react-native-maps'

import { permissionClient } from '../devicePermissions'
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

  onCalloutClick? (markerId?: number): void

  onControlClick? (controlId?: number): void

  onRegionChange? (event: { type: 'begin' | 'end', timeStamp: number, causedBy?: 'scale' | 'drag' | 'update' }): void

  onClick? (coordinate: Coordinate): void

  onUpdated? (): void

  onPoiClick? (): void
}

export interface State {
  networkState: string
  locationAllowed: boolean
}

class _Map extends React.Component<Props, State> {
  static contextType = QueryContext
  private get queryScope () { return this.context as React.ContextType<typeof QueryContext> }
  private nativeMap = React.createRef<MapView>()
  private unregister?: () => void
  private readonly client = permissionClient()
  private stopLocation?: () => void
  private revision = 0

  componentDidMount () {
    this.bindMap()
    if (this.props.showLocation) this.updateLocation()
  }

  componentWillUnmount () {
    ++this.revision
    this.stopLocation?.()
    this.unregister?.()
  }

  private updateLocation () {
    const access = this.client?.miniProgramPermissions
    if (!access) return
    this.stopLocation?.()
    ++this.revision
    this.setState({ locationAllowed: false })
    if (!this.props.showLocation) return
    this.stopLocation = access.subscribe('scope.userLocation', allowed => {
      if (allowed) void this.requestLocation()
      else {
        ++this.revision
        this.setState({ locationAllowed: false })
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
    if (node && this.props.id) this.unregister = this.queryScope?.registerMap(this.props.id, node)
  }

  componentDidUpdate (prev: Props) {
    const { latitude, longitude, scale, id, includePoints } = this.props
    if (prev.showLocation !== this.props.showLocation) this.updateLocation()
    if (prev.id !== id) this.bindMap()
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

  _onRegionChangeComplete = (): void => {
    const { onRegionChange } = this.props
    onRegionChange && onRegionChange({
      type: 'end',
      timeStamp: Date.now()
    })
  }

  _onClick = (e: MapEvent): void => {
    const { onClick } = this.props
    onClick && onClick(e.nativeEvent.coordinate)
  }

  _onMapReady = (): void => {
    const { onUpdated, includePoints } = this.props
    if (includePoints?.length) this.nativeMap.current?.fitToCoordinates(includePoints, { animated: false })
    onUpdated && onUpdated()
  }

  _onPoiClick = (): void => {
    const { onPoiClick } = this.props
    onPoiClick && onPoiClick()
  }

  getCallout = (marker: Marker): React.ReactNode | null => {
    const { onCalloutClick } = this.props
    const { id, callout } = marker
    if (!callout) return null
    return (
      <Callout
        onPress={() => {
          onCalloutClick && onCalloutClick(id)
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
    const {
      latitude,
      longitude,
      markers,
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

    return (
      <MapView
        ref={this.nativeMap}
        style={[{ flex: 1 }, this.props.style]}
        initialRegion={regionForScale(latitude, longitude, this.props.scale)}
        pitchEnabled={this.props.enableOverlooking}
        minZoomLevel={5}
        maxZoomLevel={18}
        showsUserLocation={showLocation && (!this.client?.miniProgramPermissions || this.state.locationAllowed)}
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
        {(markers || []).map((marker) => (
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
