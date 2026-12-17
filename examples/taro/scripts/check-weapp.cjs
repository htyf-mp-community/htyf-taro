const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const root = path.join(__dirname, '..', 'dist', 'weapp')
const json = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))
const exists = file => assert(fs.existsSync(path.join(root, file)), file)
const app = json('app.json')
const expected = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/playground/routes.ts'), 'utf8').split('=')[1])
const packages = app.subPackages || app.subpackages || []
const pages = [...app.pages, ...packages.flatMap(pkg => pkg.pages.map(p => pkg.root + '/' + p))]
assert.deepEqual(pages.sort(), expected.sort())
for (const page of pages) {
  for (const ext of ['js', 'json', 'wxml']) exists(page + '.' + ext)
  const components = json(page + '.json').usingComponents || {}
  for (const value of Object.values(components)) {
    const file = value.startsWith('/') ? value.slice(1) : path.join(path.dirname(page), value)
    for (const ext of ['js', 'json', 'wxml']) exists(file + '.' + ext)
  }
}
for (const tab of app.tabBar.list) {
  assert(app.pages.includes(tab.pagePath))
  exists(tab.iconPath)
  exists(tab.selectedIconPath)
}
assert(!app.requiredPrivateInfos.includes('getFuzzyLocation'))
exists('workers/count.js')
exists('workers/primes.js')
console.log('WeChat routes:', pages.length, 'tabs:', app.tabBar.list.length)
const sizes = { main: 0 }
for (const file of fs.readdirSync(root, { recursive: true })) {
  const stat = fs.statSync(path.join(root, file))
  if (!stat.isFile() || file.endsWith('.map')) continue
  const key = packages.find(p => file.startsWith(p.root + '/'))?.root || 'main'
  sizes[key] = (sizes[key] || 0) + stat.size
}
console.log('Package bytes:', sizes)
for (const [name, bytes] of Object.entries(sizes)) {
  assert(bytes < 2 * 1024 * 1024, name + ' exceeds 2 MiB')
}

// Catch module initialization errors before opening DevTools. This does not run page lifecycles.
const systemInfo = () => ({
  platform: 'devtools', SDKVersion: '3.17.0', pixelRatio: 2, version: '3.17.0',
  screenWidth: 390, windowWidth: 390, windowHeight: 844, language: 'zh_CN', system: 'iOS'
})
global.wx = {
  getSystemInfoSync: systemInfo, getWindowInfo: systemInfo, getDeviceInfo: systemInfo,
  getAppBaseInfo: systemInfo, canIUse: () => false, getLaunchOptionsSync: () => ({}),
  nextTick: queueMicrotask, getStorageSync: () => ''
}
let appCount = 0
let pageCount = 0
global.App = () => { appCount++ }
global.Page = () => { pageCount++ }
global.Component = () => {}
global.getCurrentPages = () => []
global.getApp = () => ({})
require(path.join(root, 'app.js'))
assert.equal(appCount, 1)
for (const page of pages) {
  const before = pageCount
  require(path.join(root, page + '.js'))
  assert.equal(pageCount, before + 1, page + ' should register one Page')
}
console.log('Registered pages in mock runtime:', pageCount)
// Lottie keeps an animation timer alive in Node.
process.exit(0)
