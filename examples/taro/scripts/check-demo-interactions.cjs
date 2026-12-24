const assert = require('node:assert/strict')
const path = require('node:path')
const ts = require('typescript')
const fs = require('node:fs')

// Read the actual SDK factories, excluding nested option and result objects.
function sdkMethods(factory) {
  const filename = path.resolve(__dirname, '../../../packages/taro-rn/src/lib',
    factory === 'getFileSystemManager' ? 'files.ts' : factory + '/index.ts')
  const tree = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true)
  const methods = new Set()
  function visit(node) {
    if (ts.isObjectLiteralExpression(node)) {
      const parent = ts.isSatisfiesExpression(node.parent) ? node.parent.parent : node.parent
      if (factory === 'getFileSystemManager'
        ? ts.isVariableDeclaration(parent) && ['manager', 'apis'].includes(parent.name.getText())
        : ts.isReturnStatement(parent) && parent.parent.parent.name?.text === factory) {
        for (const prop of node.properties) if (prop.name) methods.add(prop.name.text)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  assert(methods.size, factory)
  return methods
}

module.exports = async function checkInteractions(source, load, catalog) {
  const tags = new Proxy({}, { get: (_, name) => name })
  const taro = { canIUse: () => true }
  const imports = { '@tarojs/taro': { default: taro, useRouter: () => ({ params: {} }) }, '@tarojs/components': tags, './shared': tags }
  const read = (file, extra) => load(path.join(source, 'pages', file), { ...imports, ...extra })
  imports['./archiveSamples.htyf'] = read('demos/archiveSamples.htyf.ts')
  imports['./mapSample.htyf'] = read('demos/mapSample.htyf.ts')
  imports['./fileMethods.htyf'] = read('demos/fileMethods.htyf.ts')
  imports['./bleProtocol'] = read('demos/bleProtocol.ts')

  // Exercise JSX handlers across renders, preserving hook state and effect cleanups.
  function mount(file, name = 'default', props = {}) {
    const slots = [], cleanups = [], rows = []
    let i = 0
    const react = {
      useState(initial) {
        const key = i++
        if (!(key in slots)) slots[key] = initial
        return [slots[key], v => { slots[key] = typeof v === 'function' ? v(slots[key]) : v }]
      },
      useRef: current => react.useState({ current })[0],
      useCallback: fn => react.useState(fn)[0],
      useEffect(fn) {
        const key = i++
        if (!(key in cleanups)) cleanups[key] = fn()
      },
      createElement(tag, props, ...children) {
        const label = children.flat().filter(v => typeof v === 'string' || typeof v === 'number').join('').trim()
        return { tag, label, children, ...props }
      }
    }
    const extra = { react }
    if (name === 'Bluetooth') {
      extra['./shared'] = { ...read('demos/shared.tsx', { react }), Action: 'Action', Field: 'Field' }
    }
    if (file.startsWith('apis/pages/surface/')) {
      extra['../useDemoRefresh'] = read('apis/pages/surface/useDemoRefresh.ts', { react })
    }
    const Page = read(file, extra)[name]
    function render() {
      i = rows.length = 0
      function visit(element) {
        if (Array.isArray(element)) return element.forEach(visit)
        if (!element || typeof element !== 'object') return
        rows.push(element)
        element.children.forEach(visit)
      }
      visit(Page(props))
    }
    render()
    return {
      render, rows,
      click(label) {
        const row = rows.find(r => r.label === label)
        assert(row && !row.disabled, 'unavailable demo control: ' + label)
        return (row.run || row.onClick)()
      },
      unmount: () => cleanups.forEach(fn => fn?.())
    }
  }

  // Exercise the reusable action itself as well as the page handlers below.
  // Reopening a cached result must never repeat a device or file operation.
  const route = imports['@tarojs/taro']
  const { mock } = require('node:test')
  const hooks = {}
  for (const event of ['usePullDownRefresh', 'useDidHide', 'useDidShow']) {
    route[event] = fn => { hooks[event] = fn }
  }
  const toasts = []
  let starts = 0, stops = 0
  taro.startPullDownRefresh = async () => { starts++; hooks.usePullDownRefresh() }
  taro.stopPullDownRefresh = async () => { stops++ }
  taro.showToast = ({ title }) => { toasts.push(title) }
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const page = mount('apis/pages/surface/refresh/index.tsx')
    const first = () => {
      page.render()
      return page.rows.find(row => row.tag === 'Text').label
    }
    await page.click('startPullDownRefresh')
    await page.click('startPullDownRefresh')
    assert.equal(starts, 1)
    mock.timers.tick(2000)
    assert.equal(first(), '6')
    assert.equal(stops, 1)
    hooks.usePullDownRefresh()
    mock.timers.tick(2000)
    assert.equal(first(), '11')
    assert.equal(stops, 2)
    await page.click('startPullDownRefresh')
    await page.click('stopPullDownRefresh')
    mock.timers.tick(2000)
    assert.equal(first(), '11')
    assert.equal(stops, 3)
    hooks.usePullDownRefresh()
    hooks.useDidHide()
    mock.timers.tick(2000)
    assert.equal(stops, 3, 'must not stop the next page')
    hooks.useDidShow()
    assert.equal(stops, 4)
    hooks.usePullDownRefresh()
    page.unmount()
    mock.timers.tick(2000)
    assert.equal(stops, 4)
    assert.deepEqual(toasts, ['已更新', '已更新'])
    console.log('PASS: pull-down button, gesture, duplicate, stop, hide and unmount')
  } finally {
    mock.timers.reset()
    for (const event of Object.keys(hooks)) delete route[event]
    delete taro.startPullDownRefresh
    delete taro.stopPullDownRefresh
    delete taro.showToast
  }
  const originalRouter = route.useRouter
  route.useRouter = () => ({ params: { target: 'FileSystemManager.readZipEntry' } })
  let requests = 0
  const action = mount('demos/shared.tsx', 'Action', {
    label: 'FileSystemManager.readZipEntry',
    run: async () => {
      requests++
      return { password: 'do-not-render', sample: 'x'.repeat(350) }
    }
  })
  const find = name => action.rows.find(row => row.className === name)
  assert.equal(find('demo-action').id, 'demo-target')
  assert.equal(find('demo-signature').label, 'FileSystemManager.readZipEntry')
  assert.equal(requests, 0)
  await Promise.all([find('demo-run').onClick(), find('demo-run').onClick()])
  action.render()
  assert(!find('demo-result-value').label.includes('do-not-render'))
  assert(find('demo-result-value').label.endsWith('…'))
  assert.equal(find('demo-more').label, '展开更多')
  action.rows.find(row => row.children.includes(find('demo-more'))).onClick()
  action.render()
  assert(find('demo-result-value').label.includes('x'.repeat(350)))
  find('demo-result-heading').onClick()
  action.render()
  assert(!find('demo-result-value'))
  find('demo-result-heading').onClick()
  action.render()
  assert(find('demo-result-value').label.includes('x'.repeat(350)))
  assert.equal(requests, 1)
  route.useRouter = originalRouter
  action.unmount()
  console.log('PASS: action focus, duplicate taps, masking, disclosure and cached results')

  function track(factory, api = {}) {
    const expected = sdkMethods(factory)
    // The host decorates Taro's sandbox manager. Map vendor layers expose failure callbacks only.
    if (factory === 'getFileSystemManager') {
      for (const key of ['readCompressedFile', 'readCompressedFileSync', 'readZipEntry', 'unzip']) expected.add(key)
    }
    if (factory === 'createMapContext') {
      for (const key of ['addCustomLayer', 'removeCustomLayer', 'addVisualLayer', 'removeVisualLayer']) expected.delete(key)
    }
    const seen = new Set()
    const context = Object.fromEntries([...expected].map(name => [name, (...args) => {
      seen.add(name)
      return api[name]?.(...args)
    }]))
    taro[factory] = () => context
    return () => {
      assert.deepEqual(seen, expected, 'unreachable methods in ' + factory)
      const type = factory.slice(factory === 'getFileSystemManager' ? 3 : 6)
      assert.deepEqual(catalog[factory].slice().sort(), [...expected].map(n => type + '.' + n).sort())
    }
  }

  const devicePanels = {
    wifi: ['WifiPanel'], beacon: ['BeaconPanel'], peripheral: ['PeripheralPanel'], nfc: ['NfcPanel'],
    discovery: ['ServicePanel'], sockets: ['QualityPanel', 'TcpPanel', 'UdpPanel']
  }
  const panels = Object.values(devicePanels).flat()
  for (const panel of panels) imports['./' + panel] = { default: panel }
  for (const [focus, expected] of Object.entries(devicePanels)) {
    imports['@tarojs/taro'].useRouter = () => ({ params: { focus } })
    const page = mount('apis/pages/device/network/index.tsx')
    assert.deepEqual(page.rows.map(row => row.tag).filter(tag => panels.includes(tag)), expected)
    taro.offNetworkStatusChange = () => {}
    page.unmount()
  }
  imports['@tarojs/taro'].useRouter = () => ({ params: {} })

  const checkMap = track('createMapContext')
  const map = mount('demos/devices.tsx', 'MapDemo')
  await map.click('显示地图')
  map.render()
  const mapToasts = []
  taro.showToast = ({ title }) => mapToasts.push(title)
  for (const [event, detail, expected] of [
    ['onMarkerTap', { markerId: 0 }, '已点选标记 0'],
    ['onPoiTap', { name: '公园' }, '已点选地点 · 公园'],
    ['onError', {}, '地图未能加载，请检查网络和地图服务。']
  ]) {
    map.rows.find(row => row.tag === 'Map')[event]({ detail })
    map.render()
    assert(map.rows.some(row => row.tag === 'Hint' && row.label === expected), event)
  }
  assert.deepEqual(mapToasts, ['地图服务不可用'])
  delete taro.showToast
  const actions = page => Object.values(page.rows.find(row => row.tag === 'Actions').items)
  for (const run of actions(map)) await run()
  taro.authorize = async opts => assert.equal(opts.scope, 'scope.userLocation')
  for (const row of map.rows.filter(row => row.tag === 'Action' && row.label.includes(' · '))) await map.click(row.label)
  checkMap()

  const media = mount('demos/media.tsx', 'Media')
  taro.chooseMedia = async ({ count, mediaType }) => {
    assert.equal(count, 20)
    assert.deepEqual(mediaType, ['image', 'video'])
    return { type: 'mix', tempFiles: [
      { fileType: 'image', tempFilePath: 'image.jpg' },
      { fileType: 'video', tempFilePath: 'video.mp4', thumbTempFilePath: 'cover.jpg' }
    ] }
  }
  taro.previewMedia = async options => options
  await media.click('从相册选择图片或视频（最多 20 项）')
  media.render()
  const picture = () => media.rows.find(row => row.tag === 'Image').src
  assert.equal(picture(), 'image.jpg')
  assert.throws(() => media.click('上一项'), /unavailable demo control/)
  media.click('下一项')
  media.render()
  assert.equal(picture(), 'cover.jpg')
  assert.throws(() => media.click('下一项'), /unavailable demo control/)
  assert.deepEqual(await media.click('previewMedia'), {
    current: 1, sources: [{ url: 'image.jpg', type: 'image' }, { url: 'video.mp4', type: 'video' }]
  })
  media.unmount()
  delete taro.chooseMedia
  delete taro.previewMedia

  // The simulator has no BLE radio. Exercise the real selection and button
  // handlers, substituting deterministic Taro responses for a single device.
  const bleLog = []
  const target = {deviceId: 'device-1', serviceId: 'service-1', characteristicId: 'char-1'}
  let found, changed, unavailable = true
  Object.assign(taro, {
    onBLEConnectionStateChange(fn) { changed = fn },
    offBLEConnectionStateChange(fn) { assert.equal(fn, changed); changed = null },
    async openBluetoothAdapter() { if (unavailable) throw Error('10001') },
    async closeBluetoothAdapter() { bleLog.push('closed') },
    onBluetoothDeviceFound(fn) { found = fn },
    offBluetoothDeviceFound(fn) { assert.equal(fn, found); found = null },
    async startBluetoothDevicesDiscovery() { found({ devices: [{ deviceId: target.deviceId }] }) },
    async stopBluetoothDevicesDiscovery() { bleLog.push('stopped') },
    async createBLEConnection({ deviceId }) { assert.equal(deviceId, target.deviceId); bleLog.push('connected') },
    async getBLEDeviceServices() { return {services: [{uuid: target.serviceId}]} },
    async getBLEDeviceCharacteristics({ serviceId }) {
      assert.equal(serviceId, target.serviceId)
      return {characteristics: [{uuid: target.characteristicId}]}
    },
    async readBLECharacteristicValue(args) { assert.deepEqual(args, target); bleLog.push('read') },
    async notifyBLECharacteristicValueChange({state, ...args}) { assert.deepEqual(args, target); bleLog.push(state) },
    async closeBLEConnection() { bleLog.push('disconnected') }
  })
  const ble = mount('demos/devices.tsx', 'Bluetooth')
  const pins = []
  let confirm = false
  taro.showModal = async () => ({ confirm })
  taro.arrayBufferToBase64 = value => Buffer.from(value).toString('base64')
  taro.makeBluetoothPair = async opts => pins.push(opts)
  await assert.rejects(ble.click('打开蓝牙适配器'), /10001/)
  ble.render()
  assert(ble.rows.find(r => r.label === '开始搜索设备').disabled)
  unavailable = false
  for (const label of ['打开蓝牙适配器', '开始搜索设备', target.deviceId, '连接设备', '查询服务列表',
    target.serviceId, '查询特征列表', target.characteristicId, '读取特征值', '订阅特征通知', '取消特征通知',
    '断开连接', '关闭蓝牙适配器']) {
    await ble.click(label)
    ble.render()
    if (label === target.deviceId) {
      const input = value => {
        ble.rows.find(r => r.password).onInput({ detail: { value } })
        ble.render()
      }
      const disabled = () => ble.rows.find(r => r.label === '发起配对').disabled
      for (const invalid of ['', '12345678901234567', '一二三四五六']) {
        input(invalid)
        assert(disabled())
      }
      input('0007')
      await ble.click('发起配对')
      assert.equal(pins.length, 0)
      confirm = true
      for (const value of ['0007', '一二三四五0']) {
        input(value)
        await ble.click('发起配对')
        ble.render()
        assert.deepEqual(pins.at(-1), { deviceId: target.deviceId, pin: Buffer.from(value).toString('base64') })
        assert.equal(ble.rows.find(r => r.password).value, '')
        assert(disabled())
      }
    }
  }
  ble.unmount()
  assert.equal(found, null)
  assert.equal(changed, null)
  assert.deepEqual(bleLog, ['closed', 'stopped', 'connected', 'read', true, false, 'disconnected', 'closed'])
  await require('./check-ble-link.cjs')(read, imports['./bleProtocol'])

  const checkVideo = track('createVideoContext')
  const edits = []
  const removed = []
  taro.setNavigationBarTitle = () => {}
  taro.getFileSystemManager = () => ({
    writeFileSync() {}, saveFileSync: () => 'file:///sample.mp4', unlinkSync: file => removed.push(file)
  })
  taro.openVideoEditor = async ({filePath}) => {
    edits.push(filePath)
    return {tempFilePath: 'file:///edited.mp4', tempThumbPath: 'file:///poster.jpg', duration: 1300, size: 8044}
  }
  const video = mount('apis/pages/media/video/index.tsx')
  video.render()
  const player = () => video.rows.find(r => r.tag === 'Video')
  assert.equal(player().src, 'file:///sample.mp4')
  await video.click('剪辑本地视频')
  video.render()
  assert.deepEqual(edits, ['file:///sample.mp4'])
  assert.equal(player().src, 'file:///edited.mp4')
  await video.click('查看原视频')
  video.render()
  assert.equal(player().src, 'file:///sample.mp4')
  const controls = () => video.rows.filter(r => r.tag === 'Button' && r.className === 'video-play-control')
  assert(controls().every(r => r.disabled))
  player().onLoadedMetaData()
  video.render()
  for (const row of controls()) await video.click(row.label)
  checkVideo()
  player().onError()
  video.render()
  assert(controls().every(r => r.disabled))
  await video.click('重试加载')
  video.render()
  assert(controls().every(r => r.disabled))

  video.unmount()
  assert.deepEqual(removed, ['file:///sample.mp4'])
  const stats = { size: 5 }
  const readBytes = ({ arrayBuffer }) => {
    assert.equal(arrayBuffer.byteLength, 5)
    return { bytesRead: 5, arrayBuffer }
  }
  const files = {
    readCompressedFile: () => ({ data: new ArrayBuffer(5) }), readCompressedFileSync: () => new ArrayBuffer(5),
    statSync: () => stats, stat: () => ({ stats }), readdir: () => ({ files: [] }), readFile: () => ({ data: 'Hello' }),
    open: () => ({ fd: '1' }), openSync: () => '2', fstat: () => ({ stats }), fstatSync: () => stats,
    read: readBytes, readSync: readBytes, write: () => ({ bytesWritten: 10 }), writeSync: () => ({ bytesWritten: 10 }),
    saveFile: () => ({ savedFilePath: 'saved' }), saveFileSync: () => 'saved', getFileInfo: () => ({}),
    getSavedFileInfo: () => stats, getSavedFileList: () => ({ fileList: [{ filePath: 'saved' }] })
  }
  const checkFiles = track('getFileSystemManager', files)
  const panel = mount('demos/network.tsx', 'Files')
  for (const run of actions(panel)) await run()
  await panel.click('创建并读取示例文件')
  panel.render()
  await panel.click('FileSystemManager.openDocument')
  for (const key of ['readCompressedFile', 'readCompressedFileSync', 'readZipEntry', 'unzip']) {
    await panel.click('FileSystemManager.' + key)
  }
  checkFiles()

  // A published bundle can run against an older host. Check both the disabled
  // controls and the existing workflows that should stay usable on that host.
  const mapMethods = ['setLocMarkerIcon', 'translateMarker', 'moveAlong', 'setCenterOffset',
    'addGroundOverlay', 'updateGroundOverlay', 'removeGroundOverlay', 'addArc', 'removeArc',
    'openMapApp', 'addMarkers', 'removeMarkers', 'initMarkerCluster', 'on']
  const archiveMethods = ['readCompressedFile', 'readCompressedFileSync', 'readZipEntry', 'unzip']
  const missing = new Set([...mapMethods.map(key => 'MapContext.' + key),
    ...archiveMethods.map(key => 'FileSystemManager.' + key)])
  const supported = taro.canIUse
  taro.canIUse = key => !missing.has(key) && supported(key)
  try {
    map.render()
    panel.render()
    for (const [page, keys, prefix] of [[map, mapMethods, ' · '], [panel, archiveMethods, 'FileSystemManager.']]) {
      for (const key of keys) {
        const controls = page.rows.filter(row => row.tag === 'Action' && row.label.endsWith(prefix + key))
        assert(controls.length && controls.every(row => row.disabled && row.reason?.trim()), 'missing fallback: ' + key)
      }
    }
    assert(map.rows.some(row => row.tag === 'Actions' && row.items['读取中心 getCenterLocation']))
    // The same panel already holds a file created above, so it can be opened.
    assert(panel.rows.some(row => row.label === 'FileSystemManager.openDocument' && !row.disabled))
    const emptyPanel = mount('demos/network.tsx', 'Files')
    await emptyPanel.click('创建并读取示例文件')
    emptyPanel.render()
    await emptyPanel.click('FileSystemManager.openDocument')
    emptyPanel.unmount()
  } finally {
    taro.canIUse = supported
  }
  console.log('PASS: ' + missing.size + ' unsupported map and file methods disabled with reasons on legacy hosts')
  const cleanup = []
  files.write = () => { throw Error('write failed') }
  files.close = ({ fd }) => cleanup.push(fd)
  files.unlink = ({ filePath }) => cleanup.push(filePath)
  await assert.rejects(imports['./fileMethods.htyf'].descriptorAsync(), /write failed/)
  assert.equal(cleanup[0], '1')
  assert.match(cleanup[1], /^wxfile:\/\/tmp\/demo-/)

  let stopped = 0
  taro.startLocationUpdate = async () => {}
  taro.stopLocationUpdate = async () => { stopped++ }
  const listeners = {}
  for (const event of ['KeyboardHeightChange', 'LocationChangeError', 'LocationChange']) {
    const set = listeners[event] = new Set([() => {}])
    taro['on' + event] = fn => set.add(fn)
    taro['off' + event] = fn => fn ? set.delete(fn) : set.clear()
  }
  const location = 'apis/pages/location/index/index.tsx'
  for (const [file, event] of [['apis/pages/surface/keyboard/index.tsx', 'KeyboardHeightChange'], [location, 'LocationChange']]) {
    const page = mount(file)
    for (const n of [1, 2]) page.click('Taro.on' + event + '(C' + n + ')')
    assert.equal(listeners[event].size, 3)
    if (file === location) await page.click('Taro.startLocationUpdate()')
    else {
      listeners[event].forEach(fn => fn({ height: 212 }))
      page.render()
      assert(page.rows.some(r => /C1 212 px.*C2 212 px/.test(r.label)))
    }
    page.unmount()
    assert.equal(listeners[event].size, 1)
    assert.equal(listeners.LocationChangeError.size, 1)
  }
  assert.equal(stopped, 1)
  const late = mount(location)
  const start = late.click('Taro.startLocationUpdate()')
  late.unmount()
  await start
  assert.equal(stopped, 2)
  taro.startLocationUpdate = async () => { throw Error('already listening') }
  const failed = mount(location)
  await failed.click('Taro.startLocationUpdate()')
  failed.unmount()
  assert.equal(stopped, 2)
  await require('./check-object-controls.cjs')({ mount, taro, imports, read, catalog })
}
