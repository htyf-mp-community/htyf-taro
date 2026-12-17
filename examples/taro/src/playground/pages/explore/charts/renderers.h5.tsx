import { forwardRef } from 'react'
export { SVGRenderer, CanvasRenderer as SecondaryRenderer } from 'echarts/renderers'

export const secondaryType = 'canvas'
export const secondaryLabel = 'Canvas'
export const rendererPlatform = 'Web'

// ECharts needs the DOM container itself, not a Taro component instance.
export const SvgChart = forwardRef<HTMLDivElement>((_, ref) => <div ref={ref} />)
type ChartProps = { svg?: string, width?: number, height?: number, useRNGH?: boolean }
export const SecondaryChart = forwardRef<HTMLDivElement, ChartProps>(({ svg, width, height }, ref) =>
  svg
    ? <img src={'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg)} width={width} height={height}
        style={{ maxWidth: '100%', height: 'auto' }} alt='图表原始矢量图' />
    : <div ref={ref} />
)
