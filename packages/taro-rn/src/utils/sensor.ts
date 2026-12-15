import type { DeviceSensor } from 'expo-sensors'
import { errorHandler, successHandler } from './index'

const intervals = { normal: 200, ui: 60, game: 20 }

interface Session { subscription?: { remove(): void } }

export function createSensor<T, R> (name: string, sensor: DeviceSensor<T>, read: (sample: T) => R | undefined) {
  const callbacks = new Set<(result: R) => void>()
  let active: Session | undefined

  async function start (options: Taro.startDeviceMotionListening.Option = {}) {
    const { interval = 'normal', success, fail, complete } = options
    const api = 'start' + name
    const reject = (reason: string) => errorHandler(fail, complete)({ errMsg: api + ':fail ' + reason })
    if (active) return reject('already listening')
    const session: Session = {}
    active = session
    try {
      const available = await sensor.isAvailableAsync()
      if (active !== session) return reject('cancelled')
      if (!available) throw new Error('sensor unavailable')
      const permission = await sensor.requestPermissionsAsync()
      // The page may have closed while the OS permission dialog was open.
      if (active !== session) return reject('cancelled')
      if (!permission.granted) throw new Error('permission denied')
      sensor.setUpdateInterval(intervals[interval] || intervals.normal)
      session.subscription = sensor.addListener(sample => {
        if (active !== session) return
        const result = read(sample)
        if (result) callbacks.forEach(callback => callback(result))
      })
    } catch (error) {
      if (active === session) active = undefined
      return reject(error instanceof Error ? error.message : String(error))
    }
    return successHandler(success, complete)({ errMsg: api + ':ok' })
  }

  function stop (options: Taro.stopDeviceMotionListening.Option = {}) {
    const { success, fail, complete } = options
    const api = 'stop' + name
    try {
      active?.subscription?.remove()
      active = undefined
    } catch {
      return errorHandler(fail, complete)({ errMsg: api + ':fail' })
    }
    return successHandler(success, complete)({ errMsg: api + ':ok' })
  }

  function on (callback: (result: R) => void) {
    if (typeof callback === 'function') callbacks.add(callback)
  }

  function off (callback?: (result: R) => void) {
    if (callback === undefined) callbacks.clear()
    else callbacks.delete(callback)
  }

  return { on, off, start, stop }
}
