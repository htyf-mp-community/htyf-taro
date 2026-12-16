import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { transformSync } from '@babel/core'
import { afterAll, expect, it } from 'vitest'
import { getBabelConfig } from '../src/babel'
import { viewScripts } from '../src/viewScripts'
import { resolveScriptLoader } from '../src/webpackPlugin'

const root = mkdtempSync(join(tmpdir(), 'htyf-wxs-'))
const src = join(root, 'src')
mkdirSync(src)
writeFileSync(join(src, 'prices.wxs'), '')
writeFileSync(join(src, 'label.wxs'), '')
writeFileSync(join(root, 'outside.wxs'), '')
symlinkSync(join(root, 'outside.wxs'), join(src, 'other.wxs'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

function compile (source: string, file = 'test.tsx') {
  const { plugins } = getBabelConfig({ sourceRoot: src } as any)
  const plugin = plugins.find(p => Array.isArray(p) && p[0] === viewScripts)
  expect(plugin).toBeTruthy()
  return transformSync(source, { filename: join(src, file), babelrc: false, configFile: false,
    plugins: [plugin], parserOpts: { plugins: ['jsx'] } })!.code!
}
const page = (jsx: string) => compile("import {View,Text,Script as Logic} from '@tarojs/components';" + jsx)
const script = (code: string) => compile(code, 'test.wxs')

it('adds the missing Babel loader for existing webpack configs exactly once, leaving other files untouched', () => {
  const loaders = []
  const path = join(process.cwd(), 'examples/taro/src/demo.wxs')
  expect(resolveScriptLoader(path + '.js', loaders)).toBeUndefined()
  const babel = resolveScriptLoader(path, loaders)
  expect(babel?.loader).toContain('babel-loader')
  expect(resolveScriptLoader(path, loaders)).toBe(babel)
  expect(loaders).toHaveLength(1)
})

it('binds static local modules in lexical JSX scope including aliased imports, styles and events', () => {
  const result = page(`
    import './ticket.scss'
    const panel = <View compileMode className={pick()}>
      <Logic src="./label.wxs" module="label" />
      <Logic src={'./prices.wxs'} module={'price'} />
      <View onTouchMove={label.drag} onClick={normal} id="a"><Text>{price.text(4)}</Text></View>
    </View>
  `)
  expect(result).toContain('factories={[require("./label.wxs"), require("./prices.wxs")]}')
  expect(result).toContain('sheets={[require("./ticket.scss")]}')
  expect(result).toContain('(label, price) =>')
  expect(result).toContain('__wxsEvents="onTouchMove"')
  expect(result).not.toContain('compileMode')
  expect(result.match(/pick\(\)/g)).toHaveLength(1)
  expect(result).toContain('__wxsClass={pick()}')
})

it('keeps nested compilation scopes and unrelated scripts independent', () => {
  const result = page(`
    const tree = <View compileMode><Logic src="./label.wxs" module="item" />
      <View compileMode><Logic src="./prices.wxs" module="item" /><Text>{item.a}</Text></View>
      <View onClick={item.tap} />
    </View>
    const custom = Logic => <Logic module="unrelated" />
  `)
  expect(result.match(/factories=/g)).toHaveLength(2)
  expect(result.match(/__wxsEvents=/g)).toHaveLength(4)
  expect(result).toContain('<Logic module="unrelated"')
  expect(compile("import {Script} from 'another'; const x=<Script src={uri}/>")).not.toContain('factories')
})

it('rejects invalid declarations before the page runs', () => {
  const valid = '<Logic src="./label.wxs" module="x" />'
  expect(() => page('const x=<View>' + valid + '</View>')).toThrow('compileMode')
  expect(() => page('const x=<View compileMode={false}>' + valid + '</View>')).toThrow('compileMode')
  expect(() => page('const x=<View compileMode>' + valid + valid + '</View>')).toThrow('duplicate')
  expect(() => page('const x=<View compileMode><Logic src={url} module="x"/></View>')).toThrow('static src')
  expect(() => page('const x=<View compileMode><Logic src="./label.wxs" module="a.b"/></View>')).toThrow('Invalid')
})

it('resolves dependencies only from local WXS files, including real paths', () => {
  for (const path of ['../outside.wxs', './other.wxs', 'https://example.org/a.wxs', 'package', './x.js', './missing.wxs']) {
    expect(() => script("module.exports = require('" + path + "')")).toThrow(/WXS|wxs/)
  }
  expect(() => script('var path = "./label.wxs"; require(path)')).toThrow('literal')
  expect(() => script('module.exports = wx.getStorageSync("key")')).toThrow('Unknown WXS identifier')
  expect(() => script('module.exports = import("./label.wxs")')).toThrow(/Unsupported|Unknown/)
  expect(() => script('name = 42')).toThrow('Undeclared')
})

it('generates ordinary factories with explicit dependency loading, type helpers and independent exports', () => {
  const compiled = script(`
    var label = require('./label.wxs')
    var count = 0
    function next (n) {
      count++
      return label.prefix + count + ':' + n.constructor + ':' + getRegExp('a').test('a')
    }
    module.exports = { next: next }
  `)
  const module = { exports: null as any }
  const dependency = {}
  runInNewContext(compiled, { module, require: name => {
    expect(name).toBe('./label.wxs')
    return dependency
  } })
  const execute = () => {
    const result = { exports: {} as any }
    module.exports(result, item => {
      expect(item).toBe(dependency)
      return { prefix: 'A' }
    }, Date, RegExp, value => value.constructor.name)
    return result.exports
  }
  const first = execute()
  expect(first.next(9)).toBe('A1:Number:true')
  expect(first.next('x')).toBe('A2:String:true')
  expect(execute().next(9)).toBe('A1:Number:true')
})
