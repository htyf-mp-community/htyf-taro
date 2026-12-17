export {
  SVGRenderer, SkiaRenderer as SecondaryRenderer,
  SvgChart, SkiaChart as SecondaryChart
} from '@wuba/react-native-echarts'
// The native adapter registers Skia in addition to ECharts' built-in renderers.
// @ts-expect-error ECharts' type only lists canvas and svg.
export const secondaryType: NonNullable<Parameters<typeof import('echarts/core').init>[2]>['renderer'] = 'skia'
export const secondaryLabel = 'Skia'
export const rendererPlatform = 'React Native'
