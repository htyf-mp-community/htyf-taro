# @htyf-mp/taro-plugin-platform

在 Taro 项目的 `config/index.ts` 中将 `@htyf-mp/taro-plugin-platform` 加入 `plugins`，使用配套的 RN runner、supporter 和 Re.Pack 配置。业务平台判断使用 `process.env.TARO_ENV === 'htyf'`。

## 构建红糖小程序

在项目根目录配置 `htyf.config.json` 的应用名称 `name`、标识 `appid` 和 HTTP(S) 资源目录 `assetsHost`。版本来自 `package.json`。

可选字段 `envVersion` 支持 `develop`、`trial`、`release`。打包默认使用 `release`，调试固定为 `develop`。公开配置 `extConfig` 必须是 JSON 对象，页面可通过 `Taro.getExtConfigSync()` 获取。其内容会写入 app.json、压缩包和分享二维码，请勿放入凭据或私有信息。

```sh
# 交互菜单，支持本地开发、真机调试、打包及同步依赖
pnpm exec taro build --type htyf

# 非交互打包，使用当前版本，不修改 package.json
pnpm exec taro build --type htyf --non-interactive --platform ios
pnpm exec taro build --type htyf --non-interactive --platform android
pnpm exec taro build --type htyf --non-interactive --platform both
```

非交互模式也可以通过 `HTYF_BUILD_MODE=mp` 启用。交互打包可选择平台，非交互默认 iOS。`both` 仅用于发布打包，按 iOS、Android 顺序使用同一版本。每端成功后将四份文件保存至 `dist_htyf_releases/ios/` 或 `dist_htyf_releases/android/`，保留另一端的结果。`dist_htyf/` 兼容旧流程，存放最近一次打包或调试产物。调试不会更新发布目录。独立 RN 构建使用 `HTYF_BUILD_MODE=native`，保留原生入口和 `--bundle-output`、`--assets-dest` 参数。

## 产物与分享

插件检查版本化的联邦入口、App 导出及依赖清单，再生成 `dist_htyf/app.json`、`manifest.json`、`dist.dgz` 和 `qrcode.png`。生产构建只生成本地文件。分享前将配置和压缩包分别上传至 `appUrlConfig`、`zipUrl` 指定的地址，再用[红糖云服 App](https://mp.dagouzhi.com/#download) 扫码。真机调试使用本机局域网地址，调试期间需保持服务运行。

[构建流程、排查记录与验收范围](../../docs/htyf-miniapp-build.md)
