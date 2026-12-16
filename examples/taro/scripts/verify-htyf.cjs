// 只运行本地工作区刚生成的示例代码。此检查不会加载或执行外部下载包。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createRequire } = require('node:module')
const plugin = createRequire(require.resolve('@htyf-mp/taro-plugin-platform/package.json'))
const AdmZip = plugin('adm-zip')
const QRCode = plugin('qrcode')
const shared = plugin('./shared-output.json')
const root = path.resolve(__dirname, '..')
const platform = process.argv[2]
assert(!platform || ['ios', 'android'].includes(platform), '用法: pnpm verify:htyf [ios|android]')
const output = platform ? path.join(root, 'build/htyf', platform) : path.join(root, 'dist_htyf')
const readJson = name => JSON.parse(fs.readFileSync(path.join(output, name), 'utf8'))

async function verify() {
  const archivePath = path.join(output, 'dist.dgz')
  assert(fs.existsSync(archivePath), fs.existsSync(path.join(output, 'dist.zip'))
    ? `${output} 中只有 dist.zip，请恢复文件名 dist.dgz，否则 app.json 的下载地址会失效`
    : `缺少 ${archivePath}，请执行 ${platform ? 'pnpm build:taro:mp ' + platform : 'pnpm build:htyf:mp --platform ios'}`)
  const app = readJson('app.json')
  const config = require('../htyf.config.json')
  const pkg = require('../package.json')
  assert.equal(app.appid, config.appid)
  assert.deepEqual(app.extConfig, config.extConfig, '分发包缺少公开扩展配置或与源码不一致')
  const base = config.assetsHost.replace(/\/+$/, '')
  assert.equal(app.appUrlConfig, base + '/app.json')
  assert.equal(app.zipUrl, base + (config.platformZip ? '/dist.[PLATFORM].dgz' : '/dist.dgz'))
  assert.equal(app.version, pkg.version, '小程序版本与 package.json 不一致，请重新打包')
  const id = app.appid + '_v' + app.version.replaceAll('.', '_')
  const archive = new AdmZip(archivePath)
  assert.deepEqual(JSON.parse(archive.readAsText('app.json')), app)
  assert.equal(archive.getEntry('index.bundle'), null, '打入了独立 RN 入口')
  assert(!archive.getEntries().some(entry => entry.entryName.endsWith('.map')))
  const manifest = JSON.parse(archive.readAsText('manifest.json'))
  assert.deepEqual(manifest, readJson('manifest.json'))
  const taro = manifest.packages['@tarojs/shared']?.version
  const supporter = manifest.packages['@htyf-mp/taro-rn-supporter']?.version
  assert.equal(taro, pkg.devDependencies['@tarojs/cli'], '包内 Taro 版本与示例 CLI 不一致')
  assert.equal(supporter, require('@htyf-mp/taro-rn-supporter/package.json').version, '包内红糖工具链与当前安装版本不一致')
  const native = Object.values(manifest.packages).filter(dep => dep.nativeModule)
  assert(native.some(dep => dep.name === 'react-native'))
  for (const dep of native) assert.equal(dep.version, shared[dep.name], dep.name)
  const url = 'https://mp.dagouzhi.com/share?data=' + encodeURIComponent(JSON.stringify(app))
  const qr = await QRCode.toBuffer(url, { scale: 6, margin: 4 })
  assert.deepEqual(fs.readFileSync(path.join(output, 'qrcode.png')), qr)

  const code = archive.readAsText(id + '.bundle')
  assert.equal((code.match(/\.setSiblingWrapper=function\(/g) || []).length, 1,
    '页面容器、位置面板及其他弹层必须在当前包内共用同一份 RootSiblings')
  const lazy = archive.getEntries().filter(file => /^htyf-lazy-[a-f0-9]{16}\.chunk\.bundle$/.test(file.entryName))
  const card = lazy.find(file => archive.readAsText(file).includes('取件柜已就绪'))
  assert(card && !code.includes('取件柜已就绪'), '取件卡应独立于主入口')
  assert(code.includes(card.entryName.split('.')[0]), '主入口缺少取件卡的异步加载函数')
  assert(archive.readAsText(card).includes('globalThis.webpackChunk'), '异步组件必须注册到当前小程序的沙盒')
  const worker = lazy.find(file => archive.readAsText(file).includes('workers/primes.js'))
  assert(worker && worker !== card && !code.includes('workers/primes.js'), 'Worker 模块应单独打包')
  assert(archive.readAsText(worker).includes('workers/count.js'), 'Worker 分包缺少入口')
  assert(code.includes(worker.entryName.split('.')[0]), '主入口缺少 Worker 分包加载函数')
  const routes = fs.readFileSync(path.join(root, 'src/playground/routes.ts'), 'utf8')
  const pages = JSON.parse(routes.slice(routes.indexOf('=') + 1))
  for (const page of pages) assert(code.includes(page), page)
  // 走宿主使用的 MF2 请求名。工厂求值依赖原生运行时，留给宿主验收。
  const context = { console, setTimeout, clearTimeout, URL, __DEV__: false }
  context.global = context.self = context
  const instrumented = code.replace(/__webpack_require__\.m\s*=\s*__webpack_modules__\b/,
    'globalThis.loadExampleModule = __webpack_require__, $&')
  vm.runInNewContext(instrumented, context, { filename: id + '.bundle', timeout: 5000 })
  assert.equal(typeof context[id].init, 'function')
  assert.equal(typeof (await context[id].get('./App')), 'function')
  // Older webpack rules accept .wxs as JS but skip the per-page factory.
  // Execute the shipped module and its dependency to detect that case.
  const load = context.loadExampleModule
  const shipped = marker => {
    const ids = Object.keys(load.m).filter(key => load.m[key].toString().includes(marker))
    assert.equal(ids.length, 1, '视图脚本模块缺失或重复 ' + marker)
    return load(ids[0])
  }
  const { ScriptPage } = shipped('WXS page has been unloaded')
  const factory = shipped('#ticket-code')
  assert.equal(typeof factory, 'function', 'WXS 文件未经过红糖编译器')
  const first = new ScriptPage(), second = new ScriptPage()
  assert.equal(first.load(factory).ticket(7), '取件号 07')
  assert.notEqual(first.load(factory), second.load(factory), 'WXS 模块跨页面共享')
  first.dispose()
  second.dispose()
  const encoder = require('./bundle-audio.cjs')(code).createEncoder(44100, 1, 128000)
  encoder.encode(new Int16Array(1152), () => {})
  assert(encoder.flush().length > 0, '示例包无法编码 MP3')
  console.log(`${id} 通过校验，Taro ${taro}，红糖工具链 ${supporter}，${pages.length} 个页面，${native.length} 个原生依赖`)
}

verify().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
