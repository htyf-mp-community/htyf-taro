import { Accelerometer } from 'expo-sensors'
import { createSensor } from '../utils/sensor'

export const {
  on: onAccelerometerChange,
  off: offAccelerometerChange,
  start: startAccelerometer,
  stop: stopAccelerometer
} = createSensor('Accelerometer', Accelerometer, ({ x, y, z }) => ({ x, y, z }))
