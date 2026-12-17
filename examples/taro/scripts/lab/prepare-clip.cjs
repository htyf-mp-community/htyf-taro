const fs = require('node:fs')
const path = require('node:path')

// Taro's virtual filesystem needs bytes, not a Metro asset id.
module.exports = () => {
  const file = path.resolve(__dirname, '../../src/playground/pages/demos/platform/clip.generated.js')
  const clip = fs.readFileSync(path.join(__dirname, 'track.mp4')).toString('base64')
  const source = 'module.exports = ' + JSON.stringify(clip) + '\n'
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== source) fs.writeFileSync(file, source)
  return clip
}
