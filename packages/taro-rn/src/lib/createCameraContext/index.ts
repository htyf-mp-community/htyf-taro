import { getCameraLocator } from '@htyf-mp/taro-runtime-rn'
import { Camera, type CameraView } from 'expo-camera'
import { deviceAccess, checkAccess } from '../../utils/deviceAccess'
import { invoke } from '../../utils/result'
import { files } from '../file'

type Handle = ReturnType<ReturnType<typeof getCameraLocator>>
type Video = { tempVideoPath: string, tempThumbPath: string }
type Recording = { view?: CameraView, result?: Promise<Video>, stopping?: boolean }
const recordings = new WeakMap<Handle, Recording>()
const qualities = { original: 1, high: 1, normal: 0.6, low: 0.3 }

export function createCameraContext (id?: string) {
  const locate = getCameraLocator(id)
  const access = deviceAccess()

  function takePhoto (opts: Taro.CameraContext.TakePhotoOption & { selfieMirror?: boolean } = {}) {
    return invoke('takePhoto', opts, async () => {
      const camera = locate()
      if (recordings.has(camera)) throw new Error('recording in progress')
      checkAccess(access, 'scope.camera')
      const view = await camera.ready('picture')
      checkAccess(access, 'scope.camera')
      const photo = await view.takePictureAsync({
        quality: qualities[opts.quality ?? 'normal'], mirror: opts.selfieMirror
      })
      checkAccess(access, 'scope.camera')
      if (!photo?.uri) throw new Error('no image returned')
      return { tempImagePath: files().importCapture(photo.uri).path }
    })
  }

  function setZoom (opts: Taro.CameraContext.SetZoomOption) {
    return invoke('setZoom', opts, () => {
      const zoom = locate().zoom(opts.zoom)
      return { zoom, setZoom: zoom }
    })
  }

  function startRecord (opts: Taro.CameraContext.StartRecordOption & { timeout?: number, selfieMirror?: boolean } = {}) {
    return invoke('startRecord', opts, async () => {
      const camera = locate()
      if (recordings.has(camera)) throw new Error('already recording')
      const maxDuration = opts.timeout ?? 30
      if (!Number.isFinite(maxDuration) || maxDuration <= 0 || maxDuration > 300) throw new Error('invalid timeout')
      const session: Recording = {}
      recordings.set(camera, session)
      let revoked = false
      function revoke (allowed: boolean) {
        if (allowed || revoked) return
        revoked = true
        if (session.view && !session.stopping) session.view.stopRecording()
      }
      let offCamera: (() => void) | undefined
      let offMic: (() => void) | undefined
      const cleanup = () => {
        offCamera?.()
        offMic?.()
        if (recordings.get(camera) === session) recordings.delete(camera)
      }
      const check = () => {
        if (revoked) throw new Error('auth deny')
        checkAccess(access, 'scope.camera')
        checkAccess(access, 'scope.record')
      }
      try {
        if (access) {
          checkAccess(access, 'scope.camera')
          await access.request('scope.record', 'CameraContext.startRecord')
          check()
          offCamera = access.subscribe('scope.camera', revoke)
          offMic = access.subscribe('scope.record', revoke)
        }
        if (!(await Camera.requestMicrophonePermissionsAsync()).granted) throw new Error('permission denied')
        check()
        const view = await camera.ready('video')
        check()
        if (locate() !== camera) throw new Error('camera changed')
        session.view = view
        const start = Date.now()
        const recording = view.recordAsync({ maxDuration, mirror: opts.selfieMirror })
        let started = false
        const result: Promise<Video> = recording.then(record => {
          check()
          if (!record?.uri) throw new Error('no video returned')
          const { path, size } = files().importCapture(record.uri)
          const video = { tempVideoPath: path, tempThumbPath: '' }
          if (!session.stopping) {
            opts.timeoutCallback?.({ ...video, height: '', width: '', size: String(size),
              duration: String((Date.now() - start) / 1000) })
          }
          return video
        }).finally(cleanup)
        session.result = result
        // Once startRecord has succeeded, a later failure belongs to the
        // mounted camera. Explicit stops report through stopRecord instead.
        void result.catch(() => {
          if (started && !session.stopping) camera.recordingInterrupted?.()
        }).catch(error => console.error('Camera interruption callback error', error))
        // Propagate an immediate native rejection without waiting for the whole video.
        await Promise.race([recording, Promise.resolve()])
        started = true
        return {}
      } catch (error) {
        cleanup()
        throw error
      }
    })
  }

  function stopRecord (opts: Taro.CameraContext.StopRecordOption = {}) {
    return invoke<Video>('stopRecord', opts, async () => {
      const session = recordings.get(locate())
      if (!session?.view || !session.result || session.stopping) throw new Error('not recording')
      session.stopping = true
      try { session.view.stopRecording() } catch (error) { session.stopping = false; throw error }
      return session.result
    })
  }

  function onCameraFrame () {
    // Expo CameraView has no raw-frame stream. Report that explicitly to callback callers.
    return {
      start: (opts: Taro.CameraFrameListener.StartOption = {}) =>
        invoke('start', opts, () => { throw new Error('frame stream not supported') }),
      stop: (opts: Taro.CameraFrameListener.StopOption = {}) => invoke('stop', opts, () => ({}))
    }
  }

  return { takePhoto, startRecord, stopRecord, setZoom, onCameraFrame } satisfies Taro.CameraContext
}
