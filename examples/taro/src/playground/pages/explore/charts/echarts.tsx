import * as echarts from 'echarts/core';
import {
  BarChart,
  BoxplotChart,
  CandlestickChart,
  CustomChart,
  EffectScatterChart,
  FunnelChart,
  GaugeChart,
  GraphChart,
  HeatmapChart,
  LineChart,
  LinesChart,
  MapChart,
  ParallelChart,
  PictorialBarChart,
  PieChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  ThemeRiverChart,
  TreeChart,
  TreemapChart
} from 'echarts/charts';
import {
  TitleComponent,
  TooltipComponent,
  GridComponent,
  DatasetComponent,
  TransformComponent,
  LegendComponent,
  VisualMapComponent,
  ToolboxComponent,
  DataZoomComponent,
  GraphicComponent,
  PolarComponent,
  TimelineComponent,
  BrushComponent,
  MarkLineComponent,
  MarkAreaComponent,
  MarkPointComponent,
  SingleAxisComponent,
  ParallelComponent,
  CalendarComponent,
  GeoComponent,
} from 'echarts/components';
import { LabelLayout, UniversalTransition } from 'echarts/features';
import { useEffect, useRef } from 'react';
import { useWindowDimensions } from '../../../platform/screen';
import { SVGRenderer, SecondaryRenderer, SecondaryChart, SvgChart, secondaryType, secondaryLabel, rendererPlatform } from './renderers';
import { Text, View } from '@tarojs/components';

import './echarts.scss';

// 注册必须的组件
echarts.use([
  TitleComponent,
  TooltipComponent,
  GridComponent,
  DatasetComponent,
  TransformComponent,
  DataZoomComponent,
  ToolboxComponent,
  GraphicComponent,
  PolarComponent,
  VisualMapComponent,
  TimelineComponent,
  BrushComponent,
  ParallelComponent,
  CalendarComponent,
  DatasetComponent,
  CustomChart,
  ThemeRiverChart,
  PictorialBarChart,
  GaugeChart,
  FunnelChart,
  SankeyChart,
  ParallelChart,
  SunburstChart,
  TreeChart,
  TreemapChart,
  GraphChart,
  BoxplotChart,
  RadarChart,
  CandlestickChart,
  BarChart,
  LineChart,
  LinesChart,
  HeatmapChart,
  EffectScatterChart,
  ScatterChart,
  MapChart,
  PieChart,
  LabelLayout,
  UniversalTransition,
  SVGRenderer,
  SecondaryRenderer,
  LegendComponent,
  MarkLineComponent,
  MarkPointComponent,
  MarkAreaComponent,
  SingleAxisComponent,
  GeoComponent,
]);

const E_HEIGHT = 320;

interface EchartsPageProps {
  option?: any;
  width?: number;
  height?: number;
  onSVGInit?: (chart: any) => void;
  onSkiaInit?: (chart: any) => void;
}
export default function EchartsPage({ option, width: requestedWidth, height = E_HEIGHT, onSVGInit, onSkiaInit }:EchartsPageProps) {
  const { width: windowWidth } = useWindowDimensions();
  const width = requestedWidth ?? windowWidth;
  const svgRef = useRef<any>(null);
  const skiaRef = useRef<any>(null);
  useEffect(() => {
    let chart: echarts.ECharts;
    let cleanup: unknown;
    if (svgRef.current) {
      // @ts-ignore
      chart = echarts.init(svgRef.current, 'light', {
        renderer: 'svg',
        width,
        height
      });
      option && chart.setOption(option);
      cleanup = onSVGInit?.(chart);
    }
    return () => {
      if (typeof cleanup === 'function') cleanup();
      chart?.dispose();
    };
  }, [option, width, height]);

  useEffect(() => {
    let chart: echarts.ECharts;
    let cleanup: unknown;
    if (skiaRef.current) {
      // @ts-ignore
      chart = echarts.init(skiaRef.current, 'light', {
        renderer: secondaryType,
        width,
        height
      });
      option && chart.setOption(option);
      cleanup = onSkiaInit?.(chart);
    }
    return () => {
      if (typeof cleanup === 'function') cleanup();
      chart?.dispose();
    };
  }, [option, width, height]);

  return (
    <View>
      <View className='charts-container'>
        <View className='charts-render'>
          <View className='charts-indicator' />
          <Text className='charts-label'>{rendererPlatform} SVG</Text>
          <Text className='charts-tag'>SVG</Text>
        </View>
        <SvgChart ref={svgRef} />
      </View>
      <View className='charts-container'>
        <View className='charts-render'>
          <View className='charts-indicator' style={{backgroundColor: '#12816e'}} />
          <Text className='charts-label'>{rendererPlatform} {secondaryLabel}</Text>
          <Text className='charts-tag' style={{color: '#066b5f', backgroundColor: '#e3f8f2'}}>{secondaryLabel}</Text>
        </View>
        <SecondaryChart useRNGH ref={skiaRef} />
      </View>
    </View>
  );
}
