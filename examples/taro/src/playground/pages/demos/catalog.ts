// One destination per workflow. Related methods (especially on/off) share state.
export type Group = { title: string, names: string[], route: string, panel?: string, focus?: string }
function page(title: string, route: string, names: string): Group {
  return { title, route: '/playground/pages/' + route, names: names.split(' ') }
}
function lab(title: string, panel: string, names: string): Group {
  return { ...page(title, 'demos/example', names), panel }
}
function api(title: string, path: string, names: string, focus?: string) {
  return { ...page(title, 'apis/pages/' + path + '/index', names), focus }
}
function component(title: string, path: string, names: string) {
  return page(title, 'components/pages/' + path + '/' + path, names)
}

export const componentsSections: Record<string, Group[]> = {
  '视图容器': [
    component('视图与插槽', 'view', 'View Slot NativeSlot'),
    component('滚动与嵌套滚动', 'scroll-view', 'ScrollView NestedScrollHeader NestedScrollBody'),
    component('滑块视图', 'swiper', 'Swiper SwiperItem'),
    component('虚拟列表', 'virtual-list', 'VirtualList'),
    component('可移动视图', 'movable-view', 'MovableArea MovableView'),
    component('弹出层与共享元素', 'page-container', 'PageContainer OpenContainer ShareElement'),
    lab('列表、网格与吸顶', 'lists', 'ListView GridView ListBuilder GridBuilder StickyHeader StickySection'),
    lab('拖动半屏', 'sheet', 'DraggableSheet'),
    lab('手势识别', 'gestures', 'TapGestureHandler DoubleTapGestureHandler LongPressGestureHandler ForcePressGestureHandler HorizontalDragGestureHandler VerticalDragGestureHandler PanGestureHandler ScaleGestureHandler'),
    lab('页面样式与浮层', 'layout', 'PageMeta NavigationBar MatchMedia RootPortal Block CustomWrapper Span CoverView CoverImage'),
  ],
  '基础内容': [
    component('文本与脚本', 'text', 'Text Script'),
    component('图标', 'icon', 'Icon'),
    component('进度条', 'progress', 'Progress'),
    component('富文本', 'rich-text', 'RichText'),
  ],
  '表单组件': [
    component('按钮', 'button', 'Button'),
    component('复选框', 'checkbox', 'Checkbox CheckboxGroup'),
    component('表单', 'form', 'Form'),
    component('输入框', 'input', 'Input'),
    component('标签', 'label', 'Label'),
    component('选择器', 'picker', 'Picker'),
    component('滚动选择器', 'picker-view', 'PickerView PickerViewColumn'),
    component('单选框', 'radio', 'Radio RadioGroup'),
    component('滑动选择器', 'slider', 'Slider'),
    component('开关', 'switch', 'Switch'),
    component('多行输入', 'textarea', 'Textarea'),
    lab('富文本编辑与键盘', 'editor', 'Editor KeyboardAccessory'),
  ],
  '导航': [
    component('跳转', 'navigator', 'Navigator'),
  ],
  '媒体与画布': [
    component('图片', 'image', 'Image'),
    component('视频', 'video', 'Video'),
    component('相机', 'camera', 'Camera'),
    lab('音频播放', 'audio', 'Audio'),
    lab('地图与标记', 'map', 'Map'),
    lab('画布与快照', 'canvas', 'Canvas Snapshot'),
  ],
  '开放能力': [
    lab('网页容器', 'web', 'WebView'),
    api('直播、推流与通话', 'media/video', 'LivePlayer LivePusher VoipRoom', 'streams'),
    api('广告', 'basic/ads', 'Ad AdCustom'),
    api('开放数据', 'open-api/settings', 'OpenData'),
  ],
  '微信生态': [
    lab('微信生态 · 宿主预留', 'wechatViews', 'ChannelLive ChannelVideo OfficialAccount FunctionalPageNavigator')
  ],
}
export const components = Object.values(componentsSections).flat()

export const extensions = [lab('系统浏览器 · 红糖扩展', 'web', 'openUrl')]

export const apisSections: Record<string, Group[]> = {
  '基础与生命周期': [
    lab('环境与启动参数', 'system', 'getApp getAccountInfoSync getLaunchOptionsSync getDeviceInfo getWindowInfo getSystemInfoAsync getSystemSetting getExtConfig getExtConfigSync getPerformance getEnv getTabBar canIUse'),
    api('系统、日志与更新', 'basic/system', 'getAppBaseInfo getAppInfo getCommonConfig getExptInfoSync getLogManager getRealtimeLogManager getRendererUserAgent getSystemInfo getSystemInfoSync getUpdateManager reportEvent reportPerformance setEnableDebug'),
    lab('生命周期与异常事件', 'events', 'useLaunch useLoad usePageNotFound useError useUnhandledRejection useTabItemTap usePullDownRefresh useResize onAppHide offAppHide onError offError onUnhandledRejection offUnhandledRejection onPageNotFound offPageNotFound onThemeChange offThemeChange onMemoryWarning offMemoryWarning'),
    page('页面 Hooks', 'global/pages/hooks/page', 'useDidShow useDidHide useReady useRouter usePageScroll useReachBottom'),
  ],
  '路由与分享': [
    page('页面栈与路由', 'global/pages/router/index', 'getCurrentPages navigateTo navigateBack redirectTo reLaunch switchTab'),
    api('小程序跳转、分享与收藏', 'nav/programs', 'checkIsAddedToMyMiniProgram getApiCategory getCurrentInstance getEnterOptionsSync hideShareMenu navigateBackMiniProgram navigateToMiniProgram offApiCategoryChange offAppShow offCopyUrl offEmbeddedMiniProgramHeightChange onApiCategoryChange onAppShow onCopyUrl onEmbeddedMiniProgramHeightChange openEmbeddedMiniProgram postMessageToReferrerMiniProgram restartMiniProgram showShareMenu useAddToFavorites useSaveExitState useShareAppMessage useShareTimeline'),
    lab('页面行为与分享菜单', 'navigation', 'enableAlertBeforeUnload disableAlertBeforeUnload hideHomeButton exitMiniProgram updateShareMenu hideToast nextTick initPxTransform pxTransform'),
  ],
  '界面与交互': [
    api('交互反馈', 'surface/interactive', 'hideLoading showActionSheet showLoading showModal showToast'),
    api('导航栏', 'surface/navigationBar', 'setNavigationBarColor setNavigationBarTitle hideNavigationBarLoading showNavigationBarLoading'),
    api('底部菜单', 'surface/tabBar', 'hideTabBar hideTabBarRedDot removeTabBarBadge setTabBarBadge setTabBarItem setTabBarStyle showTabBar showTabBarRedDot'),
    api('窗口尺寸', 'surface/window', 'getMenuButtonBoundingClientRect offMenuButtonBoundingClientRectWeightChange offWindowResize onMenuButtonBoundingClientRectWeightChange onWindowResize'),
    api('背景', 'surface/background', 'setBackgroundColor setBackgroundTextStyle'),
    api('页面滚动', 'surface/scroll', 'pageScrollTo'),
    api('下拉刷新', 'surface/refresh', 'startPullDownRefresh stopPullDownRefresh'),
    api('键盘', 'surface/keyboard', 'hideKeyboard offKeyboardHeightChange onKeyboardHeightChange'),
    lab('节点查询、监听与动画', 'nodes', 'createSelectorQuery createIntersectionObserver createMediaQueryObserver createAnimation loadFontFace preloadAssets'),
    lab('富文本编辑与选区', 'editor', 'getSelectedTextRange'),
    lab('画布、像素与导出', 'canvas', 'createCanvasContext canvasGetImageData canvasPutImageData canvasToTempFilePath createOffscreenCanvas'),
  ],
  '网络通信': [
    api('网络请求与缓存', 'network/request', 'createCacheManager'),
    lab('网络请求、上传与下载任务', 'http', 'request uploadFile downloadFile addInterceptor cleanInterceptors'),
    lab('WebSocket 通信', 'socket', 'connectSocket onSocketOpen onSocketMessage onSocketError onSocketClose sendSocketMessage closeSocket'),
    api('TCP、UDP 与网络状态', 'device/network', 'createTCPSocket createUDPSocket getNetworkType offNetworkStatusChange onNetworkStatusChange offNetworkWeakChange onNetworkWeakChange', 'sockets'),
    api('局域网服务发现', 'device/network', 'offLocalServiceDiscoveryStop offLocalServiceFound offLocalServiceLost offLocalServiceResolveFail onLocalServiceDiscoveryStop onLocalServiceFound onLocalServiceLost onLocalServiceResolveFail startLocalServiceDiscovery stopLocalServiceDiscovery', 'discovery'),
    api('Wi-Fi', 'device/network', 'connectWifi getConnectedWifi getWifiList offGetWifiList offWifiConnected offWifiConnectedWithPartialInfo onGetWifiList onWifiConnected onWifiConnectedWithPartialInfo startWifi stopWifi', 'wifi'),
  ],
  '数据与文件': [
    api('本地存储与后台数据', 'storage/index', 'getStorage getStorageInfo getStorageSync removeStorage removeStorageSync setStorage setStorageSync getBackgroundFetchData getBackgroundFetchToken onBackgroundFetchData setBackgroundFetchToken'),
    lab('批量缓存与清理', 'storage', 'batchGetStorage batchGetStorageSync batchSetStorage batchSetStorageSync getStorageInfoSync clearStorage clearStorageSync'),
    lab('二进制、编码与随机数', 'binary', 'arrayBufferToBase64 base64ToArrayBuffer createBufferURL revokeBufferURL getRandomValues'),
    lab('文件系统与文档', 'files', 'getFileSystemManager getFileInfo saveFile getSavedFileInfo getSavedFileList openDocument removeSavedFile'),
  ],
  '多媒体': [
    api('图片、下载与分享', 'media/image', 'addFileToFavorites chooseImage compressImage getImageInfo previewImage saveImageToPhotosAlbum shareFileMessage showShareImageMenu'),
    api('视频编辑、压缩与分享', 'media/video', 'addVideoToFavorites chooseVideo compressVideo createVideoContext openVideoEditor shareVideoMessage', 'video'),
    lab('媒体选择、裁剪与预览', 'media', 'chooseMedia previewMedia cropImage editImage getVideoInfo saveVideoToPhotosAlbum'),
    api('相机', 'media/camera', 'createCameraContext'),
    lab('音频播放与上下文', 'audio', 'createAudioContext createInnerAudioContext createWebAudioContext setInnerAudioOption onAudioInterruptionBegin offAudioInterruptionBegin onAudioInterruptionEnd offAudioInterruptionEnd'),
    lab('录音与语音', 'record', 'getAvailableAudioSources getRecorderManager startRecord stopRecord playVoice pauseVoice stopVoice'),
    lab('背景音乐', 'background', 'getBackgroundAudioManager getBackgroundAudioPlayerState onBackgroundAudioPause onBackgroundAudioPlay onBackgroundAudioStop pauseBackgroundAudio playBackgroundAudio seekBackgroundAudio stopBackgroundAudio'),
    api('直播与推流', 'media/video', 'checkIsPictureInPictureActive createLivePlayerContext createLivePusherContext', 'live'),
    api('通话与成员', 'media/video', 'exitVoIPChat joinVoIPChat join1v1Chat setEnable1v1Chat offVoIPChatInterrupted offVoIPChatMembersChanged offVoIPChatSpeakersChanged offVoIPVideoMembersChanged onVoIPChatInterrupted onVoIPChatMembersChanged onVoIPChatSpeakersChanged onVoIPVideoMembersChanged subscribeVoIPVideoMembers updateVoIPChatMuteConfig', 'voip'),
  ],
  '地图与位置': [
    api('定位与兴趣点', 'location/index', 'choosePoi getLocation offLocationChange onLocationChange startLocationUpdate stopLocationUpdate'),
    lab('地图与位置选择', 'map', 'chooseLocation openLocation getFuzzyLocation createMapContext onLocationChangeError offLocationChangeError'),
  ],
  '设备能力': [
    lab('电池、指南针与设备设置', 'device', 'getBatteryInfo getBatteryInfoSync onBatteryInfoChange offBatteryInfoChange checkIsOpenAccessibility getLocalIPAddress openAppAuthorizeSetting openSystemBluetoothSetting startCompass stopCompass onCompassChange offCompassChange'),
    lab('剪贴板与短信', 'clipboard', 'getClipboardData setClipboardData sendSms'),
    api('电话、通讯录与日历', 'device/phone', 'addPhoneCalendar addPhoneContact addPhoneRepeatCalendar chooseContact makePhoneCall useUnload'),
    api('屏幕与录屏', 'device/screen', 'getScreenBrightness getScreenRecordingState offScreenRecordingStateChanged offUserCaptureScreen onScreenRecordingStateChanged onUserCaptureScreen setKeepScreenOn setScreenBrightness setVisualEffectOnCapture'),
    api('加速度计', 'device/accelerometer', 'offAccelerometerChange onAccelerometerChange startAccelerometer stopAccelerometer'),
    api('设备方向', 'device/deviceMotion', 'offDeviceMotionChange onDeviceMotionChange startDeviceMotionListening stopDeviceMotionListening'),
    api('陀螺仪', 'device/gyroscope', 'offGyroscopeChange onGyroscopeChange startGyroscope stopGyroscope'),
    api('扫码', 'device/scanCode', 'scanCode'),
    api('振动', 'device/vibrate', 'vibrateLong vibrateShort'),
    api('NFC 读写与 HCE 卡模拟', 'device/network', 'getHCEState getNFCAdapter offHCEMessage onHCEMessage sendHCEMessage startHCE stopHCE', 'nfc'),
    api('蓝牙外设与广播', 'device/network', 'createBLEPeripheralServer offBLEPeripheralConnectionStateChanged onBLEPeripheralConnectionStateChanged', 'peripheral'),
    api('iBeacon 蓝牙信标', 'device/network', 'getBeacons offBeaconServiceChange offBeaconUpdate onBeaconServiceChange onBeaconUpdate startBeaconDiscovery stopBeaconDiscovery', 'beacon'),
    lab('蓝牙扫码连接、配对与读写', 'ble', 'openBluetoothAdapter closeBluetoothAdapter getBluetoothAdapterState getBluetoothDevices getConnectedBluetoothDevices startBluetoothDevicesDiscovery stopBluetoothDevicesDiscovery createBLEConnection closeBLEConnection getBLEDeviceCharacteristics getBLEDeviceRSSI getBLEDeviceServices getBLEMTU setBLEMTU isBluetoothDevicePaired makeBluetoothPair notifyBLECharacteristicValueChange readBLECharacteristicValue writeBLECharacteristicValue onBLECharacteristicValueChange offBLECharacteristicValueChange onBLEConnectionStateChange offBLEConnectionStateChange onBLEMTUChange offBLEMTUChange onBluetoothAdapterStateChange offBluetoothAdapterStateChange onBluetoothDeviceFound offBluetoothDeviceFound'),
  ],
  '开放接口': [
    api('授权与开放接口', 'open-api/settings', 'authorize checkSession chooseAddress chooseInvoiceTitle chooseLicensePlate getAppAuthorizeSetting getPrivacySetting getSetting login openPrivacyContract openSetting requirePrivacyAuthorize getUserInfo getUserProfile'),
    api('设备通话与订阅', 'open-api/settings', 'getDeviceVoIPList requestDeviceVoIP requestSubscribeDeviceMessage requestSubscribeMessage', 'subscriptions'),
    lab('隐私、通话事件与统计', 'services', 'onNeedPrivacyAuthorization onVoIPChatStateChanged offVoIPChatStateChanged reportAnalytics reportMonitor'),
    api('广告', 'basic/ads', 'createInterstitialAd createRewardedVideoAd'),
  ],
  '框架能力': [
    api('多线程与分包', 'basic/system', 'createWorker preDownloadSubpackage', 'worker'),
    component('懒加载事件', 'view', 'onLazyLoadError offLazyLoadError'),
  ],
  '微信生态': [
    lab('微信生态 · 内容与分享', 'wechatContent', 'getChannelsLiveInfo getChannelsLiveNoticeInfo getChannelsShareKey openChannelsActivity openChannelsEvent openChannelsLive openChannelsUserProfile reserveChannelsLive openOfficialAccountArticle openSingleStickerView openStickerIPView openStickerSetView authPrivateMessage getShareInfo getGroupEnterInfo getWeRunData shareToWeRun'),
    lab('微信生态 · 开放服务', 'wechatOpen', 'addCard authorizeForMiniProgram checkIsSupportFacialRecognition chooseInvoice chooseMessageFile getSkylineInfo getSkylineInfoSync getUserCryptoManager openBusinessView openCard openCustomerServiceChat pluginLogin preloadSkylineView setTopBarText startFacialRecognitionVerify startFacialRecognitionVerifyAndUploadVideo updateWeChatApp'),
    lab('微信生态 · 支付预留', 'wechatPay', 'faceVerifyForPay openHKOfflinePayView requestCommonPayment requestMerchantTransfer requestOrderPayment requestPayment requestPluginPayment requestVirtualPayment showRedPackage')
  ],
}
export const apis = Object.values(apisSections).flat()

export function destination(group: Group) {
  if (group.panel) return group.route + '?panel=' + group.panel
  if (group.focus) return group.route + '?focus=' + group.focus
  return group.route
}

export const shortcuts = [
  ['NFC', 'nfc', 'nfc', 1],
  ['视频编辑', 'video', 'cut', 4],
  ['蓝牙', 'ble', 'bluetooth', 0],
  ['Wi-Fi', 'wifi', 'network', 3]
] as const

export function featureURL(id: string) {
  const group = apis.find(g => (g.panel || g.focus) === id)
  if (!group) throw Error('未注册功能 ' + id)
  return destination(group)
}

// Keep methods separate from the top-level API totals.
const readers = ['Ndef', 'NfcA', 'NfcB', 'NfcF', 'NfcV', 'IsoDep', 'MifareClassic', 'MifareUltralight']
function qualified(type: string, names: string) {
  return names.split(' ').map(name => type + '.' + name)
}

const taskControls = 'abort onHeadersReceived offHeadersReceived'
const transferControls = taskControls + ' onProgressUpdate offProgressUpdate'
const audioEvents = ['Canplay', 'Play', 'Pause', 'Stop', 'Ended', 'TimeUpdate', 'Error', 'Waiting', 'Seeking', 'Seeked']

export const objectMethods: Record<string, string[]> = {
  request: qualified('RequestTask', taskControls + ' onChunkReceived offChunkReceived'),
  uploadFile: qualified('UploadTask', transferControls),
  downloadFile: qualified('DownloadTask', transferControls),
  createInnerAudioContext: [
    ...qualified('InnerAudioContext', 'play pause stop seek destroy'),
    ...audioEvents.flatMap(event => qualified('InnerAudioContext', 'on' + event + ' off' + event))
  ],
  getRecorderManager: qualified('RecorderManager', 'start pause resume stop onStart onPause onResume onStop onError onFrameRecorded onInterruptionBegin onInterruptionEnd'),
  // The editor context comes from SelectorQuery. Index it with the selection demo.
  getSelectedTextRange: qualified('EditorContext', 'blur clear format getContents getSelectionText insertDivider insertImage insertText redo removeFormat scrollIntoView setContents undo'),
  createCameraContext: qualified('CameraContext', 'takePhoto startRecord stopRecord setZoom'),
  getNFCAdapter: [
    ...['startDiscovery', 'stopDiscovery', 'onDiscovered', 'offDiscovered', ...readers.map(kind => 'get' + kind)]
      .map(name => 'NFCAdapter.' + name),
    ...readers.flatMap(kind => [
      'connect', 'close', 'isConnected', 'setTimeout',
      ...(kind === 'Ndef' ? ['writeNdefMessage', 'onNdefMessage', 'offNdefMessage'] : ['getMaxTransceiveLength', 'transceive']),
      ...(kind === 'NfcA' ? ['getAtqa', 'getSak'] : kind === 'IsoDep' ? ['getHistoricalBytes'] : [])
    ].map(name => kind + '.' + name))
  ],
  createBLEPeripheralServer: [
    'addService', 'removeService', 'startAdvertising', 'stopAdvertising', 'writeCharacteristicValue',
    'onCharacteristicReadRequest', 'offCharacteristicReadRequest', 'onCharacteristicWriteRequest',
    'offCharacteristicWriteRequest', 'onCharacteristicSubscribed', 'offCharacteristicSubscribed',
    'onCharacteristicUnsubscribed', 'offCharacteristicUnsubscribed', 'close'
  ].map(name => 'BLEPeripheralServer.' + name),
  getFileSystemManager: [
    'access', 'accessSync', 'appendFile', 'appendFileSync', 'close', 'closeSync',
    'copyFile', 'copyFileSync', 'fstat', 'fstatSync', 'ftruncate', 'ftruncateSync',
    'getFileInfo', 'getSavedFileInfo', 'getSavedFileList', 'mkdir', 'mkdirSync', 'open',
    'openDocument', 'openSync', 'read', 'readFile', 'readFileSync', 'readSync',
    'readdir', 'readdirSync', 'removeSavedFile', 'rename', 'renameSync', 'rmdir',
    'rmdirSync', 'saveFile', 'saveFileSync', 'stat', 'statSync', 'truncate',
    'truncateSync', 'unlink', 'unlinkSync', 'write', 'writeFile', 'writeFileSync',
    'writeSync', 'readCompressedFile', 'readCompressedFileSync', 'readZipEntry', 'unzip',
  ].map(name => 'FileSystemManager.' + name),
  createMapContext: [
    'fromScreenLocation', 'getCenterLocation', 'getRegion', 'getRotate', 'getScale', 'getSkew',
    'includePoints', 'moveToLocation', 'setBoundary', 'toScreenLocation',
    'setLocMarkerIcon', 'translateMarker', 'moveAlong', 'setCenterOffset', 'addGroundOverlay',
    'addArc', 'removeArc', 'updateGroundOverlay', 'removeGroundOverlay', 'openMapApp',
    'addMarkers', 'removeMarkers', 'initMarkerCluster', 'on',
  ].map(name => 'MapContext.' + name),
  createVideoContext: [
    'exitBackgroundPlayback', 'exitFullScreen', 'exitPictureInPicture', 'hideStatusBar', 'pause', 'play',
    'playbackRate', 'requestBackgroundPlayback', 'requestFullScreen', 'seek', 'sendDanmu', 'showStatusBar',
    'stop',
  ].map(name => 'VideoContext.' + name),
}

// Searchable even when absent from the implementation. Keep these out of the
// runnable method inventory and group them by the reason shown beside controls.
export const limitations: Record<string, { reason: string, methods: string[] }> = {
  createCameraContext: {
    reason: '当前相机组件没有实时帧数据源，无法启动帧监听。可使用拍照和录像。',
    methods: ['CameraContext.onCameraFrame']
  },
  createMapContext: {
    reason: '个性化和可视化图层依赖腾讯地图服务及其图层 ID。当前原生地图不识别这些 ID。',
    methods: qualified('MapContext', 'removeCustomLayer addCustomLayer addVisualLayer removeVisualLayer')
  },
  createLivePlayerContext: {
    reason: '播放器只支持本机播放，宿主未提供投屏设备发现、连接与会话控制。',
    methods: qualified('LivePlayerContext', 'startCasting switchCasting reconnectCasting exitCasting')
  },
  createLivePusherContext: {
    reason: '推流器未开放音轨混音、SEI 消息或编码画面导出。麦克风只支持静音开关，不能连续调节增益。',
    methods: qualified('LivePusherContext', 'playBGM pauseBGM resumeBGM stopBGM setBGMVolume setMICVolume sendMessage snapshot')
  }
}
