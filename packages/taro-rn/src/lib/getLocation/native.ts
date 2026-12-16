import { getCurrentPosition, requestPermission } from 'react-native-nitro-geolocation'
import { coordinates, coordinateType } from '../../utils/coordinates'
import { checkAccess, type DeviceAccess } from '../../utils/deviceAccess'
import { invoke } from '../../utils/result'

export function getNativeLocation (opts: Taro.getLocation.Option = {}, access?: DeviceAccess,
  referrer = 'getLocation', current: () => boolean = () => true) {
  return invoke('getLocation', opts, async () => {
    const type = coordinateType(opts.type ?? 'wgs84')
    if (access) await access.request('scope.userLocation', referrer)
    if (!current()) throw new Error('cancel')
    if (await requestPermission() !== 'granted') throw new Error('permission denied')
    if (!current()) throw new Error('cancel')
    checkAccess(access, 'scope.userLocation')
    const { coords } = await getCurrentPosition({
      maximumAge: 0,
      ...(opts.isHighAccuracy ? {
        timeout: opts.highAccuracyExpireTime ?? 3000,
        accuracy: { android: 'high' as const, ios: 'best' as const }
      } : {})
    })
    checkAccess(access, 'scope.userLocation')
    return {
      ...coordinates(coords.latitude, coords.longitude, type),
      speed: coords.speed ?? 0, altitude: coords.altitude ?? 0, accuracy: coords.accuracy,
      verticalAccuracy: coords.altitudeAccuracy ?? 0, horizontalAccuracy: coords.accuracy
    }
  })
}
