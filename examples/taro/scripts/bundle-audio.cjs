const assert = require('node:assert/strict')
const vm = require('node:vm')

// 仅用于工作区刚构建的示例。只在内存中暴露本次构建的模块表，保留实际的
// Webpack 解析结果，避免在测试中通过 Node 加载另一个入口或硬编码模块编号。
module.exports = function loadAudioCodec (code) {
  const instrumented = code.replace(/__webpack_require__\.m\s*=\s*__webpack_modules__\b/,
    'globalThis.loadModule = __webpack_require__, $&')
  const context = { console, setTimeout, clearTimeout, URL, __DEV__: false }
  context.global = context.self = context
  vm.runInNewContext(instrumented, context, { timeout: 5000 })
  assert.equal(typeof context.loadModule, 'function', '无法读取 Webpack 模块表')
  const ids = Object.keys(context.loadModule.m).filter(id =>
    context.loadModule.m[id].toString().includes('MP3 encoder unavailable'))
  assert.equal(ids.length, 1, '录音模块缺失或重复')
  return context.loadModule(ids[0])
}
