# HTYF Taro Playground

从 Taro Playground v1.11.0 迁移的独立示例，保留源项目的功能页面和分类菜单。页面、资源和适配器保存在 `src/playground/`。

本示例从 `taro-ui/examples/demo-htyf` 移入，保留独立的工程骨架和已验证的 HTYF 构建配置；不依赖 taro-ui 仓库或其 node_modules。它加入仓库根 pnpm workspace，`@htyf-mp/*` 通过 `workspace:*` 引用 `packages/` 中对应包，统一使用根 `pnpm-lock.yaml`。示例保持 `private: true`，不参与包发布。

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

将 `ios` 换成 `android` 可打 Android 包。示例目录直接打包会替换 `dist_htyf/`，`pnpm verify:htyf` 检查此目录。检查压缩包内容可使用 `unzip -l dist_htyf/dist.dgz`，请保留 `dist.dgz` 文件名，以便宿主按 `app.json` 的下载地址加载。

从宿主仓库开发时，在 `apps` 根目录运行 `pnpm build:taro:mp all`。此命令分别校验和保存两端产物到 `build/htyf/ios/` 和 `build/htyf/android/`，保留原有的 `dist_htyf/`。示例已安装依赖时，可在示例目录再次运行 `pnpm verify:htyf ios` 或 `pnpm verify:htyf android`，核对包内应用版本、Taro 版本及红糖工具链版本。详见[构建流程与排查记录](../../docs/htyf-miniapp-build.md)。

`pnpm dev:htyf` 会显示 HTYF 菜单，可选择本地开发或真机调试。仅需编译独立 RN 入口时运行以下命令。

```sh
pnpm bundle:ios
pnpm bundle:android
```

输出在 `dist/ios` 和 `dist/android`。正式打包前按自己的应用信息设置 `htyf.config.json`；当前保留模板的示例 App ID 和资源域名。

## 功能与限制

示例包含 296 个迁移页面和 2 个红糖示例，默认进入“全局”页。底部菜单依次为全局、组件、接口、探索、关于。在“接口 → 界面 → 窗口”可监听胶囊位置，在窗口尺寸或方向变化后查看矩形数据与有效变化次数。在“接口 → 开放接口 → 设置”可查询隐私授权、查看当前包的隐私说明或申请同意，也可分别查询宿主系统授权和小程序授权、预先申请相机、麦克风、相册写入、精确或模糊位置、联系人和日历权限、修改已作出的选择。在“接口 → 媒体 → 视频”可输入自己有权播放的 RTMP 或 HTTPS 直播地址，主动播放、暂停、静音、切换全屏或小窗、截取画面。直播示例未预设流地址。下方的推流示例可单独预览，也可输入有权使用的 RTMP 地址，确认接收服务器后开始推流。切页或进入后台会停止采集。在“接口 → 设备 → 网络”可主动查找同一局域网内的 `_airhop-lan-v1._tcp` 服务，观察发现、离开、解析失败和停止事件。搜索最长 30 秒，退出页面时停止。网络页还可开启弱网监听，首次读取建立基准，之后在弱网状态变化时显示网络类型和新状态。该页还可启动 Wi-Fi、查询当前网络和请求连接。Android 还可刷新附近网络列表或在系统设置中手动连接。在“接口 → 设备 → 电话”可选择或新增联系人，并确认添加单次或每周日程。需要包含联系人和日历原生模块的新版宿主。在“接口 → 设备 → 屏幕”可主动开启截屏和录屏监听、查询录屏状态并试用 10 秒内容保护。在“接口 → 路由 → 小程序间跳转”可输入已添加的应用 ID 验证全屏、半屏、传参和返回，也可从菜单或按钮分享页面、复制链接。用右上角菜单添加或移除首页快捷入口后，点击“查询首页快捷入口”复查状态。在“接口 → 媒体 → 图片”选择本地图片后可按文件分享、打开图片菜单或保存到相册。在“接口 → 媒体 → 视频”选择本地视频后可按中等质量或指定帧率、码率和分辨率进行压缩。两种方式都使用原视频，可在预览后切回原视频，或通过系统分享面板分享当前视频。在“接口 → 基础 → 广告”可手动加载与展示广告。需要宿主提供已授权的广告服务。旧 RNDevManager Bundle 不能在 HTYF 直接运行，BMap 依赖浏览器，设备能力与样式仍需真机验收。详见 [迁移记录](docs/playground-migration.md) 和 [兼容差异](docs/htyf-migration-gaps.md)。
