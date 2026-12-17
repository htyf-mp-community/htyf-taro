import Taro from '@tarojs/taro'
import { environment } from '../../../platform/screen'

// Explicit bindings keep the public surface auditable. A method can exist while
// its host implementation is unavailable for this mini program.
export const platformMethods: Record<string, Function> = {
  checkIsSupportSoterAuthentication: Taro.checkIsSupportSoterAuthentication,
  checkIsSoterEnrolledInDevice: Taro.checkIsSoterEnrolledInDevice,
  startSoterAuthentication: Taro.startSoterAuthentication,
  createInferenceSession: Taro.createInferenceSession,
  getInferenceEnvInfo: Taro.getInferenceEnvInfo,
  createMediaAudioPlayer: Taro.createMediaAudioPlayer,
  createMediaContainer: Taro.createMediaContainer,
  createMediaRecorder: Taro.createMediaRecorder,
  createVideoDecoder: Taro.createVideoDecoder,
  createVKSession: Taro.createVKSession,
  isVKSupport: Taro.isVKSupport,
  initFaceDetect: Taro.initFaceDetect,
  faceDetect: Taro.faceDetect,
  stopFaceDetect: Taro.stopFaceDetect,
  getDeviceBenchmarkInfo: Taro.getDeviceBenchmarkInfo,
  getXrFrameSystem: Taro.getXrFrameSystem,
  getRenderer: Taro.getRenderer,
  preloadWebview: Taro.preloadWebview,
  saveFileToDisk: Taro.saveFileToDisk,
  setWifiList: Taro.setWifiList,
  setWindowSize: Taro.setWindowSize,
  startLocationUpdateBackground: Taro.startLocationUpdateBackground,
}

export function resolveMethod(name: string) {
  if (!Object.prototype.hasOwnProperty.call(platformMethods, name)) return
  const fn = platformMethods[name]
  if (typeof fn === 'function' && Taro.canIUse(name)) return { source: 'Taro', call: fn.bind(Taro) }
}

export function checkVision() {
  const method = resolveMethod('isVKSupport')
  if (!method) return { available: false, reason: '当前运行时没有 VisionKit 接口' }
  return { source: method.source, v1: method.call('v1'), v2: method.call('v2') }
}

export function renderer() {
  const method = resolveMethod('getRenderer')
  return { env: Taro.getEnv(), platform: environment.platform, renderer: method ? method.call() : environment.renderer }
}

export function benchmark() {
  const method = resolveMethod('getDeviceBenchmarkInfo')
  if (method) return callbacks('getDeviceBenchmarkInfo', method.call)
  const { model, system, abi, benchmarkLevel } = Taro.getDeviceInfo()
  return { source: 'Taro.getDeviceInfo', model, system, abi, benchmarkLevel, rated: benchmarkLevel > 0 }
}

// Handle callback-only and Promise-returning hosts. Never send an empty challenge,
// a location request or a Wi-Fi list to a production service from the demo.
const restrictions: Record<string, string> = {
  startSoterAuthentication: '未配置服务端 challenge',
  setWifiList: '没有系统 Wi-Fi 列表请求',
  startLocationUpdateBackground: '未启用后台定位演示',
  setWindowSize: '移动端不支持调整桌面窗口'
}
function callbacks(name: string, invoke?: Function, reason = '宿主服务不可用') {
  return new Promise((resolve, reject) => {
    let outcome: { event: 'success' | 'fail', value: unknown } | undefined
    let done = false
    const timer = setTimeout(() => finish('fail', '等待宿主响应超时'), 8000)
    function finish(event: 'success' | 'fail', value: unknown, completed = false) {
      if (done) return
      done = true
      clearTimeout(timer)
      if (event === 'fail') {
        const err = (value as { errMsg?: string })?.errMsg || String(value)
        reject(Error('fail · ' + err + (completed ? '\ncomplete' : '')))
      } else resolve({ success: value, complete: completed })
    }
    const opts = {
      ...(name === 'checkIsSoterEnrolledInDevice' ? { checkAuthMode: 'fingerPrint' } : {}),
      success(value: unknown) { outcome ??= { event: 'success', value } },
      fail(value: unknown) { outcome ??= { event: 'fail', value } },
      complete() { if (outcome) finish(outcome.event, outcome.value, true) }
    }
    if (!invoke) {
      opts.fail({ errMsg: name + ':fail ' + reason })
      opts.complete()
      return
    }
    try {
      const promise = invoke(opts)
      promise?.then?.((v: unknown) => finish('success', v), (e: unknown) => finish('fail', e))
    } catch (err) { finish('fail', err) }
  })
}

export function probeHost(name: string) {
  const method = resolveMethod(name)
  if (name === 'getXrFrameSystem') {
    if (!method || !method.call()) throw Error(name + ':fail 当前宿主没有 XRFrame 系统')
    return { source: method.source, available: true }
  }
  if (name === 'createVKSession') {
    if (!method) throw Error(name + ':fail 缺少 VisionKit 会话工厂')
    if (!resolveMethod('isVKSupport')?.call('v2')) throw Error(name + ':fail 当前宿主不支持 v2')
    Taro.createVKSession('v2').destroy()
    return 'v2 会话已创建并释放，未启动跟踪'
  }
  const reason = Object.prototype.hasOwnProperty.call(restrictions, name) && restrictions[name]
  if (reason) return callbacks(name, undefined, reason)
  if (name === 'checkIsSupportSoterAuthentication' || name === 'checkIsSoterEnrolledInDevice') {
    return callbacks(name, platformMethods[name]?.bind(Taro))
  }
  throw Error('没有可用的查询操作')
}
