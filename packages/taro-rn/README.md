# `@htyf-mp/taro-rn`

暴露给 `@tarojs/taro` 的 React Native 端 API。


## 音频依赖

MP3 录音通过 [@breezystack/lamejs 1.2.7](https://www.npmjs.com/package/@breezystack/lamejs/v/1.2.7) 使用 [LAME](https://lame.sourceforge.net/) 编码。依赖按 npm 包原样使用，包中声明的许可证为 [LGPL-3.0](https://www.gnu.org/licenses/lgpl-3.0.html)。替换编码库时，在本包的 `dependencies` 中指定兼容的 ESM 实现，重新安装依赖并构建运行时及宿主。宿主和示例使用各自的锁文件。发布前检查应用的第三方声明及依赖分发方式。
