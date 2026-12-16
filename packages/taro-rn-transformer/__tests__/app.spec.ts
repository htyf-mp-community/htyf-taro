import * as path from 'node:path'
import { transformSync } from '@babel/core'

import { transform } from '../src/index'

const App = `class HomeScreen extends React.Component {
  render () {
    return this.porps.children
  }
}`

function run (overrides = {}) {
  const options = {
    projectRoot: path.resolve(__dirname),
    isEntryFile: () => { return true },
    nextTransformer: ({ src }) => { return src },
    ...overrides
  }
  const code = transform({ src: App, filename: './src/app', options })
  return code
}

describe('app-loader', () => {
  it('app', () => {
    const result = run()
    expect(result.replace(/[ \t]+$/gm, '')).toMatchSnapshot()
  })
})

it('loads app metadata before user code and attaches the custom bar only to declared tab pages', () => {
  const utils = require('../src/utils')
  const pages = ['pages/home', 'pages/details', 'pages/profile']
  const config = { pages, tabBar: { custom: true, list: [{ pagePath: pages[0] }, { pagePath: '/' + pages[2] }] } }
  const read = jest.spyOn(utils, 'getConfigContent').mockReturnValue(config)
  try {
    const bar = () => null
    for (const designWidth of [640, (size: number) => size * 2, { designWidth (size: number) { return size * 2 } }.designWidth]) {
      const code = transformSync(run({ designWidth }), {
        babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs']
      })!.code!
      const root: any = {}
      const captured = []
      const modules = (id: string) => {
        if (id === 'react-native-gesture-handler') return {}
        if (id === 'react-native') return { AppRegistry: { registerComponent: jest.fn() } }
        if (id === '@htyf-mp/taro-runtime-rn') return {
          createPageConfig: (page, _config, custom) => ({ page, custom }),
          createReactNativeApp: jest.fn()
        }
        if (id === './src/app.config') return { __esModule: true, default: Object.freeze(config) }
        const app = root.__taroAppConfig
        expect(app.taroVersion).toBe(require('@tarojs/taro/package.json').version)
        const width = app.appConfig.designWidth
        expect(typeof width === 'number' ? width : width(320)).toBe(640)
        captured.push(id)
        return id === './src/custom-tab-bar/index' ? { default: bar } : id
      }
      new Function('global', 'require', 'exports', code)(root, modules, {})
      expect(captured).toEqual(['@htyf-mp/taro-rn', './src/app', './src/custom-tab-bar/index', ...pages.map(p => './src/' + p)])
      expect(root.__taroAppConfig.pageList.map(p => p.component.custom)).toEqual([bar, undefined, bar])
    }
    read.mockReturnValue({ ...config, tabBar: { ...config.tabBar, custom: false } })
    expect(run()).not.toContain('custom-tab-bar')
  } finally {
    read.mockRestore()
  }
})

it('exports a component for the HTYF host and registers only standalone RN apps', () => {
  const previous = process.env.APP_EXPOSES_OPTIONS
  try {
    process.env.APP_EXPOSES_OPTIONS = '{"name":"demo_v1"}'
    expect(run()).toContain('export default Root()')
    expect(run()).not.toContain('AppRegistry')
    delete process.env.APP_EXPOSES_OPTIONS
    expect(run()).toContain('AppRegistry.registerComponent(')
    expect(run()).not.toContain('export default Root()')
  } finally {
    if (previous === undefined) delete process.env.APP_EXPOSES_OPTIONS
    else process.env.APP_EXPOSES_OPTIONS = previous
  }
})

it('keeps cached app config immutable and reports ambiguous router names before bundling', () => {
  const utils = require('../src/utils')
  const { getAppPages } = require('../src/app')
  const config = { pages: ['pages/home'], subPackages: [{ root: 'more', pages: ['/index'] }] }
  const read = jest.spyOn(utils, 'getConfigContent').mockReturnValue(config)
  try {
    expect(getAppPages('app')).toEqual(['/pages/home', '/more/index'])
    expect(getAppPages('app')).toEqual(['/pages/home', '/more/index'])
    expect(config.pages).toEqual(['pages/home'])
    read.mockReturnValue({ pages: ['pages/foo-bar', 'pages/foo/bar'] })
    expect(() => getAppPages('app')).toThrow(/foo-bar.*foo\/bar|foo\/bar.*foo-bar/)
    read.mockReturnValue({ pages: ['pages/home'], tabBar: { list: [{ pagePath: 'pages/missing' }] } })
    expect(() => getAppPages('app')).toThrow(/tabBar.*missing/)
  } finally {
    read.mockRestore()
  }
})
