const assert = require('node:assert/strict')

// Drive the real page handlers with observable Taro objects. No device or network required.
module.exports = async function checkObjectControls({ mount, taro, imports, read, catalog }) {
  const url = 'https://example.invalid/test'
  imports['./shared'] = new Proxy({ https: v => v, confirmAction: async () => true },
    { get: (obj, key) => obj[key] ?? key })
  const { limitations } = imports['./catalog'] = read('demos/catalog.ts')
  const called = new Set()
  function spy(type, methods) {
    for (const [key, fn] of Object.entries(methods)) {
      methods[key] = (...args) => {
        called.add(type + '.' + key)
        return fn(...args)
      }
    }
    return methods
  }
  function listeners(names, callbacks, off = true) {
    const api = {}
    for (const event of names.split(' ')) {
      api['on' + event] = fn => {
        assert(!callbacks[event], 'duplicate listener ' + event)
        assert.equal(typeof fn, 'function')
        callbacks[event] = fn
      }
      if (off) api['off' + event] = fn => {
        assert.equal(fn, callbacks[event], 'wrong listener ' + event)
        delete callbacks[event]
      }
    }
    return api
  }
  let removed
  taro.getFileSystemManager = () => ({ writeFileSync() {}, unlinkSync: path => { removed = path } })
  for (const [type, api, label, event] of [
    ['RequestTask', 'request', '请求', 'ChunkReceived'],
    ['UploadTask', 'uploadFile', '上传', 'ProgressUpdate'],
    ['DownloadTask', 'downloadFile', '下载', 'ProgressUpdate']
  ]) {
    const handlers = {}
    let cancel, input
    taro[api] = options => {
      input = options
      return Object.assign(new Promise((resolve, reject) => { cancel = reject }), spy(type, {
        ...listeners('HeadersReceived ' + event, handlers),
        abort: () => cancel({ errMsg: api + ':fail abort' })
      }))
    }
    const page = mount('demos/network.tsx', 'Http')
    page.click(label)
    page.render()
    assert(page.rows.find(r => r.label === '开始' + label).disabled)
    page.rows.find(r => r.tag === 'Field').change(url)
    page.render()
    const job = page.click('开始' + label)
    await Promise.resolve()
    assert.equal(input.url, url)
    handlers.HeadersReceived({ header: { 'content-type': 'text/plain', 'set-cookie': 'hidden' } })
    handlers[event]({ progress: 45, data: new ArrayBuffer(7) })
    page.render()
    assert(page.rows.some(r => r.label.includes(event === 'ChunkReceived' ? '7 字节' : '45%')))
    assert(!page.rows.some(r => r.label.includes('hidden')))
    page.click('停止监听')
    assert.deepEqual(handlers, {})
    page.render()
    page.click('恢复监听')
    assert.equal(Object.keys(handlers).length, 2)
    page.click('取消' + label)
    await job
    assert.deepEqual(handlers, {})
    if (api === 'uploadFile') assert(input.filePath && removed === input.filePath)
    page.render()
    const pending = page.click('开始' + label)
    await Promise.resolve()
    page.unmount()
    assert.deepEqual(handlers, {})
    await pending
  }

  const sound = {}
  let destroys = 0, seek
  taro.createInnerAudioContext = () => spy('InnerAudioContext', {
    ...listeners('Canplay Play Pause Stop Ended TimeUpdate Error Waiting Seeking Seeked', sound),
    play: () => sound.Play(), pause: () => sound.Pause(), stop: () => sound.Stop(),
    seek: seconds => { seek = seconds }, destroy: () => { destroys++ }
  })
  const player = mount('demos/AudioControls.htyf.tsx', 'InnerPlayer', { url })
  await player.click('创建并播放内部音频')
  player.render()
  assert.equal(Object.keys(sound).length, 10)
  player.click('暂停')
  player.click('跳到指定位置')
  assert(Number.isFinite(seek))
  player.click('停止')
  player.click('取消全部监听')
  assert.deepEqual(sound, {})
  player.render()
  player.click('恢复全部监听')
  player.click('释放播放器')
  assert.deepEqual(sound, {})
  player.render()
  await player.click('创建并播放内部音频')
  player.unmount()
  assert.deepEqual(sound, {})
  assert.equal(destroys, 2)

  const mic = {}
  let params, file
  const manager = spy('RecorderManager', {
    ...listeners('Start Pause Resume Stop Error FrameRecorded InterruptionBegin InterruptionEnd', mic, false),
    start: opts => { params = opts; mic.Start() },
    pause: () => mic.Pause(), resume: () => mic.Resume(),
    stop: () => mic.Stop({ duration: 500, fileSize: 64, tempFilePath: 'voice.mp3' })
  })
  taro.getRecorderManager = () => manager
  const recorder = mount('demos/Recorder.htyf.tsx', 'Recorder', { onBusy() {}, onFile: path => { file = path } })
  recorder.click('分帧录音 · MP3')
  recorder.render()
  recorder.click('开始管理器录音')
  assert(params.frameSize > 0)
  mic.FrameRecorded({ frameBuffer: new ArrayBuffer(64) })
  mic.InterruptionBegin()
  mic.InterruptionEnd()
  recorder.render()
  assert(recorder.rows.some(r => r.label.includes('64 字节')))
  for (const label of ['暂停录音', '继续录音', '停止并保存']) {
    recorder.click(label)
    recorder.render()
  }
  assert.equal(file, 'voice.mp3')
  file = undefined
  recorder.click('开始管理器录音')
  recorder.unmount()
  assert.equal(file, undefined)

  const editorMethods = 'insertText blur clear format getContents getSelectionText insertDivider insertImage redo removeFormat scrollIntoView setContents undo'
  const context = spy('EditorContext', Object.fromEntries(editorMethods.split(' ').map(name =>
    [name, opts => opts?.success?.({ text: 'test' })])))
  taro.createSelectorQuery = () => ({
    select() { return this }, context(cb) { cb({ context }); return this }, exec() {}
  })
  taro.chooseImage = async () => ({ tempFilePaths: ['local.jpg'] })
  const editor = mount('demos/views.tsx', 'EditorDemo')
  editor.rows.find(r => r.tag === 'Editor').onReady()
  editor.render()
  for (const row of editor.rows.filter(r => r.tag === 'Control')) {
    assert(!row.disabled, row.label)
    await row.run()
  }
  editor.unmount()

  let zoom
  taro.createCameraContext = () => spy('CameraContext', {
    setZoom(options) {
      zoom = options.zoom
      options.success({ zoom })
    },
    startRecord(options) { options.success({}) },
    stopRecord(options) { options.fail({ errMsg: 'stopRecord:fail interrupted' }) }
  })
  const camera = mount('demos/CameraDemo.htyf.tsx')
  camera.click('开启相机')
  camera.render()
  const ready = camera.rows.find(r => r.tag === 'Camera').onInitDone
  ready({ detail: { maxZoom: 1 } })
  camera.render()
  assert(camera.rows.find(r => r.label === '放大').disabled)
  ready({ detail: { maxZoom: 3 } })
  camera.render()
  camera.click('放大')
  assert(zoom > 1 && zoom <= 3)
  camera.render()
  for (const mode of ['interrupt', 'stopFailure']) {
    camera.click('开始录像')
    camera.render()
    assert(!camera.rows.find(r => r.label === '停止录像').disabled)
    if (mode === 'interrupt') camera.rows.find(r => r.tag === 'Camera').onStop()
    else camera.click('停止录像')
    camera.render()
    assert(camera.rows.find(r => r.label === '停止录像').disabled)
    camera.click('开启相机')
    camera.render()
    camera.rows.find(r => r.tag === 'Camera').onInitDone({ detail: { maxZoom: 3 } })
    camera.render()
    assert(!camera.rows.find(r => r.label === '开始录像').disabled)
  }
  camera.unmount()

  const expected = ['request', 'uploadFile', 'downloadFile', 'getSelectedTextRange', 'createInnerAudioContext',
    'getRecorderManager', 'createCameraContext'].flatMap(key => catalog[key])
  const previous = ['EditorContext.insertText', 'InnerAudioContext.play', 'InnerAudioContext.stop',
    'InnerAudioContext.destroy', 'InnerAudioContext.onPlay', 'InnerAudioContext.onError', 'RecorderManager.stop',
    'CameraContext.takePhoto', 'CameraContext.startRecord', 'CameraContext.stopRecord']
  const added = expected.filter(method => !previous.includes(method))
  assert.equal(new Set(added).size, 59)
  for (const method of added) assert(called.has(method), 'unreachable ' + method)

  const blocked = new Set()
  for (const factory of Object.keys(limitations)) {
    const component = 'demos/Unavailable.htyf.tsx'
    const wrapper = mount(component, 'DisabledMethods', { factory })
    const page = mount(component, 'Unavailable', wrapper.rows[0])
    assert(page.rows.some(row => row.tag === 'Text' && row.label === limitations[factory].reason))
    for (const method of limitations[factory].methods) {
      assert(page.rows.some(row => row.tag === 'Button' && row.disabled && !row.onClick && row.label === method.split('.')[1]), method)
      blocked.add(method)
    }
  }
  assert.equal(blocked.size, 17)
  // A disabled host must leave the actions discoverable without opening devices.
  taro.canIUse = () => false
  for (const [file, name, props, label] of [
    ['network.tsx', 'Http', {}, '开始请求'],
    ['CameraDemo.htyf.tsx', 'default', {}, '开启相机'],
    ['views.tsx', 'EditorDemo', {}, '插入示例文字'],
    ['AudioControls.htyf.tsx', 'InnerPlayer', { url }, '创建并播放内部音频'],
    ['Recorder.htyf.tsx', 'Recorder', {}, '开始管理器录音'],
    ['Recorder.htyf.tsx', 'Recorder', {}, '分帧录音 · MP3']
  ]) {
    const demo = mount('demos/' + file, name, props)
    assert(demo.rows.some(row => row.label === label && row.disabled), label)
    assert.throws(() => demo.click(label), /unavailable demo control/)
    demo.unmount()
  }
  taro.canIUse = () => true
  console.log('PASS: ' + added.length + ' Taro object methods called, ' + blocked.size + ' disabled with reasons')
}
