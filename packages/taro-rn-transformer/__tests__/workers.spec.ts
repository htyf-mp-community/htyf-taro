import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { runInNewContext } from 'node:vm'
import { buildWorkers, workerEntry } from '../src/workers'

let root: string
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'taro-worker-'))
  fs.mkdirSync(path.join(root, 'workers'))
})
afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

test('compiles relative TypeScript, normalizes paths and watches files without executing app code', () => {
  fs.writeFileSync(path.join(root, 'workers/math.ts'), 'export const double = (v: number) => v * 2')
  fs.writeFileSync(path.join(root, 'workers/job.js'), "const {double} = require('./math'); worker.onMessage(e => worker.postMessage(double(e.message.n)))")
  const watch = jest.fn()
  const result = runInNewContext('(' + buildWorkers(root, 'workers/', watch) + ')')
  expect(watch).toHaveBeenCalledTimes(3)
  expect(result.entries).toEqual(['workers/job.js', 'workers/math.js'])
  const scope: any = { postMessage: jest.fn() }
  runInNewContext(result.prefix + '"workers/job.js",false,"wxfile://usr"' + result.suffix, scope)
  scope.onmessage({ data: result.codec.encode({ n: 18 }) })
  expect(result.codec.decode(scope.postMessage.mock.calls[0][0])).toBe(36)
  const config: any = {}
  runInNewContext(workerEntry(root, 'workers', false), { config })
  expect(config.workerPackage.data.entries).toEqual(result.entries)
})

test('a subpackage is requested lazily with a stable independent chunk name', () => {
  const pack = { path: 'workers', isSubpackage: true }
  const source = workerEntry(root, pack, true)
  expect(source).toMatch(/import\(.*htyf-lazy-[a-f0-9]{16}/)
  expect(source).toBe(workerEntry(root, pack, true))
  expect(workerEntry(root, 'workers', true)).toContain('require(')
  expect(() => workerEntry(root, pack, false)).toThrow(/Webpack/)
})

test('rejects paths outside the source, symlinks and duplicate emitted entries', () => {
  for (const dir of ['', '.', '../', '../workers', 'workers/../workers', '/workers', 'workers//foo', 'node_modules']) {
    expect(() => buildWorkers(root, dir)).toThrow()
  }
  expect(() => buildWorkers(root, 'workers')).toThrow(/没有/)
  const file = path.join(root, 'workers/a.js')
  fs.symlinkSync(root, file)
  expect(() => buildWorkers(root, 'workers')).toThrow(/符号链接/)
  fs.unlinkSync(file)
  fs.writeFileSync(file, 'module.exports = 1')
  fs.writeFileSync(path.join(root, 'workers/a.ts'), 'export default 2')
  expect(() => buildWorkers(root, 'workers')).toThrow(/重复/)
})
