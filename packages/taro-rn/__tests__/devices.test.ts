import DeviceInfo from 'react-native-device-info'
import { watchHeadingAsync } from 'expo-location'
import { getBatteryInfo, nextTick } from '../src/lib/device'
import { createCompass } from '../src/lib/compass'

it('includes the current iOS low power mode even when it is disabled', async () => {
  const level = jest.spyOn(DeviceInfo, 'getBatteryLevel').mockResolvedValue(0.51)
  const charging = jest.spyOn(DeviceInfo, 'isBatteryCharging').mockResolvedValue(false)
  const state = jest.spyOn(DeviceInfo, 'getPowerStateSync').mockReturnValue({ lowPowerMode: false })
  try {
    await expect(getBatteryInfo()).resolves.toMatchObject({ level: 51, isLowPowerModeEnabled: false })
    state.mockReturnValue({ lowPowerMode: true })
    await expect(getBatteryInfo()).resolves.toMatchObject({ isLowPowerModeEnabled: true })
  } finally { level.mockRestore(); charging.mockRestore(); state.mockRestore() }
})

it('reports a percentage, and rejects an unavailable battery level', async () => {
  const level = jest.spyOn(DeviceInfo, 'getBatteryLevel').mockResolvedValueOnce(0.416).mockResolvedValueOnce(-1)
  const charging = jest.spyOn(DeviceInfo, 'isBatteryCharging').mockResolvedValue(true)
  try {
    await expect(getBatteryInfo()).resolves.toEqual({ level: 42, isCharging: true, errMsg: 'getBatteryInfo:ok' })
    await expect(getBatteryInfo()).rejects.toMatchObject({ errMsg: 'getBatteryInfo:fail battery level unavailable' })
  } finally { level.mockRestore(); charging.mockRestore() }
})

it('runs nextTick after the current call returns', () => {
  jest.useFakeTimers()
  try {
    const callback = jest.fn()
    nextTick(callback)
    expect(callback).not.toHaveBeenCalled()
    jest.runAllTimers()
    expect(callback).toHaveBeenCalledTimes(1)
  } finally { jest.useRealTimers() }
})

it('compass stop releases the sensor and suppresses late samples', async () => {
  const remove = jest.fn()
  const sensor = (watchHeadingAsync as jest.Mock).mockResolvedValue({ remove })
  const compass = createCompass()
  const onChange = jest.fn()
  compass.onCompassChange(onChange)
  await compass.startCompass()
  sensor.mock.calls[0][0]({ magHeading: 32, accuracy: 2 })
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ direction: 32 }))
  await compass.stopCompass()
  sensor.mock.calls[0][0]({ magHeading: 44, accuracy: 3 })
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(remove).toHaveBeenCalledTimes(1)
})
