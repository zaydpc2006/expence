import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import { GridComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

echarts.use([BarChart, LineChart, PieChart, ScatterChart, GridComponent, SVGRenderer]);

export function EChart({ option, height, onPosition }: { option: echarts.EChartsCoreOption; height: number; onPosition?: (fraction: number) => void }) {
  const [width, setWidth] = useState(0);
  const svg = useMemo(() => {
    if (width < 1) return '';
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width, height });
    try {
      chart.setOption({ ...option, animation: false });
      // ECharts emits SVG pointer-events="visible", which Android's React Native
      // view enum does not accept. Chart touches are handled by the enclosing View.
      return chart.renderToSVGString().replace(/\s+pointer-events="[^"]*"/g, '');
    } finally { chart.dispose(); }
  }, [width, height, option]);
  return <View onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))} style={{ height }}
    onStartShouldSetResponder={onPosition ? () => true : undefined}
    onResponderRelease={onPosition ? (event) => onPosition(Math.max(0, Math.min(1, event.nativeEvent.locationX / (width || 1)))) : undefined}>
    <View pointerEvents="none">{!!svg && <SvgXml xml={svg} width={width} height={height} />}</View>
  </View>;
}
