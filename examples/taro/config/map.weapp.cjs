// The Sicily SVG contains a large embedded raster. Keep the vector map and
// its named regions, with lower coordinate precision for the WeChat package.
const { optimize } = require('svgo')
module.exports = function mapSource(source) {
  const svg = source.slice(source.indexOf('<svg'), source.lastIndexOf('</svg>') + 6)
  if (!svg) throw Error('Missing SVG in ' + this.resourcePath)
  const { data } = optimize(svg, {
    plugins: [
      'removeMetadata', 'removeEditorsNSData', 'removeRasterImages', 'removeComments',
      { name: 'convertPathData', params: { floatPrecision: 1 } }
    ]
  })
  return 'export default ' + JSON.stringify(data)
}
