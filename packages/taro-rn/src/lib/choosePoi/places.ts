import { Platform } from 'react-native'
import { geocodeAsync, reverseGeocodeAsync, type LocationGeocodedAddress } from 'expo-location'
import { coordinates } from '../../utils/coordinates'
import { checkAccess, type DeviceAccess } from '../../utils/deviceAccess'
import { requestCoarsePermission } from '../../utils/locationPermission'
import { getNativeLocation } from '../getLocation/native'
import { point } from '../mapPoint'
import { cities, type City } from './cities'

export type Selection = Omit<Taro.choosePoi.SuccessCallbackResult, 'errMsg'>
export type Position = ReturnType<typeof point>
export type Place = { city: City, result: Selection }
type Check = () => boolean
const compact = (s: string) => s.toLowerCase().replace(/[\s'’.-]/g, '')
const normalized = (s: string) => compact(s).replace(/(?:市|特别行政区|地区|city|shi)$/, '')
const names = cities.map(city => ({
  city, name: normalized(city[1]), alias: compact(city[3] || ''),
  label: compact(city[2] + city[1])
}))

export function findCities (text: string) {
  const query = compact(text)
  if (!query) return cities
  return names.filter(({ city, alias, label }) =>
    label.includes(query) || alias.includes(query) || String(city[0]) === query).map(row => row.city)
}

function identify (place: LocationGeocodedAddress) {
  for (const label of [place.city, place.subregion, place.region]) {
    if (!label) continue
    const key = normalized(label)
    if (!key) continue
    const matches = names.filter(row => row.name === key || row.alias === key)
    if (matches.length === 1) return matches[0].city
    if (matches.length > 1 && place.region) {
      const regional = matches.filter(row => row.city[2] === place.region)
      if (regional.length === 1) return regional[0].city
    }
  }
}

function ensure (current: Check) {
  if (!current()) throw Error('cancel')
}

// Android's native geocoder requires foreground location permission even
// for an address search. This branch never asks for a device position.
async function geocode (text: string, access: DeviceAccess | undefined, current: Check) {
  if (Platform.OS === 'android') {
    await access?.request('scope.userFuzzyLocation', 'choosePoi')
    ensure(current)
    if (!await requestCoarsePermission()) throw Error('permission denied')
    ensure(current)
    checkAccess(access, 'scope.userFuzzyLocation')
  }
  const results = await geocodeAsync(text)
  ensure(current)
  if (Platform.OS === 'android') checkAccess(access, 'scope.userFuzzyLocation')
  return results.map(item => point(item))
}

// A city result is a function of the selected city alone. Never use a search
// result, a device fix or its street address to fill missing city fields.
export async function selectCity (city: City, access: DeviceAccess | undefined, current: Check): Promise<Selection> {
  const [code, name, province, , latitude, longitude] = city
  const address = province === name ? name : province + name
  let center: Position
  if (latitude != null && longitude != null) {
    center = point({ latitude, longitude })
  } else {
    const [place] = await geocode(address, access, current)
    if (!place) throw Error('city unavailable')
    center = coordinates(place.latitude, place.longitude, 'gcj02')
  }
  return { type: 1, city: code, name, address, ...center }
}

export async function findPlaces (query: string | undefined, access: DeviceAccess | undefined, current: Check) {
  ensure(current)
  const nearby = query === undefined
  const points = nearby
    ? [point(await getNativeLocation({ type: 'wgs84' }, access, 'choosePoi', current))]
    : await geocode(query, access, current)
  function check () {
    ensure(current)
    if (nearby) checkAccess(access, 'scope.userLocation')
    else if (Platform.OS === 'android') checkAccess(access, 'scope.userFuzzyLocation')
  }
  const places = new Map<string, Place>()
  for (const position of points.slice(0, 5)) {
    check()
    const addresses = await reverseGeocodeAsync(position)
    check()
    for (const place of addresses) {
      const city = identify(place)
      if (!city) continue
      const address = place.formattedAddress || Array.from(new Set(
        [place.region, place.city, place.district, place.street, place.streetNumber].filter(Boolean)
      )).join(' ')
      const name = place.name || place.street || query || place.district
      if (!address || !name) continue
      const result = { type: 2, city: city[0], name, address,
        ...coordinates(position.latitude, position.longitude, 'gcj02') }
      places.set(JSON.stringify(result), { city, result })
    }
  }
  return [...places.values()]
}
