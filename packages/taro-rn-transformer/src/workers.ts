import * as fs from 'node:fs'
import * as path from 'node:path'
import { createHash } from 'node:crypto'
import { transformSync } from '@babel/core'
import { runWorker, workerCodec } from './workerRuntime'

export type Workers = string | { path: string, isSubpackage?: boolean }

function directory (base: string, workers: Workers) {
  const dir = typeof workers === 'string' ? workers : workers?.path
  if (typeof dir !== 'string' || /[\\:\0?#]/.test(dir)) throw new Error('无效的 workers 目录')
  const parts = dir.replace(/\/$/, '').split('/')
  for (const part of parts) {
    if (!part || part === '..' || part === '.' || part === 'node_modules') throw new Error('无效的 workers 目录')
    base = path.join(base, part)
    if (!fs.lstatSync(base).isDirectory()) throw new Error('workers 必须指向源码内的真实目录')
  }
  return { folder: base, root: parts.join('/') }
}

// Build a closed CommonJS module graph in a *data* chunk. An app never
// executes the worker bodies in Hermes, including during preloading.
export function buildWorkers (base: string, workers: Workers, watch?: (file: string, dir: boolean) => void) {
  const { folder, root } = directory(base, workers)
  const names = new Set<string>()
  const factories: string[] = []
  function collect (dir: string) {
    watch?.(dir, true)
    for (const name of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, name)
      if (name.startsWith('.') || name === 'node_modules') continue
      const stat = fs.lstatSync(file)
      if (stat.isSymbolicLink()) throw new Error('workers 不支持符号链接 ' + name)
      if (stat.isDirectory()) collect(file)
      else if (stat.isFile() && /\.[jt]s$/.test(name) && !name.endsWith('.d.ts')) {
        watch?.(file, false)
        const key = path.relative(base, file).split(path.sep).join('/').replace(/\.ts$/, '.js')
        if (names.has(key)) throw new Error('重复的 Worker 入口 ' + key)
        names.add(key)
        const result = transformSync(fs.readFileSync(file, 'utf8'), {
          filename: file, babelrc: false, configFile: false, sourceType: 'unambiguous',
          presets: [String(require.resolve('@babel/preset-typescript'))],
          plugins: [String(require.resolve('@babel/plugin-transform-modules-commonjs'))]
        })
        factories.push(JSON.stringify(key) + ':function(module,exports,require,worker){\n' + result.code + '\n}')
      }
    }
  }
  collect(folder)
  if (!names.size) throw new Error('workers 目录内没有 .js 或 .ts 文件')
  const codec = '(' + workerCodec.toString() + ')()'
  const prefix = '(' + runWorker.toString() + ')('
  const suffix = ',{' + factories.join(',\n') + '},' + codec + ');'
  const bytes = Buffer.byteLength(prefix + suffix)
  return '{root:' + JSON.stringify(root) + ',entries:' + JSON.stringify([...names]) +
    ',bytes:' + bytes + ',codec:' + codec + ',prefix:' + JSON.stringify(prefix) + ',suffix:' + JSON.stringify(suffix) + '}'
}

export function workerEntry (base: string, workers: Workers, webpack: boolean) {
  if (workers == null) return ''
  const { root } = directory(base, workers)
  if (typeof workers !== 'string' && workers.isSubpackage) {
    if (!webpack) throw new Error('Worker 分包需要 HTYF Webpack 构建')
    const id = createHash('sha256').update('workers:' + root).digest('hex').slice(0, 16)
    return "config.workerPackage = { root: " + JSON.stringify(root) +
      ", load: () => import(/* webpackChunkName: 'htyf-lazy-" + id +
      "' */ '@htyf-mp/taro-rn-supporter/entry-file.js?htyf-workers').then(m => m.default) }"
  }
  return 'config.workerPackage = { root: ' + JSON.stringify(root) + ', data: ' +
    (webpack ? "require('@htyf-mp/taro-rn-supporter/entry-file.js?htyf-workers').default" : buildWorkers(base, workers)) + ' }'
}
