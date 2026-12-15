import { Accelerometer, DeviceMotion, Gyroscope } from 'expo-sensors'
import * as motion from '../src/lib/deviceMotion'
import * as accelerometer from '../src/lib/accelerometer'
import * as gyroscope from '../src/lib/gyroscope'

jest.mock('expo-sensors', () => {
  const sensor = () => ({
    isAvailableAsync: jest.fn(async () => true),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    setUpdateInterval: jest.fn(),
    addListener: jest.fn()
  })
  return { DeviceMotion: sensor(), Accelerometer: sensor(), Gyroscope: sensor() }
})

const xyz = { x: 1, y: 2, z: 3 }
const cases = [
  { sensor: DeviceMotion, start: motion.startDeviceMotionListening, stop: motion.stopDeviceMotionListening,
    on: motion.onDeviceMotionChange, off: motion.offDeviceMotionChange,
    sample: { rotation: { alpha: -Math.PI, beta: 2, gamma: 3 } }, expected: { alpha: Math.PI, beta: 2, gamma: 3 } },
  { sensor: Accelerometer, start: accelerometer.startAccelerometer, stop: accelerometer.stopAccelerometer,
    on: accelerometer.onAccelerometerChange, off: accelerometer.offAccelerometerChange, sample: xyz, expected: xyz },
  { sensor: Gyroscope, start: gyroscope.startGyroscope, stop: gyroscope.stopGyroscope,
    on: gyroscope.onGyroscopeChange, off: gyroscope.offGyroscopeChange, sample: xyz, expected: xyz }
]

test.each(cases)('subscribe and release sensor %#', async ({ sensor, on, off, start, stop, sample, expected }) => {
  const callback = jest.fn(), remove = jest.fn(), success = jest.fn(), complete = jest.fn()
  const add = sensor.addListener as jest.Mock
  add.mockReturnValue({ remove })
  on(callback)
  await start({ interval: 'ui', success, complete })
  expect(success).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledTimes(1)
  expect(sensor.setUpdateInterval).toHaveBeenCalledWith(60)
  await expect(start()).rejects.toMatchObject({ errMsg: expect.stringContaining('already listening') })
  const emit = add.mock.calls[0][0]
  emit(sample)
  expect(callback).toHaveBeenCalledWith(expected)
  off(callback)
  emit(sample)
  expect(callback).toHaveBeenCalledTimes(1)
  await stop()
  await stop()
  expect(remove).toHaveBeenCalledTimes(1)
})

test('a cancelled, unavailable or denied sensor never starts a native subscription', async () => {
  const add = DeviceMotion.addListener as jest.Mock
  add.mockClear()
  const pending = motion.startDeviceMotionListening()
  await motion.stopDeviceMotionListening()
  await expect(pending).rejects.toMatchObject({ errMsg: expect.stringContaining('cancelled') })
  const fail = jest.fn(), complete = jest.fn()
  ;(DeviceMotion.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false)
  await expect(motion.startDeviceMotionListening({ fail, complete })).rejects.toMatchObject({
    errMsg: expect.stringContaining('unavailable')
  })
  expect(fail).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledTimes(1)
  ;(DeviceMotion.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false })
  await expect(motion.startDeviceMotionListening()).rejects.toMatchObject({ errMsg: expect.stringContaining('denied') })
  expect(add).not.toHaveBeenCalled()
})
