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
const output = path.join(root, 'dist_htyf')

async function verify() {
  const app = require('../dist_htyf/app.json')
  const config = require('../htyf.config.json')
  assert.equal(app.appid, config.appid)
  assert.equal(app.version, require('../package.json').version)
  const id = app.appid + '_v' + app.version.replaceAll('.', '_')
  const archive = new AdmZip(path.join(output, 'dist.dgz'))
  assert.deepEqual(JSON.parse(archive.readAsText('app.json')), app)
  assert.equal(archive.getEntry('index.bundle'), null, '打入了独立 RN 入口')
  assert(!archive.getEntries().some(entry => entry.entryName.endsWith('.map')))
  const manifest = JSON.parse(archive.readAsText('manifest.json'))
  assert.deepEqual(manifest, require('../dist_htyf/manifest.json'))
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
  console.log(`${id} 通过校验，${pages.length} 个页面，${native.length} 个原生依赖`)
}

verify().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
