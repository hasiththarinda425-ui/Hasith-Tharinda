import {useEffect, useRef} from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import type {
  Candle,
  ChartSignalMarker,
  IndicatorSnapshot,
  SupportResistanceLevels,
  TradePlan,
} from '../lib/types';

interface CandlestickChartProps {
  candles: Candle[];
  snapshots: IndicatorSnapshot[];
  markers: ChartSignalMarker[];
  decimals: number;
  showEma: boolean;
  showSignals: boolean;
  showSr: boolean;
  srLevels: SupportResistanceLevels | null;
  tradePlan: TradePlan | null;
}

export function CandlestickChart({
  candles,
  snapshots,
  markers,
  decimals,
  showEma,
  showSignals,
  showSr,
  srLevels,
  tradePlan,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const ema21Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema200Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);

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
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {color: '#3B82F6', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#1E293B'},
        horzLine: {color: '#3B82F6', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#1E293B'},
      },
      rightPriceScale: {
        borderColor: '#212B38',
        scaleMargins: {top: 0.12, bottom: 0.12},
      },
      timeScale: {
        borderColor: '#212B38',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: true,
      handleScale: true,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#16A34A',
      downColor: '#DC2626',
      borderVisible: false,
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
      priceFormat: {
        type: 'price',
        precision: decimals,
        minMove: 1 / Math.pow(10, decimals),
      },
    });

    const ema21 = chart.addSeries(LineSeries, {
      color: '#38BDF8',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const ema50 = chart.addSeries(LineSeries, {
      color: '#F59E0B',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const ema200 = chart.addSeries(LineSeries, {
      color: '#94A3B8',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const markersPlugin = createSeriesMarkers(candleSeries, []);

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    ema21Ref.current = ema21;
    ema50Ref.current = ema50;
    ema200Ref.current = ema200;
    markersPluginRef.current = markersPlugin;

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
      candleSeriesRef.current = null;
      ema21Ref.current = null;
      ema50Ref.current = null;
      ema200Ref.current = null;
      markersPluginRef.current = null;
      priceLinesRef.current = [];
    };
  }, [decimals]);

  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const ema21 = ema21Ref.current;
    const ema50 = ema50Ref.current;
    const ema200 = ema200Ref.current;
    const chart = chartRef.current;
    if (!candleSeries || !ema21 || !ema50 || !ema200 || !chart) return;

    if (candles.length === 0) return;

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );

    if (showEma) {
      ema21.setData(
        snapshots
          .filter((s) => s.ema21 !== null)
          .map((s) => ({time: s.time as Time, value: s.ema21!})),
      );
      ema50.setData(
        snapshots
          .filter((s) => s.ema50 !== null)
          .map((s) => ({time: s.time as Time, value: s.ema50!})),
      );
      ema200.setData(
        snapshots
          .filter((s) => s.ema200 !== null)
          .map((s) => ({time: s.time as Time, value: s.ema200!})),
      );
    } else {
      ema21.setData([]);
      ema50.setData([]);
      ema200.setData([]);
    }

    if (markersPluginRef.current) {
      if (showSignals) {
        const seriesMarkers: SeriesMarker<Time>[] = markers.map((m) => ({
          time: m.time as Time,
          position: m.direction === 'BUY' ? 'belowBar' : 'aboveBar',
          color: m.direction === 'BUY' ? '#22C55E' : '#EF4444',
          shape: m.direction === 'BUY' ? 'arrowUp' : 'arrowDown',
          text: m.direction === 'BUY' ? `BUY ${m.score}/4` : `SELL ${m.score}/4`,
        }));
        markersPluginRef.current.setMarkers(seriesMarkers);
      } else {
        markersPluginRef.current.setMarkers([]);
      }
    }

    // Clear old trade plan & S/R price lines
    for (const line of priceLinesRef.current) {
      candleSeries.removePriceLine(line);
    }
    priceLinesRef.current = [];

    if (showSr && srLevels) {
      srLevels.supports.slice(0, 2).forEach((lvl, idx) => {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: lvl,
            color: idx === 0 ? 'rgba(34, 197, 94, 0.65)' : 'rgba(34, 197, 94, 0.35)',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: idx === 0,
            title: `S${idx + 1}`,
          }),
        );
      });
      srLevels.resistances.slice(0, 2).forEach((lvl, idx) => {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: lvl,
            color: idx === 0 ? 'rgba(239, 68, 68, 0.65)' : 'rgba(239, 68, 68, 0.35)',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: idx === 0,
            title: `R${idx + 1}`,
          }),
        );
      });
    }

    if (tradePlan) {
      priceLinesRef.current.push(
        candleSeries.createPriceLine({
          price: tradePlan.entry,
          color: '#3B82F6',
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'ENTRY',
        }),
      );
      priceLinesRef.current.push(
        candleSeries.createPriceLine({
          price: tradePlan.stopLoss,
          color: '#EF4444',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'SL',
        }),
      );
      priceLinesRef.current.push(
        candleSeries.createPriceLine({
          price: tradePlan.tp1,
          color: '#22C55E',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: 'TP1',
        }),
      );
      priceLinesRef.current.push(
        candleSeries.createPriceLine({
          price: tradePlan.tp2,
          color: '#16A34A',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'TP2',
        }),
      );
    }

    const totalBars = candles.length;
    const fromIdx = Math.max(0, totalBars - 110);
    chart.timeScale().setVisibleLogicalRange({
      from: fromIdx,
      to: totalBars + 6,
    });
  }, [candles, snapshots, markers, showEma, showSignals, showSr, srLevels, tradePlan]);

  return (
    <div
      ref={containerRef}
      className="h-[380px] w-full sm:h-[440px] lg:h-[500px]"
      aria-label="Interactive candlestick chart"
    />
  );
}
