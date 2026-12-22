import {useEffect, useRef} from 'react';
import {
  AreaSeries,
  ColorType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from 'lightweight-charts';

interface EquityCurveChartProps {
  data: {time: number; value: number}[];
  startingBalance: number;
}

export function EquityCurveChart({data, startingBalance}: EquityCurveChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Area'> | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: {type: ColorType.Solid, color: '#0B0F14'},
        textColor: '#8B9BB0',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: {color: '#161E29'},
        horzLines: {color: '#161E29'},
      },
      rightPriceScale: {borderColor: '#212B38'},
      timeScale: {borderColor: '#212B38', timeVisible: true, secondsVisible: false},
    });

    const isPositive =
      data.length === 0 || data[data.length - 1].value >= startingBalance;

    const area = chart.addSeries(AreaSeries, {
      lineColor: isPositive ? '#22C55E' : '#EF4444',
      topColor: isPositive ? 'rgba(34, 197, 94, 0.20)' : 'rgba(239, 68, 68, 0.20)',
      bottomColor: 'rgba(11, 15, 20, 0)',
      lineWidth: 2,
    });

    chartRef.current = chart;
    seriesRef.current = area;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !chartRef.current) return;
      const {width, height} = entry.contentRect;
      if (width > 0 && height > 0) {
        chartRef.current.applyOptions({width, height});
      }
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [data.length, startingBalance]);

  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart || data.length === 0) return;

    const uniqueByTime = new Map<number, number>();
    for (const pt of data) {
      uniqueByTime.set(pt.time, pt.value);
    }
    const sorted = Array.from(uniqueByTime.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([time, value]) => ({time: time as Time, value}));

    series.setData(sorted);
    chart.timeScale().fitContent();
  }, [data]);

  return (
    <div
      ref={containerRef}
      className="h-[240px] w-full sm:h-[270px]"
      aria-label="Backtest equity curve"
    />
  );
}
