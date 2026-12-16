import { DeviceMotion } from 'expo-sensors'
import { createSensor } from '../utils/sensor'

import { withHost } from '../utils/host'

export function createDeviceMotionApi () {
  const sensor = createSensor('DeviceMotionListening', DeviceMotion, ({ rotation }) => {
    if (!rotation) return
    const { alpha, beta, gamma } = rotation
    const turn = 2 * Math.PI
    return { alpha: ((alpha % turn) + turn) % turn, beta, gamma }
  })
  return {
    onDeviceMotionChange: sensor.on,
    offDeviceMotionChange: sensor.off,
    startDeviceMotionListening: sensor.start,
    stopDeviceMotionListening: sensor.stop
  }
}

const local = createDeviceMotionApi()
export const onDeviceMotionChange = withHost('onDeviceMotionChange', local.onDeviceMotionChange)
export const offDeviceMotionChange = withHost('offDeviceMotionChange', local.offDeviceMotionChange)
export const startDeviceMotionListening = withHost('startDeviceMotionListening', local.startDeviceMotionListening)
export const stopDeviceMotionListening = withHost('stopDeviceMotionListening', local.stopDeviceMotionListening)
