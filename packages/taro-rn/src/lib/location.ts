import { requestPermission, unwatch, watchPosition } from 'react-native-nitro-geolocation'
import { coordinates, coordinateType } from '../utils/coordinates'
import { withHost } from '../utils/host'
import { invoke } from '../utils/result'
import { checkAccess, type DeviceAccess } from '../utils/deviceAccess'
import { events } from '../utils/task'

type Watch = { token?: string, off?: () => void }

export function createLocationApi (access?: DeviceAccess) {
  const listeners = events<Parameters<Taro.onLocationChange.Callback>[0]>()
  const errors = events<Taro.onLocationChangeError.CallbackResult>()
  let current: Watch | undefined
  function startLocationUpdate (opts: Taro.startLocationUpdate.Option = {}) {
    return invoke('startLocationUpdate', opts, async () => {
      const type = coordinateType(opts.type ?? 'gcj02')
      if (current) throw new Error('already listening')
      const session: Watch = {}
      current = session
      try {
        if (access) {
          await access.request('scope.userLocation', 'startLocationUpdate')
          if (current !== session) throw new Error('cancelled')
        }
        if (await requestPermission() !== 'granted') throw new Error('permission denied')
        if (current !== session) throw new Error('cancelled')
        checkAccess(access, 'scope.userLocation')
        session.off = access?.subscribe('scope.userLocation', allowed => {
          if (!allowed && current === session) {
            release()
            errors.emit({ errCode: 1, errMsg: 'onLocationChangeError:fail auth deny' })
          }
        })
        session.token = watchPosition(({ coords }) => {
          if (current !== session) return
          const { latitude, longitude, altitude, accuracy, speed } = coords
          listeners.emit({
            accuracy, altitude: altitude ?? 0, horizontalAccuracy: accuracy, verticalAccuracy: coords.altitudeAccuracy ?? 0,
            ...coordinates(latitude, longitude, type), speed: speed ?? 0
          })
        }, error => {
          if (current !== session) return
          release()
          const errCode = error.code === 'permissionDenied' ? 1 : error.code === 'timeout' ? 3 : 2
          errors.emit({ errCode, errMsg: 'onLocationChangeError:fail ' + error.message })
        }, { timeout: 10000, maximumAge: 0, distanceFilter: 0 })
        if (current !== session && session.token != null) unwatch(session.token)
        return {}
      } catch (error) {
        if (current === session) release()
        throw error
      }
    })
  }
  function release () {
    const token = current?.token
    current?.off?.()
    current = undefined
    if (token != null) unwatch(token)
  }
  function stopLocationUpdate (opts: Taro.stopLocationUpdate.Option = {}) {
    return invoke('stopLocationUpdate', opts, () => { release(); return {} })
  }
  return {
    startLocationUpdate, stopLocationUpdate,
    onLocationChangeError: errors.on, offLocationChangeError: errors.off,
    onLocationChange: listeners.on, offLocationChange: listeners.off
  }
}

const location = createLocationApi()
export const startLocationUpdate = withHost('startLocationUpdate', location.startLocationUpdate)
export const stopLocationUpdate = withHost('stopLocationUpdate', location.stopLocationUpdate)
export const onLocationChange = withHost('onLocationChange', location.onLocationChange)
export const offLocationChange = withHost('offLocationChange', location.offLocationChange)
export const onLocationChangeError = withHost('onLocationChangeError', location.onLocationChangeError)
export const offLocationChangeError = withHost('offLocationChangeError', location.offLocationChangeError)
