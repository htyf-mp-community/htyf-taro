import { Gyroscope } from 'expo-sensors'
import { createSensor } from '../utils/sensor'

export const {
  on: onGyroscopeChange,
  off: offGyroscopeChange,
  start: startGyroscope,
  stop: stopGyroscope
} = createSensor('Gyroscope', Gyroscope, ({ x, y, z }) => ({ x, y, z }))
