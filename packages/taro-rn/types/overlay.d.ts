import '@tarojs/taro'

export type ApiCategory = 'default' | 'embedded' | 'nativeFunctionalized' | 'browseOnly'
type CategoryListener = (event: { apiCategory: ApiCategory }) => void
type HeightListener = (event: { height: number, initialHeight: number }) => void
export interface MiniProgramEvents {
  getApiCategory(): ApiCategory
  onApiCategoryChange(fn: CategoryListener): void
  offApiCategoryChange(fn?: CategoryListener): void
  onEmbeddedMiniProgramHeightChange(fn: HeightListener): void
  offEmbeddedMiniProgramHeightChange(fn?: HeightListener): void
  postMessageToReferrerMiniProgram(options: { extraData?: Record<string, unknown> }): void
}

export type BatteryListener = (event: { isLowPowerModeEnabled: boolean }) => void
type Kind = 'navigation' | 'render' | 'script'
export type ObserveOption = { type: Kind, entryTypes?: never } | { entryTypes: Kind[], type?: never }
export interface BatteryEvents {
  onBatteryInfoChange(callback: BatteryListener): void
  offBatteryInfoChange(callback?: BatteryListener): void
}
export interface RealtimeLogState {
  getCurrentState(): { logCount: number, maxLogCount: number, size: number, maxSize: number }
}

type WeChatOptions<S = {}, F = {}> = {
  success?: (data: S & { errMsg: string }) => void
  fail?: (error: F & { errMsg: string }) => void
  complete?: (result: { errMsg: string }) => void
}

export interface MiniProgramPlatform {
  /** WeChat-only entries. The XR engine belongs to the host, not the RN renderer. */
  getDeviceBenchmarkInfo(options?: WeChatOptions<{ benchmarkLevel: number, modelLevel: number }>): void
  getXrFrameSystem(): object
}

declare module '@tarojs/taro' {
  // The upstream declarations omit the asynchronous container results.
  interface MediaContainer {
    extractDataSource(option: {source: string}): Promise<MediaTrack[]>
    export(): Promise<{ tempFilePath: string }>
  }
  interface TaroStatic extends MiniProgramPlatform {
    openHKOfflinePayView(options: WeChatOptions & {
      nonceStr: string, package: string, paySign: string, timeStamp: string, signType?: 'SHA1'
    }): void
    openOfficialAccountArticle(options: WeChatOptions<{ cancel: boolean, confirm: boolean }, { errCode: number }> & {
      url: string
    }): void
    requestMerchantTransfer(options: WeChatOptions & {
      mchId: string, package: string, appId?: string, openId?: string, subAppId?: string, subMchId?: string
    }): void
    requestPluginPayment(options: WeChatOptions & {
      fee: number, paymentArgs: Record<string, unknown>, version: 'develop' | 'trial' | 'release', currencyType?: string
    }): void
    requestVirtualPayment(options: WeChatOptions<{}, { errCode: number }> & {
      mode: 'short_series_goods' | 'short_series_coin'
      paySig: string
      signature: string
      signData: {
        attach: string, buyQuantity: number, currencyType: 'CNY', offerId: string,
        outTradeNo: string, env?: number, goodsPrice?: number, productId?: string
      }
    }): void
  }
  namespace UDPSocket.send {
    interface Option {
      setBroadcast?: boolean
    }
  }
  namespace UDPSocket.onMessage {
    interface RemoteInfo {
      size: number
    }
  }
  interface UDPSocket {
    bind(port?: number): number
    write(options: UDPSocket.send.Option): void
    offListening(listener?: UDPSocket.onListening.Callback): void
    offMessage(listener?: UDPSocket.onMessage.Callback): void
    offError(listener?: UDPSocket.onError.Callback): void
    offClose(listener?: UDPSocket.onClose.Callback): void
  }
  namespace TCPSocket.connect {
    interface Option {
      timeout?: number
      enableHttpDNS?: boolean
      httpDNSServiceId?: string
    }
  }
  interface TCPSocket {
    bindWifi(options: { BSSID: string }): void
    onBindWifi(listener: () => void): void
    offBindWifi(listener?: () => void): void
    offConnect(listener?: TCPSocket.onConnect.Callback): void
    offMessage(listener?: TCPSocket.onMessage.Callback): void
    offError(listener?: TCPSocket.onError.Callback): void
    offClose(listener?: TCPSocket.onClose.Callback): void
  }
  interface TaroStatic {
    // Taro 4.3.3 accidentally requires the Alipay-only entityIds in a WeChat request.
    requestSubscribeMessage(option: Omit<requestSubscribeMessage.BaseOption, 'entityIds' | 'thirdTypeAppId'>): Promise<requestSubscribeMessage.SuccessCallbackResult>
    requestSubscribeDeviceMessage(option: requestSubscribeDeviceMessage.Option): Promise<requestSubscribeDeviceMessage.SuccessCallbackResult>
    join1v1Chat(option: Omit<join1v1Chat.Option, 'success' | 'fail' | 'complete'> & {
      success?(result: join1v1Chat.SuccessCallbackResult): void
      fail?(result: join1v1Chat.FailCallbackResult): void
      complete?(result: join1v1Chat.Promised): void
    }): Promise<join1v1Chat.SuccessCallbackResult>
    joinVoIPChat(option: Omit<joinVoIPChat.Option, 'roomType'> & { roomType?: 'voice' | 'video' }): Promise<joinVoIPChat.SuccessCallbackResult>
    exitVoIPChat(option?: exitVoIPChat.Option): Promise<TaroGeneral.CallbackResult>
    offVoIPChatInterrupted(listener?: onVoIPChatInterrupted.Callback): void
    offVoIPChatMembersChanged(listener?: onVoIPChatMembersChanged.Callback): void
    offVoIPChatSpeakersChanged(listener?: onVoIPChatSpeakersChanged.Callback): void
    offVoIPChatStateChanged(listener?: onVoIPChatStateChanged.Callback): void
    offVoIPVideoMembersChanged(listener?: onVoIPVideoMembersChanged.Callback): void
  }
  namespace openVideoEditor {
    interface Option {
      /** HTYF RN accepts decimal seconds for the optional WeChat limits. */
      minDuration?: string
      maxDuration?: string
    }
  }
  interface TaroStatic {
    createWorker(scriptPath: string, options?: { useExperimentalWorker?: boolean }): Worker
    preDownloadSubpackage(options: {
      packageType: 'workers'
      success?(result: { errMsg: string }): void
      fail?(result: { errMsg: string }): void
      complete?(result: { errMsg: string }): void
    }): PreDownloadSubpackageTask
  }
  interface PreDownloadSubpackageTask {
    onProgressUpdate(listener: (event: {
      progress: number
      totalBytesWritten: number
      totalBytesExpectedToWrite: number
    }) => void): void
  }
  interface TaroStatic {
    offHCEMessage(listener?: onHCEMessage.Callback): void
  }
  interface NFCAdapter {
    readonly tech: Readonly<{
      isoDep: 'IsoDep', mifareClassic: 'MifareClassic', mifareUltralight: 'MifareUltralight',
      ndef: 'Ndef', nfcA: 'NfcA', nfcB: 'NfcB', nfcF: 'NfcF', nfcV: 'NfcV'
    }>
    getNfcF(): NfcF
  }
  interface Ndef {
    offNdefMessage(listener?: Ndef.onNdefMessage.Callback): void
  }
  interface BLEPeripheralServer {
    close(option?: BLEPeripheralServer.close.Option): Promise<TaroGeneral.BluetoothError>
    stopAdvertising(option?: BLEPeripheralServer.stopAdvertising.Option): Promise<TaroGeneral.BluetoothError>
  }
  interface TaroStatic {
    createBLEPeripheralServer(option?: createBLEPeripheralServer.Option): Promise<createBLEPeripheralServer.SuccessCallbackResult>
  }
  interface LazyLoadErrorResult {
    type: 'subpackage'
    subpackage: string[]
    errMsg: 'loadSubpackage: timeout' | 'loadSubpackage: fail'
  }
  interface TaroStatic {
    offBeaconUpdate(listener?: onBeaconUpdate.Callback): void
    offBeaconServiceChange(listener?: onBeaconServiceChange.Callback): void
    onLazyLoadError(listener: (result: LazyLoadErrorResult) => void, timeout?: number): void
    offLazyLoadError(listener?: (result: LazyLoadErrorResult) => void): void
  }
  interface PageInstance { exitState?: Record<string, unknown> }
  namespace CacheManager {
    interface RequestRule extends Partial<RuleObject> { url: string | RegExp }
    interface RequestEvent {
      url: string
      method: string
      data?: unknown
      request(): Promise<request.SuccessCallbackResult>
    }
  }
  interface CacheManager {
    addRule(rule: string | RegExp | CacheManager.RequestRule | { rule: string | RegExp | CacheManager.RequestRule }): string
    addRules(rules: Array<string | RegExp | CacheManager.RequestRule> | { rules: Array<string | RegExp | CacheManager.RequestRule> }): string[]
    match(evt: CacheManager.RequestEvent | { evt: CacheManager.RequestEvent }): CacheManager.MatchResult | undefined
    on(event: 'request', handler: (evt: CacheManager.RequestEvent) => unknown): void
  }
  namespace request { interface SuccessCallbackResult<T = any> { fromCache?: boolean } }
  namespace getSetting { interface SuccessCallbackResult { fromCache?: boolean } }
  namespace login { interface SuccessCallbackResult { fromCache?: boolean } }
  interface TaroStatic {
    createCacheManager(options?: createCacheManager.Option): CacheManager
    checkSession(options?: checkSession.Option): Promise<TaroGeneral.CallbackResult & { fromCache?: boolean }>
  }
  namespace startLocalServiceDiscovery {
    interface Option { serviceType: string }
  }
  interface TaroStatic {
    getBackgroundFetchToken(options?: getBackgroundFetchToken.Option): Promise<getBackgroundFetchToken.SuccessCallbackResult>
    restartMiniProgram(options: {
      path: string
      success?(result: { errMsg: string }): void
      fail?(error: { errMsg: string }): void
      complete?(result: { errMsg: string }): void
    }): void
    onMenuButtonBoundingClientRectWeightChange(listener: (rect: getMenuButtonBoundingClientRect.Rect) => void): void
    offMenuButtonBoundingClientRectWeightChange(listener?: (rect: getMenuButtonBoundingClientRect.Rect) => void): void
    compressVideo(options: Pick<compressVideo.Option, 'src'> & Partial<compressVideo.Option>): Promise<compressVideo.SuccessCallbackResult>
    startLocalServiceDiscovery(options: startLocalServiceDiscovery.Option): Promise<TaroGeneral.CallbackResult>
    stopLocalServiceDiscovery(options?: stopLocalServiceDiscovery.Option): Promise<TaroGeneral.CallbackResult>
    offLocalServiceFound(listener?: onLocalServiceFound.Callback): void
    offLocalServiceLost(listener?: onLocalServiceLost.Callback): void
    offLocalServiceResolveFail(listener?: onLocalServiceResolveFail.Callback): void
    offLocalServiceDiscoveryStop(listener?: onLocalServiceDiscoveryStop.Callback): void
  }
  interface LivePusherContext {
    getMaxZoom(options?: {
      success?: (result: { maxZoom: string, errMsg: string }) => void
      fail?: (error: { errMsg: string }) => void
      complete?: (result: { errMsg: string }) => void
    }): void
    setZoom(options: LivePusherContext.StartOption & { zoom: number }): void
  }
  namespace LivePlayerContext {
    interface SnapshotOption {
      sourceType?: 'stream' | 'view'
      quality?: 'raw' | 'compressed'
    }
  }
  interface AuthSetting {
    'scope.userFuzzyLocation'?: boolean
    'scope.addPhoneContact'?: boolean
    'scope.addPhoneCalendar'?: boolean
  }
  namespace navigateToMiniProgram {
    interface Option { noRelaunchIfPathUnchanged?: boolean }
  }
  interface TaroStatic extends MiniProgramEvents {
    chooseContact(): Promise<chooseContact.SuccessCallbackResult>
    addPhoneCalendar(options: Omit<addPhoneCalendar.Option, 'endTime'> & { endTime?: string | number }): Promise<TaroGeneral.CallbackResult>
    addPhoneRepeatCalendar(options: Omit<addPhoneRepeatCalendar.Option, 'endTime'> & { endTime?: string | number }): Promise<TaroGeneral.CallbackResult>
    offUserCaptureScreen(): void
    onScreenRecordingStateChanged(listener: (result: { state: 'start' | 'stop' }) => void): void
    offScreenRecordingStateChanged(listener: (result: { state: 'start' | 'stop' }) => void): void
    navigateBackMiniProgram(): ReturnType<TaroStatic['exitMiniProgram']>
  }
  interface RewardedVideoAd {
    offLoad(): void
    offError(): void
    offClose(): void
  }
  interface InterstitialAd {
    offLoad(): void
    offError(): void
    offClose(): void
  }
  interface TaroStatic {
    reportEvent(eventId: string): void
  }
  interface RealtimeLogManager extends RealtimeLogState {}
  interface PerformanceObserver {
    observe(option: ObserveOption): void
  }
  interface EntryList {
    getEntriesByName(name: string): PerformanceEntry[]
  }
  interface Performance {
    getEntriesByName(name: string): PerformanceEntry[]
    createObserver(callback: (list: EntryList, observer: PerformanceObserver) => void): PerformanceObserver
  }
  namespace getBatteryInfo {
    interface SuccessCallbackResult {
      /** Present on iOS when the device provides a power state. */
      isLowPowerModeEnabled?: boolean
    }
  }
  interface TaroStatic extends BatteryEvents {}
}

declare module '@tarojs/taro' {
  namespace showShareMenu {
    interface Option { menus?: string[] }
  }
  interface TaroStatic {
    showShareMenu(): Promise<TaroGeneral.CallbackResult>
    offCopyUrl(): void
  }
}
