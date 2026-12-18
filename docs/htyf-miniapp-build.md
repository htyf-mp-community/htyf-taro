# Taro 构建红糖小程序

2026-12-15 验证了 Playground 1.0.20、Taro UI 1.0.6 的双端构建和 Android 宿主升级。当前使用 Taro 4.3.3、红糖工具链 0.7.13、Re.Pack 5.5.0、React 19.3.1 和 React Native 0.88.2。详见[运行时排查与验收](./htyf-runtime-audit.md)。

## 2026-12-15 工具链 0.7.13

本版修复了工作区混用 Taro 3 和 4 时的类型解析问题。CLI 的 Taro 模板和 Taro UI 红糖示例同步使用工具链 `0.7.13`。Playground 通过 `workspace:*` 引用本地包，请在独立仓库使用 pnpm，或在宿主仓库使用下方的构建命令。Yarn 1 无法解析这些工作区引用，会要求逐个选择版本。

## 2026-12-15 示例复查

曾发现分平台输出与示例目录分别残留 0.7.11 和 0.7.12 的工具链产物。现在会核对包内 `@tarojs/shared` 和 `@htyf-mp/taro-rn-supporter` 的版本。分享二维码使用远程资源地址，本地重新构建后，扫码仍可能打开线上旧包。

- 在宿主工作区中，Taro 4 的 service、helper 声明可能解析到 UI 测试依赖的 Taro 3 配置类型，触发 `cssMinimizer` 的 `TS2322`。supporter 的 TypeScript 配置现在优先使用自身声明的 Taro 类型。
- 直接在示例目录打包的结果位于 `dist_htyf/`。执行 `pnpm verify:htyf` 检查当前包，执行 `pnpm verify:htyf ios` 或 `pnpm verify:htyf android` 复查宿主命令生成的分平台包。请勿把 `dist.dgz` 改为 `dist.zip`，可直接执行 `unzip -l dist_htyf/dist.dgz` 检查内容。
- Taro UI 示例在宿主根目录使用 `pnpm build:taro-ui:mp all`。单独运行示例内的 Taro 命令还需要安装该示例的 CLI，详见 `htyf-taro-ui/examples/demo-htyf/README.md`。
- 下面记录的大小与本地模板 ZIP 来自 12 月 14 日的验证。旧 ZIP 内置本地预览包，当前示例使用各自的锁文件和配套工具链。

## 如何复现

在红糖宿主仓库 `apps` 根目录执行以下命令。第一条检查宿主共享依赖，第二条构建并校验两个平台。

```sh
pnpm shared:check
pnpm build:taro:mp all
```

可将 `all` 换成 `ios` 或 `android`，省略时只构建 iOS。每个平台的 `app.json`、`manifest.json`、`dist.dgz` 和 `qrcode.png` 分别保存在 `htyf-taro/examples/taro/build/htyf/{ios,android}/`。根命令从本地子仓库复制源码到临时目录，按独立锁文件安装并编译，以免示例的 hoisted 依赖布局与宿主的 isolated 布局互相覆盖。首次安装需要访问依赖源。

单独克隆 `htyf-taro` 时，在该仓库根目录执行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test:htyf
pnpm --dir examples/taro check:playground
pnpm --dir examples/taro typecheck
pnpm --dir examples/taro build:htyf:mp --platform ios
pnpm --dir examples/taro verify:htyf
```

直接打包支持 `--platform both`，按平台更新 `examples/taro/dist_htyf_releases/ios/` 和 `examples/taro/dist_htyf_releases/android/`。`examples/taro/dist_htyf/` 仍保留最近一次构建结果。双端发布启用 `platformZip: true` 后，宿主根据 `dist.[PLATFORM].dgz` 选择资源。在 demo 仓库将两个平台的包分别保存为 `dist.ios.dgz`、`dist.android.dgz`，保留相同的内外配置。

## 从页面到宿主

| 环节 | 关键文件 | 行为 |
| --- | --- | --- |
| 平台命令 | `packages/taro-plugin-platform/src/program.ts` | Taro 根据 `config/index.ts` 注册 `htyf`。交互打包和调试会确认并写入版本号。非交互模式读取现有版本。 |
| 标识与入口 | `packages/taro-plugin-platform/src/htyf-build.ts` | 读取 `htyf.config.json` 的 `name`、`appid`、`assetsHost` 和 `package.json` 的 `version`，生成容器名 `plugin_taro_v1_0_20`，约定暴露 `./App`。 |
| 启动编译 | `packages/taro-rn-runner/src/index.ts`、`react-native.config.js` | 通过项目自带的 RN CLI 调用 Re.Pack 的 bundle 命令。工作目录、别名和联邦参数显式传给子进程，非零退出即停止。 |
| Taro 转换 | `taro-rn-supporter/src/webpackLoader.ts`、`taro-rn-transformer` | 转换入口、路由、组件和样式。业务使用 `TARO_ENV=htyf`，保留 RN 的渲染和尺寸转换。文件优先级为目标系统、`.htyf`、`.rn`、默认实现。 |
| 联邦构建 | `examples/taro/webpack.config.mjs` | Module Federation V2 生成命名容器，入口默认导出根组件。共享库版本来自平台插件的 `shared-output.json`，原生依赖写入 `manifest.json`。 |
| 压缩与分享 | `htyf-build.ts` | 校验入口、清单、App 导出及引用的代码文件。将包内配置与资源压缩为 ZIP 格式的 `dist.dgz`，排除 source map。生成外部配置和二维码。 |
| 宿主加载 | 宿主仓库 `htyf-app/src/app-core/utils/index.tsx` | 宿主按应用 ID 和版本注册对应的 `.bundle`，调用 `loadRemote(容器名 + '/App')` 并使用默认导出。 |

`pnpm build:htyf:mp --platform android` 使用 `taro build --type htyf --non-interactive`，也可指定 `HTYF_BUILD_MODE=mp`。CI 需自行设置数字点分版本号。独立 RN 场景可用 `HTYF_BUILD_MODE=native pnpm build:htyf --platform ios`，保留 `index.js`、AppRegistry 和原生 bundle 参数。普通 RN bundle 不能直接交给红糖宿主加载。

## 本次定位与修复

| 现象 | 原因与处理 |
| --- | --- |
| 示例遗留包仅 315 字节，解压后只有 `app.json` | 旧压缩逻辑未验证联邦产物。现在每次使用空的临时目录，子进程即便返回 0 也必须产出指定文件。验证和压缩成功后才替换上次输出。 |
| 同一工程出现多个 Taro 版本 | 运行时和编译器混用 4.2.0、4.2.1，CLI 模板为 4.3.2。现统一为 4.3.3，并检查依赖、peer 版本与模板配置。 |
| 独立入口与联邦入口重复打包 | 小程序模式移除显式 RN 主入口，仅保留命名容器。用同一 Taro 4.3.3 示例比较，iOS 双入口包 10,554,878 字节，单入口包 5,278,346 字节，减少约 50%。315 字节的无效包不参与比较。 |
| 环境判断与模块解析不一致 | 修复生产环境常量和 `htyf.defineConstants` 合并。锁定 Taro API、路由、组件及 React Native 的解析位置，避免 workspace 下重复加载运行时。 |
| 调试包和二维码指向不同地址 | 先确定局域网 IP 和端口，再生成包内外配置、二维码和调试服务。发布构建使用 `assetsHost`，不会自动上传。 |

## 验收范围和发布前检查

- 本次两端校验了 296 条路由、37 项原生依赖版本、内外配置和二维码内容。可在宿主根目录执行 `pnpm preview:taro:mp`，通过 adb 转发预览 Android 包。
- `verify:htyf` 仅适用于本地可信示例。脚本执行联邦入口，检查 `init` 并调用 `get('./App')` 取得模块工厂。该检查不执行原生桥接和页面渲染。
- 本次回归通过 92 项测试，包括平台与 runner 8 项、归档检查 3 项、源码转换 8 项、样式转换 28 项、CLI 21 项、宿主加载与缓存 24 项。另有原仓库标记为 `describe.skip` 的 8 项独立原生组件用例未执行。实际调用无效平台参数时退出码为 1。
- 新项目模板在 `htyf-cli/packages/cli/_taro_temp_`。使用 `@htyf-mp/cli@0.7.20`、`@htyf-mp/taro-plugin-platform@0.7.14`、红糖 Taro 工具链 `0.7.13` 和 Taro `4.3.3`。旧插件 `0.7.11` 仍依赖 `@tarojs/service@4.2.0`，升级时请同时更新平台插件和 runner。
- 本地交付的 `taro-4.3.3-htyf-local.zip` 包含锁文件和 12 个通过归档检查的工具包。解压到其他 workspace 之外，执行 `pnpm install --frozen-lockfile --ignore-scripts` 和 `pnpm build:htyf:mp --platform ios`。独立模板的 iOS、Android 均成功打包并校验了 33 项原生依赖及联邦入口，另验证了独立 RN 的 iOS bundle。初次安装第三方依赖需要联网，安装时存在 ESLint、React 类型等 peer 版本提示。
- 真机验收可通过 `pnpm dev:htyf` 选择“真机调试”，同一局域网内分别检查 iOS、Android 的首次加载、缓存更新、Tab 切换、页面返回和原生能力。发布验证需先将配置和资源放到实际可访问的地址。
- 构建仍有 Reanimated 的动态依赖警告、Sass 旧 API 和 `@import` 弃用提示。部分 Web 伪类、规则及边框写法被 RN 样式转换忽略，需结合真机页面逐项确认。
