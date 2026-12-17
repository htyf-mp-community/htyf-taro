# 红糖云服 · 22 个平台接口的接入与验收

在示例的「接口 → 平台差异」中打开任一行，或搜索方法名。详情页先展示操作和结果，再提供适用平台的调用写法。矩阵按当前工作区安装的 `miniprogram-api-typings 3.12.3` 和 `@tarojs/taro 4.3.3` 核对。除单独注明的 3 项，其他 19 项在两边均有声明。

「SDK 实测」页直接调用 `@tarojs/taro`。HTYF Taro 运行时把调用交给当前小程序的 JS SDK 客户端，`wx` 与 `taro` 共用 RN SDK 的分派和资源管理。Demo 只准备模型、短片、图像和文本，调用接口后展示返回值并释放资源。旧宿主上 `Taro.canIUse(name)` 为假时，页面会提示升级宿主。

应用中心需要重新打包本地 `mp-rnsdk` 和构建后的 `mp-jssdk`。仅替换小程序包或外层启动器不会更新应用中心内的 SDK。宿主仍可通过当前小程序的 `getMiniProgramWeChat().methods` 覆盖具体方法。未实现的同步接口抛出异常，异步接口走失败和完成回调，支持 Promise 的接口也会拒绝 Promise。

## 11 项 SDK 实测

以下示例在 iPhone 17 Pro 模拟器、iOS 26.5 的本地应用中心运行。SDK 在小程序内按需复用离线 WebView。单个源文件或 RGBA 输入上限为 16 MiB。

| API | 示例操作 | 能力边界 |
| --- | --- | --- |
| `createInferenceSession` | 加载本地 ONNX Add 模型，校验结果 [11, 22, 33]，销毁会话 | WebGL 后端，算子支持取决于运行库 |
| `getInferenceEnvInfo` | 用 success 回调读取 ONNX Runtime Web 1.22.0 和 webgl | 返回当前 SDK 的引擎信息 |
| `createMediaAudioPlayer` | 将解码器加入播放器，播放两秒音轨，停止并释放 | 系统 WebView 需支持音频播放 |
| `createMediaContainer` | 提取 MP4 的音视频轨道，只添加视频轨，导出后回读轨道并回放 | 限同一 MP4 的轨道筛选，不支持混音 |
| `createMediaRecorder` | 录制约 1.6 秒的画布动画，读取 stop 事件并回放 | 需要可读的 2D 画布，像素总数最多 1280 × 720。编码格式由系统决定 |
| `createVideoDecoder` | 定位到 500 ms，读取 288 × 162 的 RGBA 并显示 | 按播放时间取帧，不能取得码流解码时间戳时 pkDts 为 −1 |
| `initFaceDetect` | 准备正脸分类器 | 仅本地使用 |
| `faceDetect` | 传入 RGBA，示例图无正脸，返回 0 个候选框。也可自选图片 | Haar 正脸候选框，无关键点和身份认证。验收未使用个人照片 |
| `stopFaceDetect` | 释放分类器引用和工作缓冲区，清除示例预览 | 再次检测前需初始化 |
| `preloadWebview` | 预热并复用当前小程序的处理文档，查看 reused、loadedAt | 不预加载外部网页 |
| `saveFileToDisk` | 通过系统面板保存示例文本，回读验证 39 字节后清理。再次另存并取消，收到 fail cancel | 移动端扩展，用现有的 `@react-native-documents/picker` 复制当前小程序可读的文件 |

离线计算库 [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/)、[JSFeat](https://github.com/inspirit/jsfeat) 和 [Mediabunny](https://mediabunny.dev/) 由 JS SDK 构建到独立入口 `@htyf-mp/js-sdk/processing`，由 RN SDK 装载和回收。示例项目中的 `scripts/lab/prepare-clip.cjs` 仅准备测试片段。SDK 处理文档禁用网络访问，不需要摄像头或麦克风。

## 3 项运行环境查询

| API | 查询及结果 | 边界 |
| --- | --- | --- |
| `isVKSupport` | 先判断当前小程序能否查询 VisionKit，再分别查询 v1、v2。当前宿主没有此服务 | 不能据此判断硬件是否支持 AR |
| `getDeviceBenchmarkInfo` · 仅微信 | 读取机型、系统与架构，实测等级为 −1 | 表示未知，未据此编造微信机型档位 |
| `getRenderer` · 仅 Taro | 环境为 HTYF，平台为 iOS，页面由 React Native 渲染 | React Native 是示例的环境说明，同名接口的返回仍遵循 Taro 声明 |

## 8 项需宿主或额外条件

| API | 现有验证 | 真实调用前提 |
| --- | --- | --- |
| `checkIsSupportSoterAuthentication` | 检查认证方式，缺少服务时显示 fail 与 complete | SOTER 认证服务 |
| `checkIsSoterEnrolledInDevice` | 以 fingerPrint 查询，缺少服务时显示 fail 与 complete | 设备支持且宿主允许查询录入状态 |
| `startSoterAuthentication` | 本地验证缺少 challenge 的失败回调，不发起认证 | 一次性挑战、服务端签名校验和用户确认 |
| `createVKSession` | 无服务时提示缺少会话工厂。有服务且支持 v2 时可创建并销毁会话 | 图形上下文、引擎和相机权限，演示不会启动追踪 |
| `getXrFrameSystem` · 仅微信 | 同步查询 XR 系统，缺少服务时展示错误 | 宿主需要提供 XRFrame 引擎实例 |
| `setWifiList` | 本地验证没有系统请求时的失败回调，不修改 Wi-Fi | iOS 系统请求上下文和可提交的候选列表 |
| `setWindowSize` | 实测当前窗口 402 × 874，移动端提示无法改变桌面窗口 | 可调整窗口尺寸的桌面宿主 |
| `startLocationUpdateBackground` | 查询已有授权与可用性，展示前置校验失败回调，不启动定位 | [后台定位授权](https://docs.taro.zone/docs/apis/location/startLocationUpdateBackground)、系统配置及定位服务。宿主还需保证停止和事件回调使用同一会话 |

## 复核

在示例目录运行 `pnpm typecheck` 和 `pnpm check:playground`。后者逐项核对声明、示例入口、回调、宿主分派、11 个直接调用和 MP4 样片。构建 SDK 后在宿主仓库根目录运行 `node scripts/check-mini-program-api.cjs --usage htyf-taro/examples/taro/src --missing` 核对公开名称及源码引用。实际服务、设备授权、完整对象方法和跨设备兼容性需另外验收。
