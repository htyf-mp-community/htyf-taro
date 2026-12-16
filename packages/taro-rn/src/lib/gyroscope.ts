import { Gyroscope } from 'expo-sensors'
import { createSensor } from '../utils/sensor'

import { withHost } from '../utils/host'

export function createGyroscopeApi () {
  const sensor = createSensor('Gyroscope', Gyroscope, ({ x, y, z }) => ({ x, y, z }))
  return {
    onGyroscopeChange: sensor.on,
    offGyroscopeChange: sensor.off,
    startGyroscope: sensor.start,
    stopGyroscope: sensor.stop
  }
}

const local = createGyroscopeApi()
export const onGyroscopeChange = withHost('onGyroscopeChange', local.onGyroscopeChange)
export const offGyroscopeChange = withHost('offGyroscopeChange', local.offGyroscopeChange)
export const startGyroscope = withHost('startGyroscope', local.startGyroscope)
export const stopGyroscope = withHost('stopGyroscope', local.stopGyroscope)
