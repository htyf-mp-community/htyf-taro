const { dirname, resolve } = require('node:path')
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')

function buildDocument () {
  const dist = dirname(require.resolve('quill/dist/quill.js'))
  const read = name => readFileSync(resolve(dist, name), 'utf8').replace(/^.*sourceMappingURL=.*$/gm, '')
  const browser = readFileSync(resolve(__dirname, '../src/components/Editor/browser.js'), 'utf8')
  // Keep the distribution notice inside the bundled document even when the outer JS is minified.
  const code = ['/*!\n' + read('../LICENSE') + '\n*/', read('quill.js.LICENSE.txt'), read('quill.js'), browser]
    .join('\n;\n').replace(/<\/script/gi, '<\\/script')
  const hash = require('node:crypto').createHash('sha256').update(code).digest('base64')
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data: https: http:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<style>${read('quill.core.css')}
html,body,#editor{height:100%;margin:0}
.ql-container{font:16px -apple-system,sans-serif}
.ql-editor{padding:0;overflow-wrap:anywhere}
.ql-editor.ql-blank:before{left:0;font-style:normal}
.ql-editor img{max-width:100%}
#tools{position:fixed;bottom:0;left:0;right:0;padding:8px;background:#fff;color:#222;border-top:1px solid #ddd}
button{padding:6px 10px;margin-left:6px}
</style></head><body><div id="editor"></div><div id="tools" hidden></div>
<script>${code}</script></body></html>`
}
module.exports = { buildDocument }
if (require.main === module) {
  const output = resolve(__dirname, '../dist/components/Editor')
  mkdirSync(output, { recursive: true })
  writeFileSync(resolve(output, 'document.js'), 'module.exports = ' + JSON.stringify(buildDocument()) + '\n')
}
