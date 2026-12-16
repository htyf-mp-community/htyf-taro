import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { transformSync } from '@babel/core'
import { expect, it } from 'vitest'
import { getBabelConfig, shareElementKey } from '../src/babel'
import { nativeComponents } from '../src/nativeComponents'

function compileNative (filename: string, source: string, sourceRoot = 'src') {
  const { plugins } = getBabelConfig({ sourceRoot } as any, filename.endsWith('.config.ts'))
  const plugin = plugins.find(p => Array.isArray(p) && p[0] === nativeComponents)
  expect(plugin).toBeTruthy()
  return transformSync(source, { filename, babelrc: false, configFile: false, plugins: [plugin],
    parserOpts: { plugins: ['jsx'] } })!.code!
}

it('adds lazy local imports to usingComponents without modifying paths or loading remote plugins', () => {
  const result = compileNative('src/pages/list/index.config.ts', `export default definePageConfig({
    usingComponents: { 'service-card': './card', badge: '/shared/badge', plugin: 'plugin://vendor/item',
      other: dynamic, wxml: './view.wxml', [someKey]: './ignored' }
  })`)
  expect(result).toContain("'service-card': './card'")
  expect(result).toContain('__htyfUsingComponents')
  expect(result).toContain('"service-card": () => require("./card")')
  expect(result).toContain('"badge": () => require("../../shared/badge")')
  expect(result.match(/require\(/g)).toHaveLength(2)
  expect(compileNative('src/app.config.ts', 'export default {"usingComponents":{ badge:"/shared/badge" }}'))
    .toContain('require("./shared/badge")')
})

it('compiles custom JSX tags once per source file, preserving attributes, nested JSX and user bindings', () => {
  const source = `const _HtyfNativeComponent = 1
    export const card = <service-card id="a"><label-chip /><Widget.Item/><Slot name="title" /></service-card>`
  const compiled = compileNative('src/components/list.tsx', source)
  expect(compiled.match(/from "@htyf-mp\/taro-components-rn"/g)).toHaveLength(1)
  expect(compiled).toContain('id="a" __htyfTag="service-card"')
  expect(compiled).toContain('__htyfTag="label-chip"')
  expect(compiled).toContain('Widget.Item')
  expect(compiled).toContain('<Slot name="title"')
  expect(compiled).not.toContain('<_HtyfNativeComponent ')
  expect(compileNative('node_modules/external/view.tsx', source)).not.toContain('__htyfTag')
  expect(compileNative('src/list.tsx', 'const x = <View><Text /></View>')).not.toContain('NativeComponent')
})

it('does not run the JS entry of a WXML component on a platform without an adapter', () => {
  const root = mkdtempSync(join(tmpdir(), 'htyf-slots-config-'))
  try {
    const write = name => writeFileSync(join(root, name), '')
    const compile = () => compileNative(join(root, 'app.config.ts'),
      "export default { usingComponents: { 'coupon-card': './coupon' } }", root)
    write('coupon.wxml')
    write('coupon.js')
    expect(compile()).not.toContain('__htyfUsingComponents')
    write('coupon.ios.tsx')
    expect(compile()).not.toContain('__htyfUsingComponents')
    write('coupon.htyf.tsx')
    expect(compile()).toContain('"coupon-card": () => require("./coupon")')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

function transform (source: string) {
  const { plugins } = getBabelConfig({} as any)
  expect(plugins).toContain(shareElementKey)
  return transformSync(source, { babelrc: false, configFile: false, plugins: [shareElementKey],
    parserOpts: { plugins: ['jsx'] } })!.code!
}

it('forwards legacy keys on Taro ShareElement imports while preserving React keys', () => {
  const result = transform(`
    import {ShareElement as Hero} from '@tarojs/components'
    const card = <Hero key="card" transform />
    const row = <Hero key={id} transform />
    const item = <Hero key="row" mapkey="explicit" />
  `)
  expect(result).toContain('mapkey="card" key="card"')
  expect(result).toContain('mapkey={id} key={id}')
  expect(result.match(/mapkey=/g)).toHaveLength(3)
  expect(result).toContain('mapkey="explicit"')
})

it('does not affect unrelated JSX or repeat a key expression with side effects', () => {
  const result = transform(`
    import {ShareElement as Custom} from 'other'
    import {ShareElement} from '@tarojs/components'
    const a = <Custom key="card" />
    const b = <ShareElement key={next()} />
    const render = ShareElement => <ShareElement key="private" />
  `)
  expect(result).not.toContain('mapkey=')
  expect(result.match(/next\(\)/g)).toHaveLength(1)
})

it('splits only componentPlaceholder targets into stable async requests in page and app configs', () => {
  const output = compileNative('src/pages/list/index.config.ts', `export default {
    usingComponents: { 'status-card': '/catalog/status', small: '../../catalog/status', loading: './loader', a: 'plugin://remote/a' },
    componentPlaceholder: { 'status-card': 'loading', small: 'view', a: 'view' }
  }`)
  expect(output).toContain('loading: \'./loader\'')
  expect(output).toContain('"loading": () => require("./loader")')
  expect(output).toContain('__htyfAsyncComponents')
  expect(output).toContain('path: "catalog/status"')
  expect(output).toContain('placeholder: "loading"')
  expect(output.match(/import\(/g)).toHaveLength(2)
  expect(output).not.toContain('require("../../catalog/status")')
  const identifiers = output.match(/htyf-lazy-[0-9a-f]{16}/g)!
  expect(identifiers).toHaveLength(2)
  expect(identifiers[0]).toBe(identifiers[1])
  const app = compileNative('src/app.config.ts', `export default {
    "componentPlaceholder": { status: "view" }, usingComponents: { status: '/catalog/status' }
  }`)
  expect(app).toContain(identifiers[0])
  expect(compileNative('src/app.config.ts', `export default {
    usingComponents: { self: "./item", button: 'plugin://remote/button' },
    componentPlaceholder: { self: 'self', button: 'view' }
  }`)).not.toContain('__htyfAsyncComponents')
})
