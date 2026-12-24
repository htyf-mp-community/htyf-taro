import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import MapView, { Marker, Callout } from 'react-native-maps'
import Map from '../components/Map'

jest.mock('react-native-maps', () => ({
  __esModule: true, default: 'NativeMap', Marker: 'Marker', Callout: 'Callout'
}))
afterEach(() => jest.useRealTimers())
const point = { latitude: 30, longitude: 104 }

it('dispatches Taro marker, callout, POI and map tap detail alongside legacy callbacks', () => {
  const marker = jest.fn(), legacy = jest.fn(), poi = jest.fn(), callout = jest.fn(), click = jest.fn()
  const screen = render(<Map {...point} onClick={click} onMarkerTap={marker} onMarkerClick={legacy}
    onPoiTap={poi} onCalloutTap={callout} markers={[{ id: 0, ...point, callout: { content: '位置' } }]} />)
  const map = screen.UNSAFE_getByType(MapView).props
  act(() => {
    screen.UNSAFE_getByType(Marker).props.onPress()
    screen.UNSAFE_getByType(Callout).props.onPress()
    map.onPress({ nativeEvent: { coordinate: point } })
    map.onPoiClick({ nativeEvent: { coordinate: point, name: '公园' } })
  })
  expect(legacy).toHaveBeenCalledWith(0)
  for (const listener of [marker, callout]) expect(listener.mock.calls[0][0].detail).toEqual({ markerId: 0 })
  expect(click.mock.calls[0][0]).toMatchObject({ ...point, detail: point })
  expect(poi.mock.calls[0][0].detail).toMatchObject({ ...point, name: '公园' })
})

it('reports an invalid center without mounting the native map and recovers on valid coordinates', () => {
  const fail = jest.fn()
  const screen = render(<Map {...point} latitude={91} onError={fail} />)
  expect(fail.mock.calls[0][0].detail.errMsg).toMatch(/invalid coordinates/)
  expect(screen.UNSAFE_queryByType(MapView)).toBeNull()
  screen.rerender(<Map {...point} onError={fail} />)
  act(() => screen.UNSAFE_getByType(MapView).props.onMapReady())
  expect(fail).toHaveBeenCalledTimes(1)
})

it('reports a map load timeout only while mounted and not ready', () => {
  jest.useFakeTimers()
  const fail = jest.fn()
  const page = (key: number) => <Map key={key} {...point} onError={fail} />
  const screen = render(page(1))
  act(() => screen.UNSAFE_getByType(MapView).props.onMapReady())
  act(() => jest.advanceTimersByTime(20000))
  expect(fail).not.toHaveBeenCalled()
  screen.rerender(page(2))
  act(() => jest.advanceTimersByTime(20000))
  expect(fail.mock.calls[0][0].detail.errMsg).toMatch(/timeout/)
  screen.rerender(page(3))
  screen.unmount()
  act(() => jest.advanceTimersByTime(20000))
  expect(fail).toHaveBeenCalledTimes(1)
})
