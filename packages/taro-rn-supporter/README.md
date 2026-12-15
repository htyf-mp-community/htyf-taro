# @htyf-mp/taro-rn-supporter

为红糖小程序的 React Native 构建提供 Taro 转换和 Webpack 配置。请与同版本的 `@htyf-mp/taro-plugin-platform`、`@htyf-mp/taro-rn-runner` 一起使用。

## 0.7.13 构建说明

本版使用 Taro 4.3.3。源码构建时，TypeScript 优先从当前包解析 Taro 配置类型，避免工作区中其他项目的 Taro 3 声明影响 `cssMinimizer` 的类型检查。

升级后请重新打包。可在新包的 `manifest.json` 中核对 `packages["@htyf-mp/taro-rn-supporter"].version`。仅检查小程序自身的版本号无法判断它用了哪一版工具链。
