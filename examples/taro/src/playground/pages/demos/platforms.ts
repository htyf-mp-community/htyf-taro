// Local declaration baselines. Empty platform tags do not indicate a runtime failure.
// miniprogram-api-typings 3.12.3 Wx and @tarojs/taro 4.3.3 @supported weapp.
const outsideWx = new Set([
  'addInterceptor', 'checkIsSupportFacialRecognition', 'cleanInterceptors', 'createMediaQueryObserver', 'faceVerifyForPay',
  'getApp', 'getAppInfo', 'getCurrentInstance', 'getCurrentPages', 'getEnv',
  'getFileInfo', 'getSavedFileInfo', 'getSavedFileList', 'getTabBar', 'initPxTransform',
  'openBusinessView', 'pxTransform', 'removeSavedFile', 'saveFile', 'startFacialRecognitionVerify',
  'startFacialRecognitionVerifyAndUploadVideo', 'useAddToFavorites', 'useDidHide', 'useDidShow', 'useError',
  'useLaunch', 'useLoad', 'usePageNotFound', 'usePageScroll', 'usePullDownRefresh',
  'useReachBottom', 'useReady', 'useResize', 'useRouter', 'useSaveExitState',
  'useShareAppMessage', 'useShareTimeline', 'useTabItemTap', 'useUnhandledRejection', 'useUnload',
])
const outsideWeapp = new Set([
  'createMediaQueryObserver', 'getApiCategory', 'getCurrentInstance', 'getEnv', 'initPxTransform',
  'offApiCategoryChange', 'offBatteryInfoChange', 'offEmbeddedMiniProgramHeightChange', 'offLazyLoadError', 'offMenuButtonBoundingClientRectWeightChange',
  'onApiCategoryChange', 'onBatteryInfoChange', 'onEmbeddedMiniProgramHeightChange', 'onLazyLoadError', 'onMenuButtonBoundingClientRectWeightChange',
  'openHKOfflinePayView', 'openOfficialAccountArticle', 'postMessageToReferrerMiniProgram', 'preDownloadSubpackage', 'pxTransform',
  'requestMerchantTransfer', 'requestPluginPayment', 'requestVirtualPayment', 'restartMiniProgram', 'useDidHide',
  'useDidShow', 'usePageScroll', 'usePullDownRefresh', 'useReachBottom', 'useResize',
  'useRouter',
])

// Examples use the original platform names. Variables such as canvas or model are supplied by the caller.
export type LabKind = 'SDK 实测' | '环境查询' | '宿主回调'
export const externalExamples: Record<string, [string, string, LabKind, string]> = {
  checkIsSupportSoterAuthentication: ['查询设备支持的生物认证方式', '{}', '宿主回调',
    '查询微信 SOTER 支持的方式。宿主未提供认证服务时返回失败，不推断设备有没有生物识别。'],
  checkIsSoterEnrolledInDevice: ['检测指定认证方式是否已录入', "{ checkAuthMode: 'fingerPrint' }", '宿主回调',
    '查询指纹录入状态。只有支持 SOTER 的宿主可以返回真实结果。'],
  startSoterAuthentication: ['发起生物认证，需服务端提供挑战数据', "{ requestAuthModes: ['fingerPrint'], challenge }", '宿主回调',
    '需要服务端签发一次性挑战并校验签名。此处只验证缺少条件时的回调，不发起身份验证。'],
  createInferenceSession: ['载入本地 ONNX 模型', '{ model }', 'SDK 实测',
    '在 WebGL 上载入 ONNX 加法模型，核对三个输出值后释放会话。需要系统 WebView 支持 WebGL。'],
  getInferenceEnvInfo: ['读取推理环境', '{ success: console.log }', 'SDK 实测',
    '读取实际加载的 ONNX Runtime Web 版本和图形后端。微信的推理引擎版本仅能由微信提供。'],
  createMediaAudioPlayer: ['创建媒体音频播放器', '', 'SDK 实测',
    '播放样片中的两秒音轨。点击后会发声，可停止或重播。'],
  createMediaContainer: ['创建音视频合成容器', '', 'SDK 实测',
    '解析本地 MP4 的两条轨道，移除声音，重新封装并读取导出文件的轨道。'],
  createMediaRecorder: ['录制画布内容', 'canvas', 'SDK 实测',
    '录制 1.6 秒画布动画并在本页回放，不使用摄像头或麦克风。'],
  createVideoDecoder: ['创建视频解码器', '', 'SDK 实测',
    '解码本地样片在 0.5 秒处的画面，读取 RGBA 像素。这里使用播放时间，未提供逐帧解码时间戳。'],
  createVKSession: ['创建视觉跟踪会话', "'v2'", '宿主回调',
    '需要 VisionKit 会话与图形上下文。这里仅查询版本并验证缺少会话时的错误，不会打开相机。'],
  isVKSupport: ['查询视觉跟踪版本', "'v2'", '环境查询',
    '检查当前运行时能否使用 VisionKit v1 和 v2。没有接口时，设备的 AR 能力仍然未知。'],
  initFaceDetect: ['初始化人脸检测', '{}', 'SDK 实测',
    '调用 SDK 初始化正脸检测。可继续检测或释放。'],
  faceDetect: ['对图像帧执行检测', '{ frameBuffer, width, height }', 'SDK 实测',
    '可用无人的几何图验证空结果，或选一张正脸照片。仅在本地计算候选框，不上传、不识别身份。'],
  stopFaceDetect: ['释放人脸检测资源', '{}', 'SDK 实测',
    '先初始化或检测一张图片，再释放分类器和图像缓存。离开页面也会停止检测。'],
  getDeviceBenchmarkInfo: ['读取设备性能等级', '{ success: console.log }', '环境查询',
    '展示宿主报告的机型、架构和性能等级。等级为 −1 表示未知，不能据此推算微信的设备分级。'],
  getXrFrameSystem: ['获取 XR 渲染系统', '', '宿主回调',
    '需要微信 XRFrame 运行环境。同步获取系统对象，缺少引擎时显示调用错误。'],
  getRenderer: ['读取页面渲染器', '', '环境查询',
    '查看当前运行环境和渲染方式。红糖云服使用 React Native，微信端才能区分 WebView 和 Skyline。'],
  preloadWebview: ['提前准备 WebView', '{}', 'SDK 实测',
    '预加载 SDK 的处理页面。再次调用时，核对首次加载时间和实例复用状态。'],
  saveFileToDisk: ['将文件保存到设备磁盘', '{ filePath }', 'SDK 实测',
    '微信原接口限桌面端。移动端调用 SDK 打开系统另存为面板，取消时保留原文件。'],
  setWifiList: ['返回已选择的 Wi-Fi 列表', '{ wifiList }', '宿主回调',
    '需要 iOS 系统提供的 Wi-Fi 列表请求上下文。本页不修改网络，不提交热点或密码。'],
  setWindowSize: ['设置桌面窗口尺寸', "{ width: '800', height: '600' }", '宿主回调',
    '当前为移动端全屏窗口。可以读取真实尺寸，调整窗口需要支持该能力的桌面宿主。'],
  startLocationUpdateBackground: ['持续后台定位，需要额外授权', "{ type: 'gcj02' }", '宿主回调',
    '持续定位需要后台权限和宿主配置。这里仅检查前置条件，不会申请权限或启动定位。'],
}

export function inWx(name: string) {
  return name !== 'openUrl' && name !== 'getRenderer' && !outsideWx.has(name)
}

export function inWeapp(name: string) {
  return !['openUrl', 'getXrFrameSystem', 'getDeviceBenchmarkInfo'].includes(name) && !outsideWeapp.has(name)
}

export function examplesFor(name: string) {
  const [, params] = externalExamples[name]
  const wxParams = name === 'createVKSession' ? "{ version: 'v2', gl, track: { plane: { mode: 3 } } }"
    : name === 'setWindowSize' ? '{ width: 800, height: 600 }' : params
  return [inWx(name) && 'wx.', inWeapp(name) && 'Taro.'].filter(Boolean)
    .map(prefix => prefix + name + '(' + (prefix === 'wx.' ? wxParams : params) + ')').join('\n')
}
