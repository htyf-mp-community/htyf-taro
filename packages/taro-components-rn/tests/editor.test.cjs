const { test } = require('node:test')
const assert = require('node:assert/strict')
const { JSDOM } = require('jsdom')
const { createHash } = require('node:crypto')
const { buildDocument } = require('../scripts/build-editor.cjs')
const { createEditorController } = require('../dist/components/Editor/controller')
const html = buildDocument()
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

function setup (t, options = {}) {
  const messages = []
  const { window } = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse (window) {
      window.ReactNativeWebView = { postMessage: message => messages.push(JSON.parse(message)) }
      window.Range.prototype.getBoundingClientRect = () => ({})
      window.Range.prototype.getClientRects = () => []
    }
  })
  t.after(() => window.close())
  let id = 0
  const send = (name, options = {}) => {
    window.__htyfEditorReceive({ name, id: ++id, options })
    const response = messages.find(m => m.id === id)
    if (response?.error) throw new Error(response.error)
    if (name !== 'configure') assert.ok(response, name)
    return response?.detail
  }
  send('configure', options)
  assert.deepEqual(messages.map(m => m.type), ['loaded', 'ready'])
  return { send, messages, document: window.document, editor: window.Quill.find(window.document.querySelector('#editor')) }
}

test('the packaged document is offline, integrity checked and identical to the tested source', () => {
  assert.equal(require('../dist/components/Editor/document.js'), html)
  const source = html.split('<script>')[1].split('</script>')[0]
  const hash = createHash('sha256').update(source).digest('base64')
  assert.ok(html.includes("script-src 'sha256-" + hash + "'"))
  assert.ok(html.includes('Redistribution and use'))
  assert.doesNotMatch(html, /<script\s+src=/)
})

test('real Quill selection, formatting and replacement emit input, status and focus events', t => {
  const { send, editor, messages } = setup(t)
  send('setContents', { html: '<p>测试文本</p>' })
  editor.setSelection(1, 2)
  assert.equal(send('getSelectionText').text, '试文')
  send('format', { name: 'bold' })
  assert.match(send('getContents').html, /<strong>试文<\/strong>/)
  send('removeFormat')
  assert.doesNotMatch(send('getContents').html, /strong/)
  editor.setSelection(1, 2)
  send('insertText', { text: '好' })
  assert.equal(send('getContents').text, '测好本\n')
  send('undo')
  assert.equal(send('getContents').text, '测试文本\n')
  send('redo')
  assert.equal(send('getContents').text, '测好本\n')
  send('scrollIntoView')
  send('blur')
  for (const type of ['input', 'focus', 'blur']) assert.ok(messages.some(m => m.type === type && m.detail.delta.ops.length))
  assert.ok(messages.some(m => m.type === 'statuschange' && m.detail.bold))
})

test('blur hides the old selection, and repeating a block style removes it', t => {
  const { send, editor } = setup(t)
  send('setContents', { html: '<p>abc</p>' })
  editor.setSelection(0, 2)
  send('format', { name: 'header', value: 'H2' })
  assert.match(send('getContents').html, /<h2>/)
  send('format', { name: 'header', value: 'H2' })
  assert.doesNotMatch(send('getContents').html, /<h2>/)
  send('format', { name: 'margin', value: '4px' })
  send('format', { name: 'padding', value: '2px' })
  assert.match(send('getContents').html, /margin: 4px/)
  assert.match(send('getContents').html, /padding: 2px/)
  assert.equal(send('getSelectionText').text, 'ab')
  send('blur')
  assert.equal(send('getSelectionText').text, '')
})

test('inline and block styles, Delta precedence, clear and re-import', t => {
  const { send, editor } = setup(t)
  send('setContents', { html: 'ignored', delta: { ops: [{ insert: 'title\n' }] } })
  editor.setSelection(0, 5)
  for (const [name, value] of [['header', 'H2'], ['fontSize', '24px'], ['backgroundColor', 'red'], ['lineHeight', '2']]) {
    send('format', { name, value })
  }
  const contents = send('getContents')
  assert.equal(contents.text, 'title\n')
  assert.match(contents.html, /<h2/)
  assert.match(contents.html, /font-size: 24px/)
  assert.match(contents.html, /background-color: red/)
  assert.match(contents.html, /line-height: 2/)
  send('clear')
  assert.equal(send('getContents').text, '\n')
  send('setContents', contents)
  assert.deepEqual(send('getContents').delta, contents.delta)
  send('format', {name: 'italic'})
  send('insertText', {text: 'ok'})
  assert.doesNotMatch(send('getContents').html, /ql-cursor/)
})

test('images preserve metadata, respond to the size and delete controls, divider is an embed', t => {
  const { send, document } = setup(t, { showImgResize: true, showImgSize: true, showImgToolbar: true })
  send('insertImage', { src: png, local: 'wxfile://tmp/a.png', width: '100', alt: '照片', extClass: 'photo', data: { id: 3, n: 'x' } })
  const { html, delta } = send('getContents')
  assert.match(html, /data-custom="id=3;n=x"/)
  assert.match(html, /class="photo"/)
  assert.equal(delta.ops[0].attributes['data-local'], 'wxfile://tmp/a.png')
  const bar = document.getElementById('tools')
  document.querySelector('img').click()
  assert.equal(bar.hidden, false)
  bar.querySelector('button').click()
  assert.equal(send('getContents').delta.ops[0].attributes.width, '80')
  document.querySelector('img').click()
  Array.from(bar.querySelectorAll('button')).find(b => b.textContent === '删除').click()
  assert.doesNotMatch(send('getContents').html, /img/)
  send('insertDivider')
  assert.match(send('getContents').html, /<hr>/)
})

test('readOnly, placeholders and unsafe content do not bypass the allowed document formats', t => {
  const { send, editor, document } = setup(t, { readOnly: true, placeholder: '提示' })
  assert.equal(editor.isEnabled(), false)
  assert.equal(editor.root.dataset.placeholder, '提示')
  send('setContents', { html: '<iframe src="file:///x"></iframe><p onclick="alert()">ok<script>bad()</script>' +
    '<a href="javascript:alert()">text</a><img src="file:///private"/><svg onload="alert()"></svg></p>' })
  assert.equal(send('getContents').text, 'oktext\n')
  assert.doesNotMatch(send('getContents').html, /script|iframe|onclick|file:|svg|alert/)
  assert.throws(() => send('setContents', { delta: { ops: [{ insert: { video: 'file:///x' } }] } }), /unsupported/)
  assert.throws(() => send('insertImage', { src: 'file:///private' }), /invalid image/)
  assert.throws(() => send('format', { name: 'font', value: 'url(file:///x)' }), /invalid/)
  assert.equal(document.querySelectorAll('iframe').length, 0)
  send('configure', { readOnly: false, placeholder: 'new' })
  assert.equal(editor.isEnabled(), true)
})

test('context waits for ready, routes replies once, and fails pending and later calls on release', () => {
  const sent = [], calls = []
  const controller = createEditorController(m => sent.push(m), path => {
    if (path === 'wxfile://usr/good') return png.split(',')[1]
    throw new Error('out of scope')
  })
  const { context } = controller
  const options = { success: r => calls.push(r.errMsg), fail: r => calls.push(r.errMsg), complete: () => calls.push('complete') }
  assert.equal(Object.keys(context).length, 13)
  assert.equal(context.insertImage({ ...options, src: 'wxfile://usr/good' }), undefined)
  context.getContents(options)
  assert.equal(sent.length, 0)
  controller.start()
  controller.start()
  assert.equal(sent.length, 2)
  assert.deepEqual(sent[0].options, { src: png, local: 'wxfile://usr/good' })
  controller.finish(sent[0].id)
  controller.finish(sent[0].id)
  context.insertImage({ ...options, src: 'wxfile://usr/../other' })
  controller.release()
  controller.finish(sent[1].id)
  context.clear(options)
  assert.deepEqual(calls, ['insertImage:ok', 'complete', 'insertImage:fail out of scope', 'complete',
    'getContents:fail editor released', 'complete', 'clear:fail editor released', 'complete'])
})
