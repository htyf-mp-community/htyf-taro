// Runs inside the offline WebView. No filesystem or SDK bridge is exposed to this document.
;(() => {
  const Parchment = Quill.import('parchment')
  const Delta = Quill.import('delta')
  const block = new Set(['header', 'align', 'direction', 'indent', 'list', 'blockquote', 'code-block'])
  const inline = new Set(['bold', 'italic', 'underline', 'strike', 'script', 'link', 'code'])
  function registerStyles (names, group, scope) {
    for (const name of names.split(' ')) {
      const css = name.replace(/[A-Z]/g, m => '-' + m.toLowerCase())
      Quill.register('formats/' + name, new Parchment.StyleAttributor(name, css, { scope }), true)
      group.add(name)
    }
  }
  registerStyles('color backgroundColor font fontSize fontStyle fontVariant fontWeight fontFamily letterSpacing textDecoration',
    inline, Parchment.Scope.INLINE)
  registerStyles('lineHeight textIndent wordWrap wordBreak whiteSpace margin padding marginTop marginRight marginBottom marginLeft paddingTop paddingRight paddingBottom paddingLeft',
    block, Parchment.Scope.BLOCK)
  const imageAttributes = ['alt', 'width', 'height', 'data-custom', 'data-local', 'class']
  function imageSource (src) {
    return typeof src === 'string' && /^(?:https?:\/\/[^\s]+|data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+)$/i.test(src)
  }
  function validImageAttribute (key, value) {
    if (key === 'width' || key === 'height') return /^\d+(?:\.\d+)?(?:px|%)?$/.test(value)
    if (key === 'class') return /^[\w -]+$/.test(value) && !/(?:^| )ql-/.test(value)
    return imageAttributes.includes(key) && typeof value === 'string'
  }
  class Picture extends Quill.import('formats/image') {
    static sanitize (src) { return imageSource(src) ? src : 'about:blank' }
    static formats (node) {
      const result = {}
      for (const name of imageAttributes) {
        if (node.hasAttribute(name) && validImageAttribute(name, node.getAttribute(name))) {
          result[name] = node.getAttribute(name)
        }
      }
      return result
    }
    format (name, value) {
      if (!imageAttributes.includes(name)) return super.format(name, value)
      if (value && validImageAttribute(name, value)) this.domNode.setAttribute(name, value)
      else this.domNode.removeAttribute(name)
    }
  }
  class Divider extends Quill.import('blots/block/embed') {}
  Divider.blotName = 'divider'
  Divider.tagName = 'HR'
  Quill.register('formats/image', Picture, true)
  Quill.register(Divider, true)

  // Parse inert markup, then let Quill convert only the supported subset into Delta.
  function sanitize (html) {
    const template = document.createElement('template')
    template.innerHTML = html
    for (const el of template.content.querySelectorAll('*')) {
      const tag = el.tagName
      if (!/^(P|BR|DIV|SPAN|B|STRONG|I|EM|U|INS|DEL|S|STRIKE|SUB|SUP|H[1-6]|A|IMG|HR|UL|OL|LI|BLOCKQUOTE|PRE|CODE)$/.test(tag) ||
          (tag === 'IMG' && !imageSource(el.getAttribute('src')))) {
        el.remove()
        continue
      }
      for (const { name, value } of Array.from(el.attributes)) {
        if (tag === 'IMG' && (name === 'src' || validImageAttribute(name, value))) continue
        if (name === 'style' && /^[\w\s.,:;#%()'"-]*$/.test(value) && !/(url|expression|var)\s*\(/i.test(value)) continue
        if (name === 'href' && tag === 'A' && /^https?:\/\//i.test(value)) continue
        if (name === 'data-list' && tag === 'LI' && /^(ordered|bullet|checked|unchecked)$/.test(value)) continue
        if (name === 'class' && /^ql-(?:align-(?:center|right|justify)|direction-rtl|indent-\d+)$/.test(value)) continue
        el.removeAttribute(name)
      }
    }
    return template.innerHTML
  }

  function normalized (name, value) {
    if (name === 'ins') name = 'underline'
    if (name === 'background') name = 'backgroundColor'
    if (name === 'size') name = 'fontSize'
    if (!block.has(name) && !inline.has(name)) throw new Error('unsupported format')
    if (value != null && !['boolean', 'string', 'number'].includes(typeof value)) throw new Error('invalid format')
    if (typeof value === 'string' && /[{};\\]|(?:url|expression|var)\s*\(/i.test(value)) throw new Error('invalid format')
    if (name === 'header' && value) value = Number(String(value).replace(/^h/i, ''))
    if (name === 'list' && value === 'check') value = 'unchecked'
    if (name === 'align' && value === 'left') value = false
    if (name === 'link' && value && !/^https?:\/\//i.test(value)) throw new Error('invalid link')
    return [name, value]
  }
  function cleanDelta (delta) {
    if (!Array.isArray(delta?.ops)) throw new Error('invalid delta')
    const result = new Delta()
    for (const op of delta.ops) {
      const insert = op.insert
      const image = imageSource(insert?.image)
      if (typeof insert !== 'string' && !image && !insert?.divider) throw new Error('unsupported delta insert')
      const attrs = {}
      for (const [key, value] of Object.entries(op.attributes || {})) {
        if (image && validImageAttribute(key, value)) attrs[key] = value
        else if (block.has(key) || inline.has(key) || ['ins', 'size', 'background'].includes(key)) {
          const [name, style] = normalized(key, value)
          attrs[name] = style
        }
      }
      result.insert(typeof insert === 'string' ? insert : image ? { image: insert.image } : { divider: true }, attrs)
    }
    return result
  }

  let editor, config, lastStatus
  let range = { index: 0, length: 0 }
  function send (type, detail = {}, id, error) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type, detail, id, error }))
  }
  function contents () {
    let root = editor.root
    if (root.querySelector('.ql-cursor')) {
      root = root.cloneNode(true)
      root.querySelectorAll('.ql-cursor').forEach(el => el.remove())
    }
    return { html: root.innerHTML, text: editor.getText(), delta: { ops: editor.getContents().ops } }
  }
  function selection () {
    const current = editor.getSelection() || range
    const max = editor.getLength() - 1
    const index = Math.min(current.index, max)
    return { index, length: Math.min(current.length, max - index) }
  }
  function status () {
    const detail = editor.getFormat(selection())
    if (detail.list === 'unchecked' || detail.list === 'checked') detail.list = 'check'
    const key = JSON.stringify(detail)
    if (key !== lastStatus) {
      lastStatus = key
      send('statuschange', detail)
    }
  }
  function caret (index) {
    range = { index: Math.min(index, editor.getLength() - 1), length: 0 }
    if (!config.readOnly) editor.setSelection(range.index, 0, 'silent')
  }
  function replace (insert, attributes, newline) {
    const { index, length } = selection()
    const change = new Delta().retain(index).delete(length).insert(insert, attributes)
    if (newline) change.insert('\n')
    editor.updateContents(change)
    caret(index + (typeof insert === 'string' ? insert.length : 1) + Number(!!newline))
  }
  function imageTools (event) {
    const bar = document.getElementById('tools')
    bar.replaceChildren()
    bar.hidden = true
    const el = event.target
    if (el.tagName !== 'IMG') return
    const index = editor.getIndex(Quill.find(el))
    if (config.showImgSize) bar.textContent = el.width + ' × ' + el.height
    const button = (label, action) => {
      const btn = document.createElement('button')
      btn.textContent = label
      btn.onclick = () => {
        if (el.isConnected && editor.getIndex(Quill.find(el)) === index && !config.readOnly) action()
        bar.hidden = true
      }
      bar.appendChild(btn)
    }
    if (!config.readOnly && config.showImgResize) {
      for (const factor of [0.8, 1.25]) {
        button(factor < 1 ? '缩小' : '放大', () =>
          editor.formatText(index, 1, { width: String(Math.max(1, Math.round(el.width * factor))), height: false }))
      }
    }
    if (!config.readOnly && config.showImgToolbar) button('删除', () => editor.deleteText(index, 1))
    if (bar.childNodes.length) {
      button('关闭', () => {})
      bar.hidden = false
    }
  }
  function configure (options) {
    if (!editor) {
      config = options
      editor = new Quill('#editor', {
        placeholder: options.placeholder || '',
        readOnly: !!options.readOnly,
        modules: { toolbar: false, history: { delay: 500 } },
        formats: [...block, ...inline, 'image', 'divider']
      })
      editor.root.addEventListener('click', event => {
        if (event.target.closest('a')) event.preventDefault()
        imageTools(event)
      })
      editor.root.addEventListener('focus', () => send('focus', contents()))
      editor.root.addEventListener('blur', () => send('blur', contents()))
      editor.on('text-change', () => send('input', contents()))
      editor.on('editor-change', (name, value) => {
        if (name === 'selection-change' && value) {
          range = value
          status()
        }
      })
      send('ready')
    } else {
      editor.root.setAttribute('data-placeholder', options.placeholder || '')
      if (options.readOnly !== config.readOnly) editor.enable(!options.readOnly)
      config.readOnly = options.readOnly
    }
  }
  function execute (name, options) {
    const { index, length } = selection()
    switch (name) {
      case 'getContents': return contents()
      case 'getSelectionText': return { text: editor.hasFocus() && editor.getSelection() ? editor.getText(index, length) : '' }
      case 'setContents': {
        const delta = options.delta != null ? cleanDelta(options.delta)
          : typeof options.html === 'string' ? cleanDelta(editor.clipboard.convert({ html: sanitize(options.html) })) : null
        if (!delta) throw new Error('expected html or delta')
        editor.setContents(delta)
        editor.history.clear()
        range = { index: editor.getLength() - 1, length: 0 }
        if (editor.hasFocus()) caret(range.index)
        break
      }
      case 'insertImage': {
        if (!imageSource(options.src)) throw new Error('invalid image source')
        const attrs = {}
        for (const name of ['width', 'height', 'alt']) {
          if (options[name] != null && validImageAttribute(name, options[name])) attrs[name] = String(options[name])
        }
        if (options.local) attrs['data-local'] = options.local
        if (options.extClass && validImageAttribute('class', options.extClass)) attrs.class = options.extClass
        if (options.data) attrs['data-custom'] = Object.entries(options.data).map(([k, v]) => k + '=' + v).join(';')
        replace({ image: options.src }, attrs, !options.nowrap)
        break
      }
      case 'insertText': {
        if (typeof options.text !== 'string') throw new Error('expected text')
        const format = editor.getFormat(index, length)
        const attrs = Object.fromEntries(Object.entries(format).filter(([key, v]) => inline.has(key) && !Array.isArray(v)))
        replace(options.text, attrs)
        break
      }
      case 'insertDivider': replace({ divider: true }); break
      case 'format': {
        const [key, value] = normalized(options.name, options.value)
        const previous = editor.getFormat(index, length)[key]
        const next = value === undefined ? !previous : value === previous && key !== 'indent' ? false : value
        if (block.has(key)) editor.formatLine(index, Math.max(1, length), key, next)
        else if (length) editor.formatText(index, length, key, next)
        else {
          if (!editor.hasFocus()) caret(index)
          editor.format(key, next)
        }
        break
      }
      case 'clear': editor.setText(''); caret(0); break
      case 'removeFormat': editor.removeFormat(index, length); break
      case 'undo': editor.history.undo(); break
      case 'redo': editor.history.redo(); break
      case 'scrollIntoView': editor.scrollSelectionIntoView(); break
      case 'blur': editor.blur(); break
      default: throw new Error('unsupported operation')
    }
    status()
  }
  window.__htyfEditorReceive = ({ id, name, options }) => {
    try {
      if (name === 'configure') return configure(options)
      editor.history.cutoff()
      const detail = execute(name, options)
      editor.history.cutoff()
      send('result', detail, id)
    } catch (error) {
      send(name === 'configure' ? 'error' : 'result', {}, id, error.message)
    }
  }
  send('loaded')
})()
