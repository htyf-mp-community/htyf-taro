const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

// WeChat workers run in a separate JS context, without the page webpack runtime.
module.exports = function prepareWorkers () {
  const out = path.resolve(__dirname, '../../build/weapp-workers')
  fs.mkdirSync(out, { recursive: true })
  for (const name of ['count', 'primes']) {
    const source = fs.readFileSync(path.resolve(__dirname, '../../src/workers', name + '.ts'), 'utf8')
    const result = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 }
    })
    fs.writeFileSync(path.join(out, name + '.js'), result.outputText)
  }
}
