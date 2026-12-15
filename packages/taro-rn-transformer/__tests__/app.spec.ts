import * as path from 'node:path'

import { transform } from '../src/index'

const App = `class HomeScreen extends React.Component {
  render () {
    return this.porps.children
  }
}`

function run () {
  const options = {
    projectRoot: path.resolve(__dirname),
    isEntryFile: () => { return true },
    nextTransformer: ({ src }) => { return src }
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
