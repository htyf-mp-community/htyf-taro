import type Taro from '@tarojs/taro'
import type { MiniProgramEvents } from '../types/overlay'
import { hostClient } from './utils/host'
import { invoke } from './utils/result'

type BatteryListener = (event: { isLowPowerModeEnabled: boolean }) => void
type MtuListener = (event: { deviceId: string, mtu: number }) => void
type HostMethods = Omit<typeof Taro, 'getRendererUserAgent' | 'onBLEMTUChange' | 'offBLEMTUChange' | 'setBLEMTU'> & MiniProgramEvents & {
  getRendererUserAgent (): Promise<string>
  onBatteryInfoChange (listener: BatteryListener): void
  offBatteryInfoChange (listener?: BatteryListener): void
  onBLEMTUChange (listener: MtuListener): void
  offBLEMTUChange (listener?: MtuListener): void
  setBLEMTU (options: { deviceId: string, mtu: number }): Promise<TaroGeneral.BluetoothError & { mtu: number }>
}

const platformFactories = new Set<string>([
  'createInferenceSession', 'createMediaAudioPlayer', 'createMediaContainer',
  'createMediaRecorder', 'createVideoDecoder', 'createVKSession',
  'isVKSupport', 'getXrFrameSystem', 'getRenderer',
])

const wechatCallbacks = new Set<string>([
  'getDeviceBenchmarkInfo', 'getInferenceEnvInfo', 'startLocationUpdateBackground',
  'requestCommonPayment', 'reserveChannelsLive', 'openStickerSetView',
  'openStickerIPView', 'openSingleStickerView', 'openHKOfflinePayView',
  'openOfficialAccountArticle', 'requestMerchantTransfer', 'requestPluginPayment',
  'requestVirtualPayment',
])

function hostMethod<K extends keyof HostMethods> (key: K): HostMethods[K] {
  return ((...args: unknown[]) => {
    const api = hostClient()?.taro as Partial<HostMethods> | undefined
    const method = api?.[key]
    if (typeof method === 'function') return Reflect.apply(method, api, args)
    if (platformFactories.has(key) || key === 'getUserCryptoManager' || key === 'createUDPSocket' || key === 'createTCPSocket' || key === 'createWorker' || key === 'preDownloadSubpackage' || key === 'getNFCAdapter' || key === 'getAppAuthorizeSetting' || key === 'getApiCategory' || key === 'postMessageToReferrerMiniProgram' ||
      key.endsWith('Sync') || key.startsWith('report') || key === 'createRewardedVideoAd' || key === 'createInterstitialAd' ||
      key === 'createWebAudioContext' || key === 'getBackgroundAudioManager' || key === 'getUpdateManager' || key === 'createCacheManager' ||
      key === 'getLogManager' || key === 'getRealtimeLogManager' || key.startsWith('on') || key.startsWith('off')) throw new Error(key + ':fail not supported')
    const failed = invoke(key, args[0] as Parameters<typeof invoke>[1], () => { throw new Error('not supported') })
    if (wechatCallbacks.has(key) || key === 'checkIsAddedToMyMiniProgram' || key === 'restartMiniProgram') {
      void failed.catch(() => {})
      return
    }
    return failed
  }) as HostMethods[K]
}

const rendererAgent = hostMethod('getRendererUserAgent')
export const getRendererUserAgent: typeof Taro.getRendererUserAgent = options =>
  invoke('getRendererUserAgent', options, async () => {
    const userAgent = await rendererAgent()
    if (typeof userAgent !== 'string' || !userAgent.trim()) throw Error('user agent unavailable')
    return { userAgent }
  })

// WeChat ecosystem services are supplied per application by the host.
export const checkIsSoterEnrolledInDevice = hostMethod('checkIsSoterEnrolledInDevice')
export const checkIsSupportSoterAuthentication = hostMethod('checkIsSupportSoterAuthentication')
export const createInferenceSession = hostMethod('createInferenceSession')
export const createMediaAudioPlayer = hostMethod('createMediaAudioPlayer')
export const createMediaContainer = hostMethod('createMediaContainer')
export const createMediaRecorder = hostMethod('createMediaRecorder')
export const createVKSession = hostMethod('createVKSession')
export const createVideoDecoder = hostMethod('createVideoDecoder')
export const faceDetect = hostMethod('faceDetect')
export const getDeviceBenchmarkInfo = hostMethod('getDeviceBenchmarkInfo')
export const getInferenceEnvInfo = hostMethod('getInferenceEnvInfo')
export const getRenderer = hostMethod('getRenderer')
export const getXrFrameSystem = hostMethod('getXrFrameSystem')
export const initFaceDetect = hostMethod('initFaceDetect')
export const isVKSupport = hostMethod('isVKSupport')
export const preloadWebview = hostMethod('preloadWebview')
export const saveFileToDisk = hostMethod('saveFileToDisk')
export const setWifiList = hostMethod('setWifiList')
export const setWindowSize = hostMethod('setWindowSize')
export const startLocationUpdateBackground = hostMethod('startLocationUpdateBackground')
export const startSoterAuthentication = hostMethod('startSoterAuthentication')
export const stopFaceDetect = hostMethod('stopFaceDetect')
export const addCard = hostMethod('addCard')
export const authPrivateMessage = hostMethod('authPrivateMessage')
export const authorizeForMiniProgram = hostMethod('authorizeForMiniProgram')
export const checkIsSupportFacialRecognition = hostMethod('checkIsSupportFacialRecognition')
export const chooseInvoice = hostMethod('chooseInvoice')
export const chooseMessageFile = hostMethod('chooseMessageFile')
export const faceVerifyForPay = hostMethod('faceVerifyForPay')
export const getChannelsLiveInfo = hostMethod('getChannelsLiveInfo')
export const getChannelsLiveNoticeInfo = hostMethod('getChannelsLiveNoticeInfo')
export const getChannelsShareKey = hostMethod('getChannelsShareKey')
export const getGroupEnterInfo = hostMethod('getGroupEnterInfo')
export const getShareInfo = hostMethod('getShareInfo')
export const getSkylineInfo = hostMethod('getSkylineInfo')
export const getSkylineInfoSync = hostMethod('getSkylineInfoSync')
export const getUserCryptoManager = hostMethod('getUserCryptoManager')
export const getWeRunData = hostMethod('getWeRunData')
export const openBusinessView = hostMethod('openBusinessView')
export const openCard = hostMethod('openCard')
export const openChannelsActivity = hostMethod('openChannelsActivity')
export const openChannelsEvent = hostMethod('openChannelsEvent')
export const openChannelsLive = hostMethod('openChannelsLive')
export const openChannelsUserProfile = hostMethod('openChannelsUserProfile')
export const openCustomerServiceChat = hostMethod('openCustomerServiceChat')
export const openHKOfflinePayView = hostMethod('openHKOfflinePayView')
export const openOfficialAccountArticle = hostMethod('openOfficialAccountArticle')
export const openSingleStickerView = hostMethod('openSingleStickerView')
export const openStickerIPView = hostMethod('openStickerIPView')
export const openStickerSetView = hostMethod('openStickerSetView')
export const pluginLogin = hostMethod('pluginLogin')
export const preloadSkylineView = hostMethod('preloadSkylineView')
export const requestCommonPayment = hostMethod('requestCommonPayment')
export const requestMerchantTransfer = hostMethod('requestMerchantTransfer')
export const requestOrderPayment = hostMethod('requestOrderPayment')
export const requestPayment = hostMethod('requestPayment')
export const requestPluginPayment = hostMethod('requestPluginPayment')
export const requestVirtualPayment = hostMethod('requestVirtualPayment')
export const reserveChannelsLive = hostMethod('reserveChannelsLive')
export const setTopBarText = hostMethod('setTopBarText')
export const shareToWeRun = hostMethod('shareToWeRun')
export const showRedPackage = hostMethod('showRedPackage')
export const startFacialRecognitionVerify = hostMethod('startFacialRecognitionVerify')
export const startFacialRecognitionVerifyAndUploadVideo = hostMethod('startFacialRecognitionVerifyAndUploadVideo')
export const updateWeChatApp = hostMethod('updateWeChatApp')

export const getAccountInfoSync = hostMethod('getAccountInfoSync')
export const getUpdateManager = hostMethod('getUpdateManager')
export const getLogManager = hostMethod('getLogManager')
export const getRealtimeLogManager = hostMethod('getRealtimeLogManager')
export const setEnableDebug = hostMethod('setEnableDebug')
export const reportEvent = hostMethod('reportEvent')
export const reportAnalytics = hostMethod('reportAnalytics')
export const reportMonitor = hostMethod('reportMonitor')
export const reportPerformance = hostMethod('reportPerformance')
export const setBackgroundFetchToken = hostMethod('setBackgroundFetchToken')
export const getBackgroundFetchToken = hostMethod('getBackgroundFetchToken')
export const getBackgroundFetchData = hostMethod('getBackgroundFetchData')
export const onBackgroundFetchData = hostMethod('onBackgroundFetchData')
export const createUDPSocket = hostMethod('createUDPSocket')
export const createTCPSocket = hostMethod('createTCPSocket')
export const createCacheManager = hostMethod('createCacheManager')
export const requestDeviceVoIP = hostMethod('requestDeviceVoIP')
export const getDeviceVoIPList = hostMethod('getDeviceVoIPList')
export const joinVoIPChat = hostMethod('joinVoIPChat')
export const setEnable1v1Chat = hostMethod('setEnable1v1Chat')
export const join1v1Chat = hostMethod('join1v1Chat')
export const exitVoIPChat = hostMethod('exitVoIPChat')
export const updateVoIPChatMuteConfig = hostMethod('updateVoIPChatMuteConfig')
export const subscribeVoIPVideoMembers = hostMethod('subscribeVoIPVideoMembers')
export const onVoIPChatInterrupted = hostMethod('onVoIPChatInterrupted')
export const offVoIPChatInterrupted = hostMethod('offVoIPChatInterrupted')
export const onVoIPChatMembersChanged = hostMethod('onVoIPChatMembersChanged')
export const offVoIPChatMembersChanged = hostMethod('offVoIPChatMembersChanged')
export const onVoIPChatSpeakersChanged = hostMethod('onVoIPChatSpeakersChanged')
export const offVoIPChatSpeakersChanged = hostMethod('offVoIPChatSpeakersChanged')
export const onVoIPChatStateChanged = hostMethod('onVoIPChatStateChanged')
export const offVoIPChatStateChanged = hostMethod('offVoIPChatStateChanged')
export const onVoIPVideoMembersChanged = hostMethod('onVoIPVideoMembersChanged')
export const offVoIPVideoMembersChanged = hostMethod('offVoIPVideoMembersChanged')
export const requestSubscribeMessage = hostMethod('requestSubscribeMessage')
export const requestSubscribeDeviceMessage = hostMethod('requestSubscribeDeviceMessage')
export const getUserInfo = hostMethod('getUserInfo')
export const getUserProfile = hostMethod('getUserProfile')
export const login = hostMethod('login')
export const checkSession = hostMethod('checkSession')
export const getCommonConfig = hostMethod('getCommonConfig')
export const getExptInfoSync = hostMethod('getExptInfoSync')
export const createRewardedVideoAd = hostMethod('createRewardedVideoAd')
export const createInterstitialAd = hostMethod('createInterstitialAd')
export const getExtConfigSync = hostMethod('getExtConfigSync')
export const getExtConfig = hostMethod('getExtConfig')
export const onBluetoothDeviceFound = hostMethod('onBluetoothDeviceFound')
export const offBluetoothDeviceFound = hostMethod('offBluetoothDeviceFound')
export const onBluetoothAdapterStateChange = hostMethod('onBluetoothAdapterStateChange')
export const offBluetoothAdapterStateChange = hostMethod('offBluetoothAdapterStateChange')
export const onBLEConnectionStateChange = hostMethod('onBLEConnectionStateChange')
export const offBLEConnectionStateChange = hostMethod('offBLEConnectionStateChange')
export const onBLECharacteristicValueChange = hostMethod('onBLECharacteristicValueChange')
export const offBLECharacteristicValueChange = hostMethod('offBLECharacteristicValueChange')
export const createWorker = hostMethod('createWorker')
export const preDownloadSubpackage = hostMethod('preDownloadSubpackage')

export const getHCEState = hostMethod('getHCEState')
export const startHCE = hostMethod('startHCE')
export const stopHCE = hostMethod('stopHCE')
export const sendHCEMessage = hostMethod('sendHCEMessage')
export const onHCEMessage = hostMethod('onHCEMessage')
export const offHCEMessage = hostMethod('offHCEMessage')

const readNfcAdapter = hostMethod('getNFCAdapter')
const nfcAdapters = new WeakMap<Taro.NFCAdapter, Taro.NFCAdapter>()

// Preserve the native adapter's identity and listener functions. Only the
// callback-based async operations need a Promise on the Taro surface.
function nfcObject<T extends object> (raw: T, operations: string[]): T {
  const result = { ...raw }
  for (const name of operations) {
    const fn = Reflect.get(raw, name)
    if (typeof fn !== 'function') continue
    Object.assign(result, {
      [name]: (opts?: { success?: (value: unknown) => void, fail?: (error: unknown) => void }) => {
        const pending = new Promise((resolve, reject) => {
          Reflect.apply(fn, raw, [{
            ...opts,
            success (value: unknown) { resolve(value); opts?.success?.(value) },
            fail (error: unknown) { reject(error); opts?.fail?.(error) }
          }])
        })
        if (opts) void pending.catch(() => {})
        return pending
      }
    })
  }
  return result
}

export const getNFCAdapter: typeof Taro.getNFCAdapter = () => {
  const raw = readNfcAdapter()
  const cached = nfcAdapters.get(raw)
  if (cached) return cached
  const adapter = nfcObject(raw, ['startDiscovery', 'stopDiscovery'])
  for (const kind of Object.values(raw.tech)) {
    const name = 'get' + kind
    const get = Reflect.get(raw, name)
    if (typeof get !== 'function') continue
    let reader: object | undefined
    Object.assign(adapter, {
      [name]: () => (reader ??= nfcObject(Reflect.apply(get, raw, []) as object, [
        'connect', 'close', 'isConnected', 'setTimeout', 'writeNdefMessage', 'transceive',
        'getMaxTransceiveLength', 'getHistoricalBytes', 'getAtqa', 'getSak'
      ]))
    })
  }
  nfcAdapters.set(raw, adapter)
  return adapter
}

export const openBluetoothAdapter = hostMethod('openBluetoothAdapter')
export const closeBluetoothAdapter = hostMethod('closeBluetoothAdapter')
export const getBluetoothAdapterState = hostMethod('getBluetoothAdapterState')
export const startBluetoothDevicesDiscovery = hostMethod('startBluetoothDevicesDiscovery')
export const stopBluetoothDevicesDiscovery = hostMethod('stopBluetoothDevicesDiscovery')
export const getBluetoothDevices = hostMethod('getBluetoothDevices')
export const getConnectedBluetoothDevices = hostMethod('getConnectedBluetoothDevices')
export const onBLEPeripheralConnectionStateChanged = hostMethod('onBLEPeripheralConnectionStateChanged')
export const offBLEPeripheralConnectionStateChanged = hostMethod('offBLEPeripheralConnectionStateChanged')
const openServer = hostMethod('createBLEPeripheralServer')
type PeripheralOptions = {
  success?: (data: TaroGeneral.BluetoothError) => void
  fail?: (data: TaroGeneral.BluetoothError) => void
  complete?: (data: TaroGeneral.BluetoothError) => void
}

// WeChat's server methods take callbacks. Preserve the numeric Bluetooth error
// and deliver complete exactly once even if a user callback throws.
function peripheralResult<T extends TaroGeneral.BluetoothError> (promise: Promise<T>, opts?: {
  success?: (value: T) => void, fail?: (error: TaroGeneral.BluetoothError) => void,
  complete?: (result: TaroGeneral.BluetoothError) => void
}) {
  if (opts) void promise.then(
    result => { try { opts.success?.(result) } finally { opts.complete?.(result) } },
    error => { try { opts.fail?.(error) } finally { opts.complete?.(error) } }
  ).catch(error => console.error('BLEPeripheralServer callback error', error))
  return promise
}

export const createBLEPeripheralServer: typeof Taro.createBLEPeripheralServer = options =>
  peripheralResult(openServer({}).then(result => {
    const server = result.server
    function operation (name: keyof Taro.BLEPeripheralServer) {
      return (opts?: PeripheralOptions) => peripheralResult(new Promise<TaroGeneral.BluetoothError>((resolve, reject) => {
        Reflect.apply(server[name], server, [{ ...opts, success: resolve, fail: reject, complete: undefined }])
      }), opts)
    }
    return { ...result, server: {
      ...server,
      addService: operation('addService'), removeService: operation('removeService'),
      startAdvertising: operation('startAdvertising'), stopAdvertising: operation('stopAdvertising'),
      writeCharacteristicValue: operation('writeCharacteristicValue'), close: operation('close')
    } }
  }), options)

export const createBLEConnection = hostMethod('createBLEConnection')
export const closeBLEConnection = hostMethod('closeBLEConnection')
export const getBLEDeviceServices = hostMethod('getBLEDeviceServices')
export const getBLEDeviceCharacteristics = hostMethod('getBLEDeviceCharacteristics')
export const getBLEDeviceRSSI = hostMethod('getBLEDeviceRSSI')
export const isBluetoothDevicePaired = hostMethod('isBluetoothDevicePaired')
export const makeBluetoothPair = hostMethod('makeBluetoothPair')
export const getBLEMTU = hostMethod('getBLEMTU')
export const onBatteryInfoChange = hostMethod('onBatteryInfoChange')
export const onUserCaptureScreen = hostMethod('onUserCaptureScreen')
export const offUserCaptureScreen = hostMethod('offUserCaptureScreen')
export const onScreenRecordingStateChanged = hostMethod('onScreenRecordingStateChanged')
export const offScreenRecordingStateChanged = hostMethod('offScreenRecordingStateChanged')
export const getScreenRecordingState = hostMethod('getScreenRecordingState')
export const onMenuButtonBoundingClientRectWeightChange = hostMethod('onMenuButtonBoundingClientRectWeightChange')
export const offMenuButtonBoundingClientRectWeightChange = hostMethod('offMenuButtonBoundingClientRectWeightChange')
export const onNetworkWeakChange = hostMethod('onNetworkWeakChange')
export const offNetworkWeakChange = hostMethod('offNetworkWeakChange')
export const startLocalServiceDiscovery = hostMethod('startLocalServiceDiscovery')
export const stopLocalServiceDiscovery = hostMethod('stopLocalServiceDiscovery')
export const onLocalServiceFound = hostMethod('onLocalServiceFound')
export const offLocalServiceFound = hostMethod('offLocalServiceFound')
export const onLocalServiceLost = hostMethod('onLocalServiceLost')
export const offLocalServiceLost = hostMethod('offLocalServiceLost')
export const onLocalServiceResolveFail = hostMethod('onLocalServiceResolveFail')
export const offLocalServiceResolveFail = hostMethod('offLocalServiceResolveFail')
export const onLocalServiceDiscoveryStop = hostMethod('onLocalServiceDiscoveryStop')
export const offLocalServiceDiscoveryStop = hostMethod('offLocalServiceDiscoveryStop')
export const startBeaconDiscovery = hostMethod('startBeaconDiscovery')
export const stopBeaconDiscovery = hostMethod('stopBeaconDiscovery')
export const onBeaconServiceChange = hostMethod('onBeaconServiceChange')
export const offBeaconServiceChange = hostMethod('offBeaconServiceChange')

// Convert only at the Taro boundary. The wx SDK and native events use numbers.
function taroBeacons<T extends { beacons: Taro.IBeaconInfo[] }> (value: T) {
  return { ...value, beacons: value.beacons.map(row => ({ ...row, major: String(row.major), minor: String(row.minor) })) }
}
const readBeacons = hostMethod('getBeacons')
export const getBeacons: typeof Taro.getBeacons = options => {
  const result = readBeacons().then(taroBeacons)
  if (options) void result.then(
    value => { try { options.success?.(value) } finally { options.complete?.(value) } },
    error => { try { options.fail?.(error) } finally { options.complete?.(error) } }
  ).catch(error => console.error('getBeacons callback error', error))
  return result
}
const beaconListeners = new WeakMap<Taro.onBeaconUpdate.Callback, Taro.onBeaconUpdate.Callback>()
const listenBeacons = hostMethod('onBeaconUpdate')
const unlistenBeacons = hostMethod('offBeaconUpdate')
export const onBeaconUpdate: typeof Taro.onBeaconUpdate = listener => {
  let wrapped = beaconListeners.get(listener)
  if (!wrapped) {
    wrapped = data => listener(taroBeacons(data))
    beaconListeners.set(listener, wrapped)
  }
  listenBeacons(wrapped)
}
export const offBeaconUpdate = (listener?: Taro.onBeaconUpdate.Callback) => {
  if (listener === undefined) return unlistenBeacons()
  const wrapped = beaconListeners.get(listener)
  if (wrapped) unlistenBeacons(wrapped)
}

export const startWifi = hostMethod('startWifi')
export const stopWifi = hostMethod('stopWifi')
export const getConnectedWifi = hostMethod('getConnectedWifi')
export const connectWifi = hostMethod('connectWifi')
export const getWifiList = hostMethod('getWifiList')
export const onGetWifiList = hostMethod('onGetWifiList')
export const offGetWifiList = hostMethod('offGetWifiList')
export const onWifiConnected = hostMethod('onWifiConnected')
export const offWifiConnected = hostMethod('offWifiConnected')
export const onWifiConnectedWithPartialInfo = hostMethod('onWifiConnectedWithPartialInfo')
export const offWifiConnectedWithPartialInfo = hostMethod('offWifiConnectedWithPartialInfo')
export const checkIsAddedToMyMiniProgram = hostMethod('checkIsAddedToMyMiniProgram')
export const addFileToFavorites = hostMethod('addFileToFavorites')
export const addVideoToFavorites = hostMethod('addVideoToFavorites')
export const shareFileMessage = hostMethod('shareFileMessage')
export const compressVideo = hostMethod('compressVideo')
export const chooseAddress = hostMethod('chooseAddress')
export const chooseInvoiceTitle = hostMethod('chooseInvoiceTitle')
export const chooseLicensePlate = hostMethod('chooseLicensePlate')
export const openVideoEditor = hostMethod('openVideoEditor')
export const shareVideoMessage = hostMethod('shareVideoMessage')
export const showShareImageMenu = hostMethod('showShareImageMenu')
export const showShareMenu = hostMethod('showShareMenu')
export const hideShareMenu = hostMethod('hideShareMenu')
export const updateShareMenu = hostMethod('updateShareMenu')
export const onCopyUrl = hostMethod('onCopyUrl')
export const offCopyUrl = hostMethod('offCopyUrl')
export const getPrivacySetting = hostMethod('getPrivacySetting')
export const openPrivacyContract = hostMethod('openPrivacyContract')
export const requirePrivacyAuthorize = hostMethod('requirePrivacyAuthorize')
export const onNeedPrivacyAuthorization = hostMethod('onNeedPrivacyAuthorization')
export const getAppAuthorizeSetting = hostMethod('getAppAuthorizeSetting')
export const chooseContact = hostMethod('chooseContact')
export const addPhoneContact = hostMethod('addPhoneContact')
export const addPhoneCalendar = hostMethod('addPhoneCalendar')
export const addPhoneRepeatCalendar = hostMethod('addPhoneRepeatCalendar')
export const setVisualEffectOnCapture = hostMethod('setVisualEffectOnCapture')
export const offBatteryInfoChange = hostMethod('offBatteryInfoChange')

// Taro 4.3.3 declares strings for set and change, numbers for get. wx uses numbers throughout.
const requestMtu = hostMethod('setBLEMTU')
const listenMtu = hostMethod('onBLEMTUChange')
const removeMtu = hostMethod('offBLEMTUChange')
const mtuListeners = new WeakMap<Taro.onBLEMTUChange.Callback, MtuListener>()
export const setBLEMTU: typeof Taro.setBLEMTU = options => {
  const task = requestMtu({ deviceId: options?.deviceId, mtu: options?.mtu }).then(
    result => ({ ...result, mtu: String(result.mtu) }),
    error => { throw error?.mtu === undefined ? error : { ...error, mtu: String(error.mtu) } }
  )
  void task.then(
    result => { try { options?.success?.(result) } finally { options?.complete?.(result) } },
    error => { try { options?.fail?.(error) } finally { options?.complete?.(error) } }
  ).catch(error => console.error('setBLEMTU callback error', error))
  return task
}
export const onBLEMTUChange: typeof Taro.onBLEMTUChange = callback => {
  let listener = mtuListeners.get(callback)
  if (!listener) {
    listener = ({ deviceId, mtu }) => callback({ deviceId, mtu: String(mtu) })
    mtuListeners.set(callback, listener)
  }
  listenMtu(listener)
}
export const offBLEMTUChange: typeof Taro.offBLEMTUChange = callback => {
  if (callback === undefined) return removeMtu()
  const listener = mtuListeners.get(callback)
  if (listener) removeMtu(listener)
}
export const readBLECharacteristicValue = hostMethod('readBLECharacteristicValue')
export const writeBLECharacteristicValue = hostMethod('writeBLECharacteristicValue')
export const notifyBLECharacteristicValueChange = hostMethod('notifyBLECharacteristicValueChange')
export const onThemeChange = hostMethod('onThemeChange')
export const offThemeChange = hostMethod('offThemeChange')
export const onMemoryWarning = hostMethod('onMemoryWarning')
export const offMemoryWarning = hostMethod('offMemoryWarning')
export const getLocalIPAddress = hostMethod('getLocalIPAddress')
export const getRandomValues = hostMethod('getRandomValues')
export const exitMiniProgram = hostMethod('exitMiniProgram')
export const restartMiniProgram = hostMethod('restartMiniProgram')
export const navigateToMiniProgram = hostMethod('navigateToMiniProgram')
export const navigateBackMiniProgram = hostMethod('navigateBackMiniProgram')
export const openEmbeddedMiniProgram = hostMethod('openEmbeddedMiniProgram')
export const postMessageToReferrerMiniProgram = hostMethod('postMessageToReferrerMiniProgram')
export const getApiCategory = hostMethod('getApiCategory')
export const onApiCategoryChange = hostMethod('onApiCategoryChange')
export const offApiCategoryChange = hostMethod('offApiCategoryChange')
export const onEmbeddedMiniProgramHeightChange = hostMethod('onEmbeddedMiniProgramHeightChange')
export const offEmbeddedMiniProgramHeightChange = hostMethod('offEmbeddedMiniProgramHeightChange')

export const getBackgroundAudioManager = hostMethod('getBackgroundAudioManager')
export const onBackgroundAudioPlay = hostMethod('onBackgroundAudioPlay')
export const onBackgroundAudioPause = hostMethod('onBackgroundAudioPause')
export const onBackgroundAudioStop = hostMethod('onBackgroundAudioStop')
export const playBackgroundAudio = hostMethod('playBackgroundAudio')
export const pauseBackgroundAudio = hostMethod('pauseBackgroundAudio')
export const stopBackgroundAudio = hostMethod('stopBackgroundAudio')
export const seekBackgroundAudio = hostMethod('seekBackgroundAudio')
export const getBackgroundAudioPlayerState = hostMethod('getBackgroundAudioPlayerState')
export const createWebAudioContext = hostMethod('createWebAudioContext')
export const onAudioInterruptionBegin = hostMethod('onAudioInterruptionBegin')
export const offAudioInterruptionBegin = hostMethod('offAudioInterruptionBegin')
export const onAudioInterruptionEnd = hostMethod('onAudioInterruptionEnd')
export const offAudioInterruptionEnd = hostMethod('offAudioInterruptionEnd')
