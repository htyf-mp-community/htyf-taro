import * as path from 'node:path'

import { transform } from '../src/index'

const Home = `import '../../app.scss';
import * as React from 'React'
class HomeScreen extends React.Component {
  render () {
    return null
  }
}`

const Page = `
import * as React from 'React'
class HomeScreen extends React.Component {
  render () {
    return null
  }
}
`

function run () {
  const options = {
    projectRoot: path.resolve(__dirname),
    isEntryFile: () => { return false },
    nextTransformer: ({ src }) => { return src }
  }
  const code = transform({ src: Page, filename: path.join(__dirname, 'src/pages/index/index.htyf.ts'), options })
  return code
}

describe('page-loader', () => {
  it('page', () => {
    const result = run()
    expect(result).toMatch(Home)
  })
})
