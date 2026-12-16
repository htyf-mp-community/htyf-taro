import { getCurrentPosition } from 'react-native-nitro-geolocation'
import { coordinates, coordinateType } from '../../utils/coordinates'
import { requestCoarsePermission } from '../../utils/locationPermission'
import { checkAccess, type DeviceAccess } from '../../utils/deviceAccess'
import { invoke } from '../../utils/result'

export function getNativeFuzzyLocation (opts: Taro.getFuzzyLocation.Option = {}, access?: DeviceAccess) {
  return invoke('getFuzzyLocation', opts, async () => {
    const type = coordinateType(opts.type ?? 'wgs84')
    if (access) await access.request('scope.userFuzzyLocation', 'getFuzzyLocation')
    if (!await requestCoarsePermission()) throw new Error('permission denied')
    checkAccess(access, 'scope.userFuzzyLocation')
    const { coords } = await getCurrentPosition({
      granularity: 'coarse', accuracy: { android: 'low', ios: 'reduced' },
      waitForAccurateLocation: false, maximumAge: 60000, timeout: 15000
    })
    checkAccess(access, 'scope.userFuzzyLocation')
    if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) throw new Error('invalid location')
    // An already authorized host may still return a precise fix. Quantize BEFORE
    // conversion so switching coordinate systems cannot reveal a finer location.
    const coarse = (n: number) => Math.round(n * 50) / 50
    return coordinates(coarse(coords.latitude), coarse(coords.longitude), type)
  })
}
