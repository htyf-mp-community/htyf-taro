import { createLivePusherContext } from '../src/lib/createLivePusherContext'
import { createLivePlayerContext } from '../src/lib/createLivePlayerContext'
import { checkIsPictureInPictureActive } from '../src/lib/checkIsPictureInPictureActive'
import { getCameraLocator, getVideoLocator, getLivePusherLocator, getLivePlayerLocator, hasMediaWindow } from '@htyf-mp/taro-runtime-rn'
import { createCameraContext } from '../src/lib/createCameraContext'
import { createVideoContext } from '../src/lib/createVideoContext'
import { Camera } from 'expo-camera'

jest.mock('@htyf-mp/taro-runtime-rn', () => ({ getCameraLocator: jest.fn(), getVideoLocator: jest.fn(), getLivePusherLocator: jest.fn(), getLivePlayerLocator: jest.fn(), hasMediaWindow: jest.fn() }))
jest.mock('../src/lib/file', () => ({ files: () => ({
  importCapture: (uri: string) => ({ path: 'wxfile://tmp/' + uri, size: 30 })
}) }))

it('resolves one camera per page, including when a second context stops recording', async () => {
  let finish: (value: { uri: string }) => void
  const video = new Promise(resolve => { finish = resolve })
  const view = {
    takePictureAsync: jest.fn(async () => ({ uri: 'test.jpg' })),
    recordAsync: jest.fn(() => video),
    stopRecording: jest.fn(() => finish({ uri: 'test.mp4' }))
  }
  const handle = { ready: jest.fn(async () => view), zoom: jest.fn(value => value) }
  ;(getCameraLocator as jest.Mock).mockReturnValue(() => handle)
  const a = createCameraContext()
  const b = createCameraContext()
  await expect(a.takePhoto({ quality: 'original' })).resolves.toMatchObject({ tempImagePath: 'wxfile://tmp/test.jpg' })
  expect(view.takePictureAsync).toHaveBeenCalledWith(expect.objectContaining({ quality: 1 }))
  await expect(a.setZoom({ zoom: 3 })).resolves.toMatchObject({ zoom: 3 })
  await a.startRecord({ timeout: 20 })
  expect(view.recordAsync).toHaveBeenCalledWith(expect.objectContaining({ maxDuration: 20 }))
  await expect(b.startRecord()).rejects.toEqual({ errMsg: 'startRecord:fail already recording' })
  await expect(b.takePhoto()).rejects.toEqual({ errMsg: 'takePhoto:fail recording in progress' })
  const complete = jest.fn()
  await expect(b.stopRecord({ complete })).resolves.toMatchObject({ tempVideoPath: 'wxfile://tmp/test.mp4' })
  expect(complete).toHaveBeenCalledTimes(1)
  await expect(a.stopRecord()).rejects.toMatchObject({ errMsg: 'stopRecord:fail not recording' })
})

it('reports an interruption after start without settling start twice and allows another recording', async () => {
  let interrupt!: (error: Error) => void
  const view = {
    recordAsync: jest.fn(() => new Promise((_, reject) => { interrupt = reject })),
    stopRecording: jest.fn(() => interrupt(new Error('stop failed')))
  }
  const handle = { ready: async () => view, recordingInterrupted: jest.fn() }
  ;(getCameraLocator as jest.Mock).mockReturnValue(() => handle)
  const context = createCameraContext()
  const success = jest.fn(), fail = jest.fn(), complete = jest.fn(), timeoutCallback = jest.fn()
  await context.startRecord({ success, fail, complete, timeoutCallback })
  interrupt(new Error('camera interrupted'))
  await new Promise(resolve => setImmediate(resolve))
  expect(handle.recordingInterrupted).toHaveBeenCalledTimes(1)
  expect(success).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledTimes(1)
  expect(fail).not.toHaveBeenCalled()
  expect(timeoutCallback).not.toHaveBeenCalled()
  await context.startRecord()
  await expect(context.stopRecord()).rejects.toEqual({ errMsg: 'stopRecord:fail stop failed' })
  expect(handle.recordingInterrupted).toHaveBeenCalledTimes(1)
  view.recordAsync.mockRejectedValueOnce(new Error('start failed'))
  await expect(context.startRecord({ fail })).rejects.toEqual({ errMsg: 'startRecord:fail start failed' })
  await new Promise(resolve => setImmediate(resolve))
  expect(fail).toHaveBeenCalledTimes(1)
  expect(handle.recordingInterrupted).toHaveBeenCalledTimes(1)
})

it('rejects denied microphone access once and reports missing frame streaming', async () => {
  const camera = { ready: jest.fn() }
  ;(getCameraLocator as jest.Mock).mockReturnValue(() => camera)
  ;(Camera.requestMicrophonePermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false })
  const complete = jest.fn()
  const context = createCameraContext()
  await expect(context.startRecord({ complete })).rejects.toEqual({ errMsg: 'startRecord:fail permission denied' })
  expect(camera.ready).not.toHaveBeenCalled()
  expect(complete).toHaveBeenCalledTimes(1)
  await expect(context.onCameraFrame().start()).rejects.toEqual({ errMsg: 'start:fail frame stream not supported' })
})

it('passes seconds to the page video, including fractional positions', () => {
  const video = { seek: jest.fn(), playbackRate: jest.fn(), fullScreen: jest.fn() }
  ;(getVideoLocator as jest.Mock).mockReturnValue(() => video)
  const ctx = createVideoContext('preview')
  for (const direction of [0, 90, -90] as const) {
    ctx.requestFullScreen({ direction })
    expect(video.fullScreen).toHaveBeenLastCalledWith(true, direction)
  }
  expect(() => ctx.requestFullScreen({ direction: 12 as any })).toThrow(/invalid direction/)
  ctx.exitFullScreen()
  expect(video.fullScreen).toHaveBeenLastCalledWith(false)
  ctx.seek(12.5)
  ctx.playbackRate(1.5)
  expect(video.seek).toHaveBeenCalledWith(12.5)
  expect(video.playbackRate).toHaveBeenCalledWith(1.5)
  expect(() => ctx.seek(NaN)).toThrow(/invalid position/)
})

it('camera video stops when the app loses its microphone grant and never delivers the late file', async () => {
  const key = '__DGZ_GLOBAL_CURRENT_MP_CLIENT__'
  const original = globalThis[key]
  let finish!: (value: { uri: string }) => void
  const record = new Promise(resolve => { finish = resolve })
  const view = { recordAsync: jest.fn(() => record), stopRecording: jest.fn(() => finish({ uri: 'discard.mp4' })) }
  const handle = { ready: jest.fn(async () => view) }
  ;(getCameraLocator as jest.Mock).mockReturnValue(() => handle)
  const listeners = new Map<string, (value: boolean) => void>()
  const access = { request: jest.fn(async () => {}), allowed: () => true,
    subscribe: (scope, listener) => {
      listeners.set(scope, listener)
      return () => listeners.delete(scope)
    } }
  globalThis[key] = { miniProgramPermissions: access }
  const timeoutCallback = jest.fn()
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const context = createCameraContext()
    await context.startRecord({ timeoutCallback })
    expect(access.request).toHaveBeenCalledWith('scope.record', 'CameraContext.startRecord')
    listeners.get('scope.record')!(false)
    await record
    await new Promise(resolve => setImmediate(resolve))
    expect(view.stopRecording).toHaveBeenCalledTimes(1)
    expect(timeoutCallback).not.toHaveBeenCalled()
    expect(listeners.size).toBe(0)
  } finally {
    log.mockRestore()
    globalThis[key] = original
  }
})

it('uses live player callbacks in order and keeps the page that created the context', async () => {
  const frame = { tempImagePath: 'tmp.jpg', width: '320', height: '180' }
  const player = { play: jest.fn(), snapshot: jest.fn(async () => frame), fullScreen: jest.fn() }
  const page = {}
  ;(getLivePlayerLocator as jest.Mock).mockReturnValue(() => player)
  ;(hasMediaWindow as jest.Mock).mockReturnValue(true)
  const ctx = createLivePlayerContext('player', page)
  expect(getLivePlayerLocator).toHaveBeenCalledWith('player', page)
  expect(checkIsPictureInPictureActive()).toBe(true)
  const order: string[] = []
  const done = new Promise<void>(resolve => {
    const result = ctx.play({
      success: e => order.push(e.errMsg),
      complete: () => { order.push('complete'); resolve() }
    })
    expect(result).toBeUndefined()
  })
  expect(player.play).toHaveBeenCalledTimes(1)
  await done
  expect(order).toEqual(['play:ok', 'complete'])
  ctx.requestFullScreen({ direction: -90 })
  expect(player.fullScreen).toHaveBeenCalledWith(true, -90)
  const snapshot = await new Promise(resolve => ctx.snapshot({ success: resolve }))
  expect(snapshot).toEqual({ ...frame, errMsg: 'snapshot:ok' })
  expect(player.snapshot).toHaveBeenCalledWith('raw')
})

it('reports missing players and unavailable live operations exactly once', async () => {
  ;(getLivePlayerLocator as jest.Mock).mockReturnValue(() => { throw Error('missing') })
  const ctx = createLivePlayerContext('absent')
  for (const [method, options, reason] of [
    ['pause', {}, 'missing'], ['snapshot', { quality: 'bad' }, 'invalid quality'],
    ['snapshot', { sourceType: 'view' }, 'unsupported sourceType'], ['startCasting', {}, 'not supported']
  ] as const) {
    const fail = jest.fn()
    const success = jest.fn()
    const error = await new Promise(resolve => ctx[method]({ ...options, fail, success, complete: resolve } as any))
    expect(error).toEqual({ errMsg: method + ':fail ' + reason })
    expect(success).not.toHaveBeenCalled()
    expect(fail).toHaveBeenCalledTimes(1)
    expect(fail).toHaveBeenCalledWith(error)
  }
})

it('creates the unique page publisher without an id and forwards callbacks exactly once', async () => {
  const command = jest.fn(async (name, value) => {
    if (name === 'setZoom' && value < 1) throw Error('invalid zoom')
    return name === 'getMaxZoom' ? { maxZoom: '6' } : {}
  })
  ;(getLivePusherLocator as jest.Mock).mockReturnValue(() => ({ command }))
  const ctx = createLivePusherContext()
  expect(getLivePusherLocator).toHaveBeenCalledWith()
  const success = jest.fn()
  const done = await new Promise(resolve => {
    expect(ctx.getMaxZoom({ success, complete: resolve })).toBeUndefined()
  })
  expect(done).toEqual({ errMsg: 'getMaxZoom:ok', maxZoom: '6' })
  expect(success).toHaveBeenCalledWith(done)
  const fail = jest.fn()
  await new Promise(resolve => ctx.setZoom({ zoom: 0, fail, complete: resolve }))
  expect(fail).toHaveBeenCalledTimes(1)
  expect(fail).toHaveBeenCalledWith({ errMsg: 'setZoom:fail invalid zoom' })
  const error = await new Promise(resolve => ctx.snapshot({ complete: resolve }))
  expect(error).toEqual({ errMsg: 'snapshot:fail not supported' })
  expect(command).toHaveBeenCalledTimes(2)
})
