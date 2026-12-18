# HTYF Taro Playground

从 Taro Playground v1.11.0 迁移的独立示例，保留源项目的功能页面和分类菜单。页面、资源和适配器保存在 `src/playground/`。

本示例从 `taro-ui/examples/demo-htyf` 移入，保留独立的工程骨架和已验证的 HTYF 构建配置；不依赖 taro-ui 仓库或其 node_modules。它加入仓库根 pnpm workspace，`@htyf-mp/*` 通过 `workspace:*` 引用 `packages/` 中对应包，统一使用根 `pnpm-lock.yaml`。示例保持 `private: true`，不参与包发布。

## 搜索示例

在「接口」或「组件」页输入中文功能名或英文名称，也可以从首页搜索接口。英文搜索忽略大小写。目录覆盖本地运行时的 462 个标准 API（含 19 个 Hooks）、红糖扩展 `openUrl` 以及 78 个组件（含 `VirtualList`）。同一流程共用示例和状态，例如注册与取消事件、选择与编辑媒体。

接口页可以用 `wx.request`、`Taro.request` 或 `request` 搜索，完全匹配的示例排在前面。可按「微信 Wx」「Taro 微信端」「宿主预留」「平台差异」筛选。微信和 Taro 的数字有重叠，以当前仓库安装的类型声明为基准。

| 筛选 | 声明方法 | SDK 同名导出 | 其中有平台差异 |
| --- | ---: | ---: | ---: |
| 微信 Wx · miniprogram-api-typings 3.12.3 | 421 | 421 | 21 |
| Taro 微信端 · @tarojs/taro 4.3.3 | 429 | 429 | 20 |

「平台差异」包含 22 个同名入口，其中 11 个直接调用 Taro API 使用两层 SDK 的内置能力，3 个可查询运行环境，8 个受宿主或授权条件限制。参见 [逐项说明与验收结果](docs/platform-apis.md)。目录另列 231 个可演示的对象方法和 17 个当前 SDK 暂不支持的方法。两类均可按对象名、方法名或完整名称搜索，后者在详情页禁用并展示原因。这些方法不计入顶层 API 数量。参见[本轮 35 个方法的逐项核对](docs/object-methods.md)。

- 搜索 `RequestTask`、`UploadTask` 或 `DownloadTask`，填入自己的 HTTPS 测试地址。传输过程中可取消任务或开关监听。上传需确认，只发送示例文本。分块和进度显示取决于服务端及传输时间。
- 搜索 `InnerAudioContext`，可直接播放内置样片，暂停、跳转或开关事件监听。搜索 `RecorderManager`，可选择普通或分帧录音，暂停后继续，停止后试听。打断事件需系统实际触发。
- 搜索 `EditorContext`，等待编辑器就绪后操作富文本。搜索 `CameraContext.setZoom`，需有摄像头并授权，设备报告最大倍率大于 1 后可缩放。

「全局」和「接口」的搜索框下方均有四个快捷入口。操作区会显示设备和授权限制。

- NFC 可查看标签发现、NDEF 读写、各协议参数与指令收发、HCE 卡模拟。iPhone 真机支持前台 NDEF 读写，确认写入后再次贴近同一标签。其他协议和 HCE 需兼容的 Android 真机。
- 视频编辑可直接剪辑、静音或压缩两秒本地样片，也可以自己选择视频。切回原视频可重复操作。
- 蓝牙可按设备、服务和特征逐级查询，外设广播和 iBeacon 有独立入口。
- Wi-Fi 可启动模块、查询连接、切换监听和连接网络。扫描附近网络需要兼容设备，setWifiList 依赖宿主提供的系统回调。

- 搜索 `FileSystemManager`，可运行目录读写、文件描述符、保存后核对并清理三组同步和异步示例。要验证文档预览，先创建示例文本。
- 搜索 `getRegion`，先点「显示地图」，再读取区域或试用坐标转换、标记动画、聚合、圆弧和图片覆盖层等 24 个地图方法。
- 搜索 `VideoContext.seek`，等视频就绪后跳转播放位置。可用内置样片或选择本地视频。后台播放和小窗受宿主配置及设备状态限制。
- 搜索 `canvas`，绘图后读取 RGBA，再写入像素、导出画布或生成整张卡片的快照。
- 搜索 `batchGetStorage`，先批量写入，再用两种方式读取。清空缓存要求二次确认，发现非本组缓存时会跳过。可单独移除示例键。
- 搜索「手势」，选择手势后在蓝色区域操作。压感、指南针、蓝牙、NFC 等能力需要兼容设备。
- 搜索「生命周期」，查看启动、页面加载和点击底部「组件」「接口」的记录。下拉刷新可触发 `usePullDownRefresh`。
- 上传、WebSocket、网页、字体和音频使用自行填写的测试地址。上传只发送示例生成的文本。自定义隐私提示需要主动开启，开启后在本次小程序会话内生效。
- 54 个可选接口和 4 个组件由宿主按需接入。11 个内置接口需要应用中心和小程序同时使用新版 SDK。目录中可以查看当前环境的限制，支付和认证不会自动发起。

维护目录时同步更新 [功能分组](src/playground/pages/demos/catalog.ts) 和 [交互示例](src/playground/pages/demos/example.tsx)。使用 `pnpm typecheck` 和 `pnpm check:playground` 检查类型、公开名称、搜索、路由和回调。交互测试将三个对象的按钮调用记录与本地 SDK 对比，并检查键盘和定位监听清理。名称覆盖率不代表真机行为验收结果。

## 运行

```sh
# 在独立克隆的 htyf-taro 根目录安装依赖并构建本地包
pnpm install --frozen-lockfile
pnpm build
cd examples/taro
pnpm check:playground
pnpm typecheck
pnpm build:htyf:mp --platform ios
pnpm verify:htyf
```

将 `ios` 换成 `android` 可打 Android 包。指定 `--platform both` 可依次打包两端，产物分别保存在 `dist_htyf_releases/ios/` 和 `dist_htyf_releases/android/`。最近一次成功的产物仍可在 `dist_htyf/` 找到，`pnpm verify:htyf` 检查此目录。检查压缩包内容可使用 `unzip -l dist_htyf/dist.dgz`，请保留 `dist.dgz` 文件名，以便宿主按 `app.json` 的下载地址加载。

从宿主仓库开发时，在 `apps` 根目录运行 `pnpm build:taro:mp all`。此命令分别校验和保存两端产物到 `build/htyf/ios/` 和 `build/htyf/android/`，保留原有的 `dist_htyf/`。示例已安装依赖时，可在示例目录再次运行 `pnpm verify:htyf ios` 或 `pnpm verify:htyf android`，核对包内应用版本、Taro 版本及红糖工具链版本。详见[构建流程与排查记录](../../docs/htyf-miniapp-build.md)。

`pnpm dev:htyf` 会显示 HTYF 菜单，可选择本地开发或真机调试。仅需编译独立 RN 入口时运行以下命令。

```sh
pnpm bundle:ios
pnpm bundle:android
```

输出在 `dist/ios` 和 `dist/android`。正式打包前按自己的应用信息设置 `htyf.config.json`；当前保留模板的示例 App ID 和资源域名。

## 功能与限制

示例共注册 301 个页面，包括 296 个迁移页面、2 个红糖示例、图表入口、示例目录和示例详情，默认进入“全局”页。底部菜单依次为全局、组件、接口、探索、关于。在“接口 → 界面 → 窗口”可监听胶囊位置，在窗口尺寸或方向变化后查看矩形数据与有效变化次数。在“接口 → 开放接口 → 设置”可查询隐私授权、查看当前包的隐私说明或申请同意，也可分别查询宿主系统授权和小程序授权、预先申请相机、麦克风、相册写入、精确或模糊位置、联系人和日历权限、修改已作出的选择。在“接口 → 媒体 → 视频”可输入自己有权播放的 RTMP 或 HTTPS 直播地址，主动播放、暂停、静音、切换全屏或小窗、截取画面。直播示例未预设流地址。下方的推流示例可单独预览，也可输入有权使用的 RTMP 地址，确认接收服务器后开始推流。切页或进入后台会停止采集。在“接口 → 设备 → 网络”可主动查找同一局域网内的 `_airhop-lan-v1._tcp` 服务，观察发现、离开、解析失败和停止事件。搜索最长 30 秒，退出页面时停止。网络页还可开启弱网监听，首次读取建立基准，之后在弱网状态变化时显示网络类型和新状态。该页还可启动 Wi-Fi、查询当前网络和请求连接。Android 还可刷新附近网络列表或在系统设置中手动连接。在“接口 → 设备 → 电话”可选择或新增联系人，并确认添加单次或每周日程。需要包含联系人和日历原生模块的新版宿主。在“接口 → 设备 → 屏幕”可主动开启截屏和录屏监听、查询录屏状态并试用 10 秒内容保护。在“接口 → 路由 → 小程序间跳转”可输入已添加的应用 ID 验证全屏、半屏、传参和返回，也可从菜单或按钮分享页面、复制链接。用右上角菜单添加或移除首页快捷入口后，点击“查询首页快捷入口”复查状态。在“接口 → 媒体 → 图片”选择本地图片后可按文件分享、打开图片菜单或保存到相册。在“接口 → 媒体 → 视频”选择本地视频后可按中等质量或指定帧率、码率和分辨率进行压缩。两种方式都使用原视频，可在预览后切回原视频，或通过系统分享面板分享当前视频。在“接口 → 基础 → 广告”可手动加载与展示广告。需要宿主提供已授权的广告服务。旧 RNDevManager Bundle 不能在 HTYF 直接运行，BMap 依赖浏览器，设备能力与样式仍需真机验收。详见 [迁移记录](docs/playground-migration.md) 和 [兼容差异](docs/htyf-migration-gaps.md)。
