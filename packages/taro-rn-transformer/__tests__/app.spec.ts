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
