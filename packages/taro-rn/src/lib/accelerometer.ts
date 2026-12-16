import { Accelerometer } from 'expo-sensors'
import { createSensor } from '../utils/sensor'

import { withHost } from '../utils/host'

export function createAccelerometerApi () {
  const sensor = createSensor('Accelerometer', Accelerometer, ({ x, y, z }) => ({ x, y, z }))
  return {
    onAccelerometerChange: sensor.on,
    offAccelerometerChange: sensor.off,
    startAccelerometer: sensor.start,
    stopAccelerometer: sensor.stop
  }
}

const local = createAccelerometerApi()
export const onAccelerometerChange = withHost('onAccelerometerChange', local.onAccelerometerChange)
export const offAccelerometerChange = withHost('offAccelerometerChange', local.offAccelerometerChange)
export const startAccelerometer = withHost('startAccelerometer', local.startAccelerometer)
export const stopAccelerometer = withHost('stopAccelerometer', local.stopAccelerometer)
