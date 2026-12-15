# Taro 转红糖小程序功能排查

2026-12-15 在 macOS、Node 24.22.2、pnpm 10.29.3 和 Android API 36 模拟器验证。宿主为本机红糖 release APK 2.3.3（915）。本次使用 Taro 4.3.3、红糖工具链 0.7.13 工作区源码、React 19.3.1、React Native 0.88.2 和 Re.Pack 5.5.0。源码修复尚未发布到 npm。

## 选包与复现

在宿主仓库 `apps` 根目录执行以下命令，两个示例共用本地工具链和独立的 hoisted 锁文件。

```sh
pnpm shared:check
pnpm build:taro:mp all
pnpm build:taro-ui:mp all
```

| 示例 | 版本 | 产物目录 | 包内路由 | 校验的原生依赖 |
| --- | --- | --- | ---: | ---: |
| Playground | 1.0.20 | `htyf-taro/examples/taro/build/htyf/{ios,android}/` | 296 | 37 |
| Taro UI | 1.0.6 | `htyf-taro-ui/examples/demo-htyf/build/htyf/{ios,android}/` | 53 | 34 |

每个目录都应包含 `app.json`、`manifest.json`、`dist.dgz`、`qrcode.png`。四份包分别验证了版本、内外配置、原生共享清单、联邦入口、页面路径和二维码。页面计数表示路由在包内可查。Android 交互覆盖下表所列场景，iOS 本机无可用模拟设备。

直接在示例目录执行 `pnpm build:htyf:mp --platform android` 只替换该示例的 `dist_htyf/`。宿主根命令保留该目录。Playground 引用本仓库工作区包，UI 示例单独安装时使用已经发布的红糖包。即使版本号相同，本地未发布的运行时改动也只有通过根命令构建的 UI 包会带上。

本次两个示例的 `dist_htyf/` 原来都留有工具链 0.7.12 生成的旧包，已分别重新打包并校验。UI 直接构建的 Android 包有 33 项原生依赖，宿主根命令构建的包多出 `expo-sensors`。可检查 `manifest.json` 区分这两份同版本产物。测试切换来源时还需要留意宿主对同一应用版本的缓存。

## 从源码到宿主

1. Taro CLI 加载 `taro-plugin-platform`，读取应用 ID、应用版本和资源目录。非交互打包使用现有版本。RN 独立启动保留 AppRegistry，红糖包通过 Module Federation 暴露默认根组件 `./App`。
2. `taro-rn-runner` 启动 Re.Pack，`taro-rn-supporter` 解析别名、平台后缀并注入转换器。入口收集主包和分包页面，注册导航和全局样式。分包路由目前一同编入远程容器，未实现按需下载分包。
3. `htyf-build.ts` 检查容器名、入口文件、联邦清单和引用资源，生成压缩包、下载配置与分享二维码。宿主根据应用 ID 和版本计算容器名，例如 `plugin_taro_v1_0_20`。
4. 宿主从 `appUrlConfig` 拉取配置，按需下载 `zipUrl`，在沙盒里挂载 App。MPCore 不传 React 启动 props，红糖启动路径和参数来自 SDK。原生调用显式传入的 `initPath` 和 `initParams` 优先。

## 复现与修复

| 现象 | 定位及改动 | 验证结果 |
| --- | --- | --- |
| 依赖安装偶发退出 | pnpm hoisted 安装在重命名嵌套 `node_modules/_tmp_*` 时抛出 `ERR_PNPM_ENOENT`。根脚本只针对该错误重试一次 | 构建 UI 1.0.3 时实际触发，重试后两个平台均通过 |
| UI 声明 0.7.13，实际仍用 0.7.12 | 独立安装的默认镜像对红糖 0.7.13 返回 404。为 `@htyf-mp` 配置 npm 官方源。CLI 模板及 UI 打包前校验固定版本 | 按原锁文件更新 12 个包，旧版依赖会被检查脚本拦截 |
| 构建跨项目或分包时路由、样式异常 | 避免改写原配置，按项目和入口刷新缓存，统一绝对路径，隔离页面变量和样式绑定 | 识别重名、重复或未注册 Tab。转换器 10 项通过 |
| 入口页或启动查询参数错误 | 去除首次启动路由缓存，统一启动回调、栈和标签的初始页选择，补充 `getLaunchOptionsSync` | 覆盖重新启动、非首页标签、普通页深链与参数合并的自动化测试 |
| 跳转失败仍报告成功 | 校验导航就绪状态、目标页、标签类型和返回层数，支持相对路径，重启使用单次 reset | 回归检查回调、Promise、未知路径与 `onPageNotFound` |
| 重定向后栈底页消失 | 宿主全局启用了离屏冻结，隐藏页面时会清理挂载效果。Taro 默认关闭 `freezeOnBlur`，仍可显式覆盖。修正 hook 绑定和卸载清理 | Android 实测进入路由页、推入、替换、返回依次为 2、3、3、2 层。修复前替换后只剩 2 层 |
| 同名存储键跨应用可见 | 宿主传 `appId`，旧实现只读 `appid`，日志显示写入 `mmkv.default`。现兼容两个字段并可回退到构建 ID，补齐五个同步存储 API | 自动测试验证应用间同名键隔离、同步与异步互读、删除及清空范围。Android 验证写入、读取和删除 |
| 传感器启动成功却没有数据 | 加速计、陀螺仪、设备方向原生订阅被注释。接入宿主已有的 `expo-sensors`，启动时检查可用性和权限，停止时释放订阅 | 自动测试覆盖数据回调、重复启动、取消订阅、权限被拒和启动过程中停止。Android 模拟器实测三类数据，拒绝设备方向权限会提示失败，重试授权后可收到角度值。示例退出时清理监听 |
| UI 能进入页面但内容空白 | 原 RN 版 Accordion、Indexes、Calendar、SwipeAction 只返回空 View。增加四个 `.htyf.tsx` 实现和包内检查，修正示例布局与状态绑定 | Android 验证展开列表、跨年翻月与选日、从 A 跳到 M、左滑和点击后自动关闭 |

本次分项回归共通过 522 项测试，包括构建和平台 10 项、运行时与路由 13 项、包检查 3 项、转换器 10 项、样式转换 28 项、RN 接口 43 项、Taro UI 363 项、UI 打包 6 项、宿主加载及缓存 24 项和 CLI 22 项。另通过 Playground 类型检查、296 条路由与 528 个源码文件检查，以及宿主共享依赖检查。

### 存储与生命周期注意事项

保留默认库历史数据。旧键缺少可靠的应用归属，新版本不会自动将它们复制到某个小程序，升级后可能需要重新登录或生成缓存。Taro 异步与同步 API 共用按应用分开的 MMKV 数据，不承诺与 SDK 的其他存储封装互读。关闭离屏冻结后页面仍保持挂载，长期运行的计时器和订阅应在页面隐藏时暂停。

### 版本与下载

- 已在同一个 Android 宿主中先装 1.0.19 和 1.0.2，再分别打开 1.0.20 和 1.0.3。两次升级均重新请求配置和压缩包，随后同版本再次打开 Playground 只请求配置。非交互构建不会自动递增应用版本。
- 测试用本机临时 HTTP 服务和 `adb reverse`。仅将服务内存副本中内外层配置的下载地址指向本机，保留实际 bundle、清单、应用 ID 和版本。没有修改设备安全策略或上传包。可在宿主根目录通过 `pnpm preview:taro:mp` 或 `pnpm preview:taro-ui:mp` 复现。先构建 Android 包，再执行预览命令打印的端口转发和启动命令。分享二维码使用远程 `assetsHost`，本地构建不会自动更新线上地址。
- 2026-12-15 实测 Playground 旧 COS 配置仍为 1.0.15，UI 旧 GitHub 配置返回 404。`demo` 仓库在 0f1e26e 删除了这两个目录，删除前 UI 版本为 1.0.5，因此最终发布包提高到 1.0.6。旧版 UI 1.0.3 为本次中间测试版本。
- 两个示例都在 `htyf.config.json` 启用 `platformZip`，指向 `demo` 仓库 `v2/plugin_taro/latest/` 和 `v2/plugin_taro_ui/latest/`。每个目录放一份 `app.json` 和 `manifest.json`，核对两个平台的清单内容相同后，将各自的 `dist.dgz` 分别保存为 `dist.ios.dgz` 和 `dist.android.dgz`。宿主按系统替换下载地址中的 `[PLATFORM]`。在 demo 递增源版本并运行 `node index.js`，更新二维码、README 和应用索引。仅本地提交时线上资源仍保持原状。未启用这个选项的项目及本地调试服务仍使用 `dist.dgz`。
- Android release 宿主默认只允许本机回环 HTTP。使用本地插件的调试菜单时，可运行 `HTYF_DEBUG_LOOPBACK=1 pnpm build:htyf --platform android`，选择真机调试并按控制台端口运行 `adb reverse tcp:端口 tcp:端口`。调试菜单会询问并写入应用版本。默认局域网模式保留。回环模式的服务、配置与二维码经自动测试核对。

## 仍需验证的能力

- `canIUse` 依据导出清单检查顶层 API，并排除已知占位项。当前不支持 `createSelectorQuery`、`getFileSystemManager`、`getUserProfile`、`onUserCaptureScreen` 和 `offUserCaptureScreen`。能力判断未细分到组件属性、API 参数或权限状态。
- `request.abort`、相机实时帧和变焦、视频弹幕等仍有限制。旧 RNDevManager Bundle、浏览器 BMap 和 DOM 选择器需另行适配。
- UI 四个组件验证了示例中的基础交互。自定义样式、长列表性能、复杂手势嵌套、无障碍与 iOS 表现仍需专项验收。
- Sass 旧接口、部分 Web 选择器及样式转换仍有警告，Webpack 报告 Reanimated 的 jestUtils 动态 require。模拟器还报告了宿主内购服务连接失败。相机、定位、媒体权限、支付和真实设备性能尚未验收。

完整命令和原始构建流程见[构建记录](./htyf-miniapp-build.md)。
