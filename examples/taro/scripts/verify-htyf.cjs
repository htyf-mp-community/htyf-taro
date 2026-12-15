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
  const routes = fs.readFileSync(path.join(root, 'src/playground/routes.ts'), 'utf8')
  const pages = JSON.parse(routes.slice(routes.indexOf('=') + 1))
  for (const page of pages) assert(code.includes(page), page)
  // 走宿主使用的 MF2 请求名。工厂求值依赖原生运行时，留给宿主验收。
  const context = { console, setTimeout, clearTimeout, URL, __DEV__: false }
  context.global = context.self = context
  vm.runInNewContext(code, context, { filename: id + '.bundle', timeout: 5000 })
  assert.equal(typeof context[id].init, 'function')
  assert.equal(typeof (await context[id].get('./App')), 'function')
  console.log(`${id} 通过校验，Taro ${taro}，红糖工具链 ${supporter}，${pages.length} 个页面，${native.length} 个原生依赖`)
}

verify().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
