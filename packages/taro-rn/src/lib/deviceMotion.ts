import { DeviceMotion } from 'expo-sensors'
import { createSensor } from '../utils/sensor'

export const {
  on: onDeviceMotionChange,
  off: offDeviceMotionChange,
  start: startDeviceMotionListening,
  stop: stopDeviceMotionListening
} = createSensor('DeviceMotionListening', DeviceMotion, ({ rotation }) => {
  if (!rotation) return
  const { alpha, beta, gamma } = rotation
  const turn = 2 * Math.PI
  return { alpha: ((alpha % turn) + turn) % turn, beta, gamma }
})
