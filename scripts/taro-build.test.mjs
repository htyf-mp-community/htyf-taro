import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

const require = createRequire(import.meta.url)
const packages = new URL('../packages/', import.meta.url)
const example = require('../examples/taro/package.json')
const official = new Set(['babel-preset-taro', 'eslint-config-taro', 'babel-plugin-transform-react-jsx-to-rn-stylesheet', 'postcss-pxtransform'])

test('all Taro compiler, component, runtime and peer dependencies match the example CLI', () => {
  const version = example.devDependencies['@tarojs/cli']
  const manifests = fs.readdirSync(packages, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && fs.existsSync(new URL(entry.name + '/package.json', packages)))
    .map(entry => require('../packages/' + entry.name + '/package.json'))
  for (const pkg of [...manifests, example]) {
    for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
      for (const [name, value] of Object.entries(pkg[section] || {})) {
        if (name.startsWith('@tarojs/') || official.has(name)) {
          assert.equal(value, version, pkg.name + ' ' + section + ' ' + name)
        }
      }
    }
  }
  assert.equal(fs.readFileSync(new URL('../examples/taro/webpack.config.mjs', import.meta.url), 'utf8'),
    fs.readFileSync(new URL('taro-plugin-platform/webpack.config.mjs', packages), 'utf8'))
})

test('supporter uses its own Taro config types even if service can see a different hoisted Taro', t => {
  const local = createRequire(new URL('taro-rn-supporter/package.json', packages))
  const ts = local('typescript')
  const config = local.resolve('./tsconfig.json')
  const raw = ts.readConfigFile(config, ts.sys.readFile)
  const { options } = ts.parseJsonConfigFileContent(raw.config, ts.sys, path.dirname(config))
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'taro-types-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const types = '@tarojs/taro/types/compile'
  const shadow = path.join(root, 'node_modules', types + '.d.ts')
  fs.mkdirSync(path.dirname(shadow), { recursive: true })
  fs.writeFileSync(shadow, "export interface IProjectConfig { cssMinimizer?: 'parcelCss' }")
  const importer = path.join(root, 'node_modules/@tarojs/service/dist/Config.d.ts')
  const resolve = opts => ts.resolveModuleName(types, importer, opts, ts.sys).resolvedModule.resolvedFileName
  assert.equal(fs.realpathSync(resolve({ ...options, paths: undefined })), fs.realpathSync(shadow))
  assert.equal(fs.realpathSync(resolve(options)), fs.realpathSync(local.resolve(types + '/index.d.ts')))
})

test('Babel identifies HTYF business code and preserves the native renderer and production mode', () => {
  const { getBabelConfig } = require('../packages/taro-rn-supporter/dist/babel')
  const { plugins } = getBabelConfig({
    env: { NODE_ENV: '"production"' },
    defineConstants: { FROM_PROJECT: '1', OVERRIDE: '1' },
    htyf: { defineConstants: { OVERRIDE: '2' } }
  })
  const defines = plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'babel-plugin-global-define')[1]
  assert.equal(defines['process.env.TARO_ENV'], 'htyf')
  assert.equal(defines['process.env.TARO_PLATFORM'], 'rn')
  assert.equal(defines['process.env.NODE_ENV'], 'production')
  assert.equal(defines.FROM_PROJECT, 1)
  assert.equal(defines.OVERRIDE, 2)
})

test('a successful runner without new files cannot package a stale RN or miniapp build', async t => {
  const appPath = fs.mkdtempSync(path.join(os.tmpdir(), 'taro no output-'))
  t.after(() => fs.rmSync(appPath, { recursive: true, force: true }))
  const nodeModulesPath = path.join(appPath, 'node_modules')
  const runner = path.join(nodeModulesPath, '@htyf-mp/taro-rn-runner')
  fs.mkdirSync(runner, { recursive: true })
  fs.writeFileSync(path.join(runner, 'index.js'), 'module.exports = async () => 0')
  const write = (name, data) => fs.writeFileSync(path.join(appPath, name), data)
  write('package.json', JSON.stringify({ ...example, version: '1.2.3' }))
  write('htyf.config.json', JSON.stringify({ name: 'Test', appid: 'demo', assetsHost: 'https://example.org' }))
  write('webpack.config.mjs', 'export default {}')
  for (const dir of ['dist', 'dist_htyf']) fs.mkdirSync(path.join(appPath, dir))
  write('dist/index.bundle', 'old native')
  write('dist/demo_v1_2_3.bundle', 'old remote')
  write('dist_htyf/dist.dgz', 'last good package')

  let platform
  require('../packages/taro-plugin-platform')({
    registerPlatform: value => { platform = value },
    paths: { appPath, nodeModulesPath },
    runOpts: { options: { args: { 'non-interactive': true } } }
  })
  await assert.rejects(platform.fn({ config: { platform: 'htyf' } }), /\.htyf-build-.*demo_v1_2_3\.bundle/)
  assert.equal(require(path.join(appPath, 'package.json')).version, '1.2.3')
  assert.equal(fs.readFileSync(path.join(appPath, 'dist_htyf/dist.dgz'), 'utf8'), 'last good package')
  assert.deepEqual(fs.readdirSync(appPath).filter(name => name.startsWith('.htyf-')), [])
})

test('runner keeps remote and standalone CLI arguments separate and propagates child failures', async t => {
  const run = require('../packages/taro-rn-runner')
  const appPath = fs.mkdtempSync(path.join(os.tmpdir(), 'taro runner-'))
  t.after(() => fs.rmSync(appPath, { recursive: true, force: true }))
  const cli = path.join(appPath, 'node_modules/@react-native-community/cli/build/bin.js')
  fs.mkdirSync(path.dirname(cli), { recursive: true })
  fs.writeFileSync(cli, `
    const fs = require('node:fs')
    const args = process.argv.slice(2)
    const { TARO_ENV, APP_EXPOSES_OPTIONS, APP_ID, APP_VERSION } = process.env
    fs.writeFileSync('invocation.json', JSON.stringify({ args, TARO_ENV, APP_EXPOSES_OPTIONS, APP_ID, APP_VERSION }))
    if (APP_ID === 'fail') process.exit(23)
    if (args.includes('--entry-file')) fs.writeFileSync(args[args.indexOf('--bundle-output') + 1], 'native')
  `)
  const invocation = () => JSON.parse(fs.readFileSync(path.join(appPath, 'invocation.json')))
  const bundleOutput = path.join(appPath, 'dist ios', 'index.bundle')
  const remote = { appid: 'demo', version: '1.2.3', name: 'demo_v1_2_3' }
  const parentExposes = process.env.APP_EXPOSES_OPTIONS
  const options = { deviceType: 'ios', bundleOutput }
  await run(appPath, { ...options, remote })
  const child = invocation()
  assert.equal(child.TARO_ENV, 'htyf')
  assert.equal(child.APP_ID, remote.appid)
  assert.equal(child.APP_VERSION, remote.version)
  assert.deepEqual(JSON.parse(child.APP_EXPOSES_OPTIONS), remote)
  assert.equal(process.env.APP_EXPOSES_OPTIONS, parentExposes)
  assert(!child.args.includes('--entry-file'))
  assert(!child.args.includes('--reset-cache'))
  await run(appPath, { ...options, resetCache: true })
  const native = invocation()
  assert.equal(native.APP_EXPOSES_OPTIONS, '')
  assert(native.args.includes('--reset-cache'))
  assert.equal(native.args[native.args.indexOf('--entry-file') + 1], 'index.js')
  assert.equal(fs.readFileSync(bundleOutput, 'utf8'), 'native')
  const finishes = []
  await assert.rejects(run(appPath, {
    ...options, remote: { ...remote, appid: 'fail' },
    onBuildFinish: result => finishes.push(result)
  }), /构建失败: 23/)
  assert.equal(finishes.length, 1)
  assert.match(finishes[0].error.message, /构建失败: 23/)
})
