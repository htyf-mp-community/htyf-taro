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

示例包含 296 条页面路由，默认进入“全局”页。底部菜单依次为全局、组件、接口、探索、关于。旧 RNDevManager Bundle 不能在 HTYF 直接运行，BMap 依赖浏览器，设备能力与样式仍需真机验收。详见 [迁移记录](docs/playground-migration.md) 和 [兼容差异](docs/htyf-migration-gaps.md)。
