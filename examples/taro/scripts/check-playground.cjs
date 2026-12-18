/** 校验源页面映射、HTYF 平台文件、静态依赖和新适配器行为。 */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const source = path.join(root, 'src/playground')
// 独立示例使用已提交的迁移清单。拆分仓库前已移除源项目首页。
const inventory = fs.readFileSync(path.join(root, 'docs/playground-migration.md'), 'utf8')
const sourceRoutes = [...inventory.matchAll(/→ `(playground\/pages\/[^`]+)`/g)].map(match => match[1])
  .filter(route => route !== 'playground/pages/home/index')
assert.equal(sourceRoutes.length, 296, 'source route inventory changed')
const routesText = fs.readFileSync(path.join(source, 'routes.ts'), 'utf8')
const routes = JSON.parse(routesText.slice(routesText.indexOf('=') + 1))
const failures = []
const chartPages = new Set()
const suffixes = ['', '.htyf.tsx', '.htyf.ts', '.htyf.scss', '.tsx', '.ts', '.js', '.json', '.scss', '/index.htyf.tsx', '/index.htyf.ts', '/index.tsx', '/index.ts', '/index.js']
const resolve = p => suffixes.some(ext => fs.existsSync(p + ext) && fs.statSync(p + ext).isFile())
const files = fs.readdirSync(source, { recursive: true }).filter(f => fs.statSync(path.join(source, f)).isFile())
assert.equal(new Set(routes).size, routes.length, 'duplicate routes')
for (const route of sourceRoutes) assert(routes.includes(route), 'missing source route: ' + route)
for (const route of routes) assert(resolve(path.join(root, 'src', route)), 'missing page: ' + route)
for (const file of files) {
  assert(!file.includes('.rn.'), 'HTYF business file still uses .rn: ' + file)
  if (!/\.[jt]sx?$/.test(file)) continue
  const absolute = path.join(source, file)
  const content = fs.readFileSync(absolute, 'utf8')
  const ast = ts.createSourceFile(absolute, content, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  let chartPrefix
  for (const diagnostic of ast.parseDiagnostics) failures.push(`${file}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`)
  function visit(node) {
    // A menu can point to an existing file that is absent from the registered pages.
    if (file === 'pages/explore/charts/entry.tsx' && ts.isVariableDeclaration(node) &&
        node.name.getText(ast) === 'prefix' && node.initializer && ts.isStringLiteral(node.initializer)) {
      chartPrefix = node.initializer.text
    }
    if (ts.isPropertyAssignment(node) && ['page', 'url'].includes(node.name.getText(ast))) {
      const target = node.initializer
      let url
      if (ts.isStringLiteralLike(target)) url = target.text
      if (chartPrefix && ts.isTemplateExpression(target) && target.templateSpans.length === 1 &&
          target.templateSpans[0].expression.getText(ast) === 'prefix') {
        url = chartPrefix + target.templateSpans[0].literal.text
        chartPages.add(url)
      }
      const page = url?.split('?')[0].replace(/^\//, '')
      if (page?.startsWith('playground/pages/') && !routes.includes(page)) failures.push(`${file}: unregistered page ${page}`)
    }
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const name = node.moduleSpecifier?.text
      if (name?.startsWith('.') && !resolve(path.resolve(path.dirname(absolute), name))) failures.push(`${file}: unresolved ${name}`)
      if (name?.startsWith('@/')) failures.push(`${file}: source alias ${name}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
}
assert.deepEqual(failures, [])
assert.deepEqual(chartPages, new Set(routes.filter(route => route.startsWith('playground/pages/explore/charts/pages/'))),
  'registered chart missing from the live menu')

function loadSource(file, imports = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React }
  }).outputText
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', 'React', code)(id => imports[id] ?? {}, mod, mod.exports, imports.react)
  return mod.exports
}

function checkTabs() {
  const config = loadSource(path.join(root, 'src/app.config.ts'), {
    './playground/routes': { playgroundPages: routes },
    './playground/tabs': loadSource(path.join(source, 'tabs.ts'))
  }).default
  assert.equal(config.pages[0], 'playground/pages/global/index', 'global tab must remain the launch page')
  assert(!config.pages.includes('pages/playground/index'), 'extra landing menu must not return')
  const sourceTabs = [
    ['全局', 'global', 'cycle'],
    ['组件', 'components', 'components'], ['接口', 'apis', 'ring'],
    ['探索', 'explore', 'painted-eggshell'], ['关于', 'about', 'user']
  ]
  assert.deepEqual(config.tabBar.list, sourceTabs.map(([text, page, icon]) => ({
    text, pagePath: `playground/pages/${page}/index`,
    iconPath: `./playground/assets/iconpark/${icon}.png`,
    selectedIconPath: `./playground/assets/iconpark/${icon}_selected.png`
  })))
  assert.equal(config.tabBar.color, '#52627c')
  assert.equal(config.tabBar.selectedColor, '#3159cf')
  for (const item of config.tabBar.list) {
    assert(routes.includes(item.pagePath))
    for (const key of ['iconPath', 'selectedIconPath']) assert(fs.existsSync(path.join(root, 'src', item[key])))
  }
  for (const file of files.filter(f => /\.[jt]sx?$/.test(f))) {
    const content = fs.readFileSync(path.join(source, file), 'utf8')
    assert(!content.includes('PlaygroundTabs'), 'inline menu must not return: ' + file)
    assert(!/platform\/tabs['"]/.test(content), 'local tab API must not return: ' + file)
  }
}
function checkChartPaths() {
  // Skia 2.14 exposes immutable paths. Rebuilding a line must not mutate a previous frame.
  const file = path.join(path.dirname(require.resolve('@wuba/react-native-echarts/package.json')), 'src/skia/SkiaPathRebuilder.ts')
  const Skia = {
    Path: { Make: () => Object.freeze([]) },
    PathBuilder: { Make: () => ({
      points: [],
      reset() { this.points = [] },
      moveTo(x, y) { this.points.push([x, y]) },
      lineTo(x, y) { this.points.push([x, y]) },
      build() { return Object.freeze(this.points.slice()) }
    }) }
  }
  const Rebuilder = loadSource(file, { '@shopify/react-native-skia': { Skia } }).default
  const builder = new Rebuilder()
  builder.reset()
  builder.moveTo(1, 2)
  builder.lineTo(3, 4)
  const first = builder.getPath()
  builder.reset()
  assert.deepEqual(first, [[1, 2], [3, 4]])
  assert.deepEqual(builder.getPath(), [])
}

function checkFormReset() {
  const file = path.join(source, 'pages/components/pages/form/form.tsx')
  const PageForm = loadSource(file, { react: { default: require('react') } }).default
  const form = new PageForm({})
  form.setState = patch => Object.assign(form.state, patch)
  const initial = structuredClone(form.state)
  form.onHandleSwitchChange({ detail: { value: true } })
  form.onCheckChange({ detail: { value: [initial.checkItems[0].key] } })
  form.handleDateChange({ detail: { value: '2026-01-02' } })
  form.onHandleChange({ detail: { value: 'draft' } })
  form.formReset()
  assert.deepEqual(form.state, initial, 'Reset must restore all controlled fields')
}

// Exercise the examples' event handlers without launching a native container.
// Keep the same module on remount so mutations to shared option lists are visible.
function checkFormExamples() {
  function example(name) {
    const controls = []
    let state = []
    let hook
    const react = {
      useState(initial) {
        const i = hook++
        if (!(i in state)) state[i] = initial
        return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next }]
      },
      createElement(type, props, ...children) {
        const element = { ...props, tag: type, children: children.flat() }
        controls.push(element)
        return element
      }
    }
    const Page = loadSource(path.join(source, 'pages/components/pages', name, name + '.tsx'), {
      react, '@tarojs/components': new Proxy({}, { get: (_, key) => key })
    }).default
    return (remount = false) => {
      hook = controls.length = 0
      if (remount) state = []
      Page()
      return type => controls.filter(control => control.tag === type)
    }
  }

  for (const [control, initial, changed] of [
    ['Radio', ['中国'], '日本'], ['Checkbox', ['中国', '法国'], ['中国', '巴西', '法国']]
  ]) {
    const render = example(control.toLowerCase())
    const checked = page => page(control).filter(item => item.checked && item.value !== '选中').map(item => item.value)
    const page = render()
    assert.deepEqual(checked(page), initial)
    page(control + 'Group')[0].onChange({ detail: { value: changed } })
    assert.deepEqual(checked(render()), [changed].flat())
    assert.deepEqual(checked(render(true)), initial, control + ' leaked a choice across mounts')
  }
  const toggle = example('switch')
  toggle()('Switch').at(-1).onChange({ detail: { value: false } })
  assert.equal(toggle()('Switch').at(-1).checked, false)
  const slider = example('slider')
  slider()('Slider')[0].onChange({ detail: { value: 80 } })
  slider()('Button')[0].onClick()
  assert.deepEqual(slider()('Slider').map(control => control.value), [80, 50, 100, 50, 100])
  slider()('Slider').at(-1).onChanging({ detail: { value: 35 } })
  assert.equal(slider()('Slider').at(-1).value, 35)
  slider()('Slider').at(-1).onChange({ detail: { value: 0 } })
  assert.equal(slider()('Slider').at(-1).value, 0)
  const wheel = example('picker-view')
  for (const [year, days] of [[2, 29], [1, 28]]) {
    wheel()('PickerView')[0].onChange({ detail: { value: [year, 1, 30] } })
    const page = wheel()
    assert.deepEqual(page('PickerView')[0].value, [year, 1, days - 1])
    assert.equal(page('PickerViewColumn')[2].children.length, days)
  }
}

async function checkStorage() {
  const data = new Map([['host:key', 'keep'], ['playground:storage-demo:demo', 'value']])
  const native = {
    getStorageInfo: o => o.success({ keys: [...data.keys()], currentSize: 1, limitSize: 100 }),
    setStorage: o => { data.set(o.key, o.data); return Promise.resolve({ errMsg: 'setStorage:ok' }) },
    getStorage: o => Promise.resolve({ data: data.get(o.key) }),
    removeStorage: o => { data.delete(o.key); return Promise.resolve({ errMsg: 'removeStorage:ok' }) }
  }
  const api = loadSource(path.join(source, 'platform/storage.ts'), { '@tarojs/taro': { default: native } }).storageApi
  await api.setStorage({ key: 'another', data: 'test' })
  assert.equal((await api.getStorage({ key: 'another' })).data, 'test')
  assert.deepEqual((await api.getStorageInfo()).keys, ['demo', 'another'])
  await api.clearStorage()
  assert.equal(data.get('host:key'), 'keep')
  assert.equal(data.size, 1)
}

// Compare the actual names, so swapping two methods cannot pass a count-only check.
function platformDeclarations() {
  const rootTypes = path.resolve(root, '../../node_modules')
  const taroTypes = path.join(rootTypes, '@tarojs/taro/types')
  const wx = new Set(), weapp = new Set()
  const read = file => ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  function collect(file, iface, names) {
    function walk(node) {
      if (ts.isInterfaceDeclaration(node) && node.name.text === iface) {
        for (const member of node.members) {
          if (!ts.isMethodSignature(member) &&
              !(ts.isPropertySignature(member) && member.type && ts.isFunctionTypeNode(member.type))) continue
          const name = member.name.text
          const supported = ts.getJSDocTags(member).filter(tag => tag.tagName.text === 'supported')
          // 4.3.3 contains a malformed JSDoc before hideLoading.
          const leading = member.getFullText().slice(0, member.getLeadingTriviaWidth())
          const doc = leading.slice(leading.lastIndexOf('/**'))
          if (iface === 'Wx' || supported.some(tag => /\bweapp\b/.test(String(tag.comment))) ||
              (doc.includes('/wx.' + name + '.html') && /@supported[^\n]*\bweapp\b/.test(doc))) names.add(name)
        }
      }
      ts.forEachChild(node, walk)
    }
    walk(read(file))
  }
  collect(path.join(rootTypes, 'miniprogram-api-typings/types/wx/lib.wx.api.d.ts'), 'Wx', wx)
  for (const ref of read(path.join(taroTypes, 'taro.api.d.ts')).referencedFiles) {
    collect(path.join(taroTypes, ref.fileName), 'TaroStatic', weapp)
  }
  return { wx, weapp }
}

async function checkDemos() {
  const folder = path.join(source, 'pages/demos')
  const read = file => fs.readFileSync(file, 'utf8')
  const parse = file => ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true)
  const catalog = loadSource(path.join(folder, 'catalog.ts'))
  const platforms = loadSource(path.join(folder, 'platforms.ts'))
  const { matches, matchingMethods, search, destination } = loadSource(path.join(folder, 'Library.tsx'), {
    './catalog': catalog, './platforms': platforms
  })
  const platformRows = Object.keys(platforms.externalExamples)
  assert.equal(platformRows.length, 22)
  await require('./check-platform.cjs')(folder, loadSource, platforms)
  const { wx, weapp } = platformDeclarations()
  for (const [filter, prefix, declared] of [['微信 Wx', 'wx.', wx], ['Taro 微信端', 'Taro.', weapp]]) {
    const result = search(true, '', filter)
    const names = [...result.groups.flatMap(s => s.rows.flatMap(r => r.names)), ...result.platformRows]
    assert.equal(names.length, declared.size)
    assert.deepEqual(new Set(names), declared, filter + ' declarations drifted')
    for (const name of names) {
      const found = search(true, prefix + name, '全部')
      assert(found.platformRows.includes(name) || found.groups.some(g => g.rows.some(r => r.names.includes(name))), name)
    }
  }
  assert.deepEqual(search(true, 'wx.getRenderer', '全部').platformRows, [])
  for (const query of ['WX。REQUEST', ' wx ． request（） ', 'Taro。request()']) {
    assert(search(true, query, '全部').groups[0].rows[0].names.includes('request'), query)
  }
  assert.deepEqual(search(true, 'wx。getRenderer', '全部').platformRows, [])
  assert(search(true, 'Taro.VideoContext.seek', '全部').groups.some(s => s.rows.some(r => r.methods.includes('VideoContext.seek'))))
  assert.equal(new Set(catalog.apis.filter(g => g.route.includes('device/network')).map(destination)).size, 6)
  for (const [id, terms] of Object.entries({
    nfc: ['NFC', '读卡', 'NFC 标签', 'Ndef.writeNdefMessage', 'Taro.NfcA.getAtqa', 'IsoDep.getHistoricalBytes'],
    wifi: ['Wi-Fi', 'Wi‑Fi', 'WiFi', '无线网络', 'Taro.connectWifi'],
    video: ['视频编辑', '剪辑视频', '视频剪辑', '视频压缩', 'wx.openVideoEditor'],
    ble: ['BLE', '蓝牙扫描', '蓝牙连接', '扫码连接', '双机互联', 'Taro.getBLEDeviceServices'],
    peripheral: ['BLE外设', '蓝牙广播', 'BLEPeripheralServer.addService'],
    beacon: ['蓝牙信标', 'iBeacon']
  })) {
    for (const term of terms) {
      const { groups } = search(true, term, '全部')
      assert(groups.some(g => g.rows.some(r => destination(r.group) === catalog.featureURL(id))), 'missing ' + term)
    }
  }
  assert.deepEqual(catalog.shortcuts.map(([, id]) => id), ['nfc', 'video', 'ble', 'wifi'])
  assert.equal(new Set(catalog.shortcuts.map(([, id]) => catalog.featureURL(id))).size, 4)
  const registry = parse(path.join(folder, 'example.tsx')).statements
    .filter(ts.isVariableStatement).flatMap(s => [...s.declarationList.declarations])
    .find(d => d.name.getText() === 'panels').initializer.properties.map(item => item.name.getText())
  const groups = [...catalog.apis, ...catalog.extensions, ...catalog.components]
  assert.deepEqual(new Set(groups.map(g => g.panel).filter(Boolean)), new Set(registry))
  for (const group of groups) {
    assert(routes.includes(group.route.slice(1)), 'unregistered demo: ' + group.route)
    assert.deepEqual(matches(group, group.title), group.names)
    for (const name of group.names) assert(matches(group, ' ' + name.toUpperCase() + ' ').includes(name))
  }
  for (const [factory, methods] of Object.entries(catalog.objectMethods)) {
    const group = catalog.apis.find(g => g.names.includes(factory))
    assert(group, 'missing factory ' + factory)
    for (const method of methods) {
      assert(matchingMethods(group, ' ' + method.split('.')[1].toUpperCase() + ' ').includes(method))
      const rows = search(true, 'Taro.' + method, '全部').groups.flatMap(section => section.rows)
      assert(rows.some(row => row.methods.includes(method)), 'unsearchable method: ' + method)
    }
  }
  for (const { methods, reason } of Object.values(catalog.limitations)) {
    assert(reason.trim())
    for (const method of methods) {
      for (const prefix of ['Taro.', 'wx.']) {
        const rows = search(true, prefix + method, '全部').groups.flatMap(group => group.rows)
        assert(rows.some(row => row.blocked.includes(method)), 'unsearchable limitation: ' + prefix + method)
        assert(!rows.some(row => row.methods.includes(method)), 'listed as usable: ' + prefix + method)
      }
    }
  }
  await require('./check-demo-interactions.cjs')(source, loadSource, catalog.objectMethods)
  const packages = path.resolve(root, '../../packages')
  const runtime = path.join(packages, 'taro-rn')
  const host = parse(path.join(runtime, 'src/hostApis.ts')).statements
    .filter(s => ts.isVariableStatement(s) && s.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword))
    .flatMap(s => [...s.declarationList.declarations].map(d => d.name.getText()))
  const methods = new Set([...require(path.join(runtime, 'apiList.js')), ...require(path.join(runtime, 'libList.js')), ...host])
  for (const key of ['Current', 'eventCenter', 'Events', 'ENV_TYPE', 'env']) methods.delete(key)
  assert.deepEqual(catalog.extensions.flatMap(g => g.names), ['openUrl'])
  assert(methods.delete('openUrl'), 'missing RN URL extension')
  const exportsOf = file => parse(file).statements.filter(s => ts.isExportDeclaration(s) && !s.isTypeOnly && s.exportClause)
    .flatMap(s => [...s.exportClause.elements].filter(e => !e.isTypeOnly).map(e => e.name.text))
  const names = exportsOf(path.join(packages, 'taro-components-rn/src/index.ts'))
  const publicTags = exportsOf(path.resolve(packages, '../node_modules/@tarojs/components/types/index.d.ts'))
  const tags = names.filter(n => publicTags.includes(n) || n === 'VirtualList')
  assert.deepEqual([...catalog.apis.flatMap(g => g.names), ...platformRows].sort(), [...methods].sort(), 'public API directory drift')
  assert.deepEqual(catalog.components.flatMap(g => g.names).sort(), tags.sort(), 'component directory drift')

  const optional = catalog.apis.filter(g => g.panel?.startsWith('wechat')).flatMap(g => g.names)
  const calls = []
  const sync = new Set(['getSkylineInfoSync', 'getUserCryptoManager'])
  const taro = { canIUse: () => false }
  for (const name of optional) {
    taro[name] = opts => {
      calls.push(name)
      if (sync.has(name)) throw Error(name + ':fail not supported')
      opts.fail({ errMsg: name + ':fail not supported' })
      opts.complete()
    }
  }
  const { probe } = loadSource(path.join(folder, 'services.tsx'), { '@tarojs/taro': { default: taro } })
  for (const name of optional) {
    if (sync.has(name)) assert.throws(() => probe(name), /not supported/)
    else assert.equal(await probe(name), 'fail · ' + name + ':fail not supported\ncomplete')
  }
  assert.deepEqual(calls, optional, 'incorrect optional API binding')
  calls.length = 0
  taro.canIUse = () => true
  for (const name of optional) assert.match(await probe(name), /不发送/)
  assert.deepEqual(calls, [], 'configured services must not be invoked')
  console.log('PASS: ' + methods.size + ' public APIs, ' + tags.length + ' components, search, routes and optional callbacks')
}

Promise.all([checkDemos(), checkTabs(), checkFormReset(), checkFormExamples(), checkChartPaths(), checkStorage()]).then(() => console.log(`PASS: ${routes.length} source routes, ${files.length} files, local imports, HTYF platform names, source bottom menus, chart menu coverage, object methods, listener cleanup, chart paths, form reset, control events and storage isolation`)).catch(error => { console.error(error); process.exitCode = 1 })
