import {useState} from 'react';
import {AlertCircle, Check, Minus, RefreshCw, ShieldAlert, X} from 'lucide-react';
import {
  TIMEFRAMES,
  formatPercent,
  formatPrice,
  formatTimeShort,
  formatUsd,
} from '../lib/pairs';
import type {
  BacktestResult,
  BotConfig,
  Candle,
  ChartSignalMarker,
  IndicatorSnapshot,
  SignalAnalysis,
  Timeframe,
  TradingPair,
} from '../lib/types';
import {CandlestickChart} from './CandlestickChart';

interface TerminalViewProps {
  pair: TradingPair;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  candles: Candle[];
  snapshots: IndicatorSnapshot[];
  markers: ChartSignalMarker[];
  analysis: SignalAnalysis | null;
  backtestSummary: BacktestResult | null;
  dataSource: string;
  updatedAt: number | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  botConfig: BotConfig;
  onOpenPaperTrade: (analysis: SignalAnalysis) => {ok: boolean; message: string};
  onRunBacktestClick: () => void;
}

export function TerminalView({
  pair,
  timeframe,
  onChangeTimeframe,
  candles,
  snapshots,
  markers,
  analysis,
  backtestSummary,
  dataSource,
  updatedAt,
  isLoading,
  error,
  onRetry,
  botConfig,
  onOpenPaperTrade,
  onRunBacktestClick,
}: TerminalViewProps) {
  const [showEma, setShowEma] = useState(true);
  const [showSr, setShowSr] = useState(true);
  const [showSignals, setShowSignals] = useState(true);
  const [tradeFeedback, setTradeFeedback] = useState<{ok: boolean; message: string} | null>(
    null,
  );

  const handleOpenTrade = () => {
    if (!analysis || !analysis.tradePlan) return;
    const res = onOpenPaperTrade(analysis);
    setTradeFeedback(res);
    window.setTimeout(() => setTradeFeedback(null), 4000);
  };

  const price = analysis?.currentPrice ?? candles[candles.length - 1]?.close ?? null;
  const changePct = analysis?.changePct ?? null;
  const direction = analysis?.direction ?? 'WAIT';
  const tradePlan = analysis?.tradePlan ?? null;
  const negativeExpectancy =
    backtestSummary !== null &&
    backtestSummary.totalTrades >= 2 &&
    backtestSummary.expectancyR < 0;

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* Pair header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#212B38] bg-[#111720] px-5 py-3.5">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#E6EDF5]">
              {pair.label}
            </h1>
            <span className="text-xs text-[#8B9BB0]">
              {pair.market === 'crypto' ? 'Crypto Spot' : 'Forex / Commodity'}
            </span>
          </div>
          <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
            <span className="text-xl font-semibold text-[#E6EDF5]">
              {formatPrice(price, pair.decimals)}
            </span>
            {changePct !== null && (
              <span
                className={`text-xs font-medium ${
                  changePct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                }`}
              >
                {formatPercent(changePct)}
              </span>
            )}
          </div>
          {dataSource && (
            <div className="hidden items-center gap-2 text-xs text-[#5E7087] sm:flex">
              <span>{dataSource}</span>
              <span aria-hidden="true">·</span>
              <span>
                Updated{' '}
                {updatedAt
                  ? new Date(updatedAt).toLocaleTimeString('en-US', {
                      hour12: false,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })
                  : '—'}
              </span>
            </div>
          )}
        </div>

        {/* Timeframe & overlay controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Chart timeframe"
            className="flex items-center gap-1 rounded-md bg-[#0B0F14] p-1"
          >
            {TIMEFRAMES.map((tf) => {
              const active = timeframe === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeTimeframe(tf)}
                  className={`rounded px-2.5 py-1 font-mono text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#1C2634] text-[#E6EDF5]'
                      : 'text-[#8B9BB0] hover:text-[#E6EDF5]'
                  }`}
                >
                  {tf}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              showEma
                ? 'border-[#3B82F6]/60 bg-[#3B82F6]/10 text-[#E6EDF5]'
                : 'border-[#212B38] text-[#8B9BB0] hover:text-[#E6EDF5]'
            }`}
          >
            EMA
          </button>
          <button
            type="button"
            onClick={() => setShowSr((v) => !v)}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              showSr
                ? 'border-[#3B82F6]/60 bg-[#3B82F6]/10 text-[#E6EDF5]'
                : 'border-[#212B38] text-[#8B9BB0] hover:text-[#E6EDF5]'
            }`}
          >
            S/R
          </button>
          <button
            type="button"
            onClick={() => setShowSignals((v) => !v)}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              showSignals
                ? 'border-[#3B82F6]/60 bg-[#3B82F6]/10 text-[#E6EDF5]'
                : 'border-[#212B38] text-[#8B9BB0] hover:text-[#E6EDF5]'
            }`}
          >
            Signals
          </button>
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#212B38] px-2.5 py-1.5 text-xs font-medium text-[#8B9BB0] whitespace-nowrap transition-colors hover:border-[#334155] hover:text-[#E6EDF5] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* News blackout banner when active */}
      {analysis?.newsBlackout.isBlocked && (
        <div className="flex items-center gap-2.5 border-b border-[#D97706]/40 bg-[#D97706]/10 px-5 py-2.5 text-xs text-[#FCD34D]">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>
            News Blackout Active: {analysis.newsBlackout.reason} — New entries paused
            to avoid whipsaws.
          </span>
        </div>
      )}

      {/* Main grid: Chart + 7-Point Signal Inspector */}
      <div className="grid flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px]">
        {/* Chart column */}
        <section className="flex flex-col border-b border-[#212B38] xl:border-r xl:border-b-0">
          {error ? (
            <div className="flex h-[380px] flex-col items-center justify-center gap-3 px-6 text-center sm:h-[440px]">
              <AlertCircle className="h-6 w-6 text-[#EF4444]" />
              <div className="max-w-md space-y-1">
                <p className="text-sm font-medium text-[#E6EDF5]">
                  Live market feed unavailable
                </p>
                <p className="text-xs text-[#8B9BB0]">{error}</p>
              </div>
              <button
                type="button"
                onClick={onRetry}
                className="rounded-md bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB]"
              >
                Retry Live Feed
              </button>
            </div>
          ) : isLoading && candles.length === 0 ? (
            <div className="flex h-[380px] items-center justify-center text-sm text-[#8B9BB0] sm:h-[440px]">
              Loading live {pair.label} candles…
            </div>
          ) : (
            <CandlestickChart
              candles={candles}
              snapshots={snapshots}
              markers={markers}
              decimals={pair.decimals}
              showEma={showEma}
              showSignals={showSignals}
              showSr={showSr}
              srLevels={analysis?.srLevels ?? null}
              tradePlan={tradePlan}
            />
          )}

          {/* Indicator & Structure metrics strip */}
          <div className="grid grid-cols-2 divide-x divide-y divide-[#1B2430] border-t border-[#212B38] bg-[#111720] sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
            <MetricCell
              label={`HTF ${analysis?.htfInterval ?? '—'}`}
              value={analysis?.htfTrend ?? '—'}
              sub={
                analysis && analysis.secondaryHtfInterval !== analysis.htfInterval
                  ? `${analysis.secondaryHtfInterval}: ${analysis.secondaryHtfTrend}`
                  : undefined
              }
              tone={
                analysis?.htfTrend === 'BULLISH'
                  ? 'bull'
                  : analysis?.htfTrend === 'BEARISH'
                    ? 'bear'
                    : 'neutral'
              }
            />
            <MetricCell
              label="Structure"
              value={analysis?.structure.label ?? '—'}
              tone={
                analysis?.structure.bias === 'BULLISH'
                  ? 'bull'
                  : analysis?.structure.bias === 'BEARISH'
                    ? 'bear'
                    : 'neutral'
              }
            />
            <MetricCell
              label="Support / Resist."
              value={formatPrice(analysis?.srLevels.nearestSupport, pair.decimals)}
              sub={`R: ${formatPrice(analysis?.srLevels.nearestResistance, pair.decimals)}`}
            />
            <MetricCell
              label="Candle / Vol"
              value={analysis?.candleConfirm.pattern ?? '—'}
              sub={
                analysis?.candleConfirm.volumeRatio !== null &&
                analysis?.candleConfirm.volumeRatio !== undefined
                  ? `${analysis.candleConfirm.volumeRatio.toFixed(2)}× avg vol`
                  : 'Price action'
              }
              tone={
                analysis?.candleConfirm.direction === 'BUY'
                  ? 'bull'
                  : analysis?.candleConfirm.direction === 'SELL'
                    ? 'bear'
                    : 'neutral'
              }
            />
            <MetricCell
              label="ADX (14)"
              value={
                analysis?.snapshot.adx14 !== null && analysis?.snapshot.adx14 !== undefined
                  ? analysis.snapshot.adx14.toFixed(1)
                  : '—'
              }
              sub={
                analysis?.snapshot.adx14 !== null && analysis?.snapshot.adx14 !== undefined
                  ? analysis.snapshot.adx14 >= botConfig.minAdx
                    ? 'Trending'
                    : 'Sideways'
                  : undefined
              }
              tone={
                analysis?.snapshot.adx14 !== null && analysis?.snapshot.adx14 !== undefined
                  ? analysis.snapshot.adx14 >= botConfig.minAdx
                    ? 'bull'
                    : 'warn'
                  : 'neutral'
              }
            />
            <MetricCell
              label="RSI (14)"
              value={
                analysis?.snapshot.rsi14 !== null && analysis?.snapshot.rsi14 !== undefined
                  ? analysis.snapshot.rsi14.toFixed(1)
                  : '—'
              }
              tone={
                analysis?.snapshot.rsi14 !== null && analysis?.snapshot.rsi14 !== undefined
                  ? analysis.snapshot.rsi14 > 70 || analysis.snapshot.rsi14 < 30
                    ? 'warn'
                    : 'neutral'
                  : 'neutral'
              }
            />
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#212B38] bg-[#0B0F14] px-5 py-2.5 text-[11px] text-[#8B9BB0]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2px] w-3 bg-[#38BDF8]" aria-hidden="true" />
                EMA 21
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2px] w-3 bg-[#F59E0B]" aria-hidden="true" />
                EMA 50
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2px] w-3 border-t border-dashed border-[#94A3B8]" aria-hidden="true" />
                EMA 200
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2px] w-3 border-t border-dotted border-[#22C55E]" aria-hidden="true" />
                Support
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2px] w-3 border-t border-dotted border-[#EF4444]" aria-hidden="true" />
                Resistance
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span>Non-repainting closed candle</span>
              {analysis?.evaluatedTime ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatTimeShort(analysis.evaluatedTime)}</span>
                </>
              ) : null}
            </div>
          </div>
        </section>

        {/* Right Signal & 7-Point Confluence Inspector */}
        <section className="flex flex-col divide-y divide-[#212B38] bg-[#111720]">
          {/* Verdict */}
          <div className="p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-medium text-[#8B9BB0]">Bot Signal</span>
              <span className="font-mono text-xs tabular-nums text-[#8B9BB0]">
                Confluence {analysis?.score ?? 0}/{analysis?.maxScore ?? 7}
              </span>
            </div>

            <div className="mt-2 flex items-baseline gap-2.5">
              <h2
                className={`text-2xl font-semibold tracking-tight ${
                  direction === 'BUY'
                    ? 'text-[#22C55E]'
                    : direction === 'SELL'
                      ? 'text-[#EF4444]'
                      : 'text-[#F59E0B]'
                }`}
              >
                {direction === 'BUY'
                  ? 'BUY Setup'
                  : direction === 'SELL'
                    ? 'SELL Setup'
                    : 'Stand Aside'}
              </h2>
              <span className="font-mono text-xs text-[#5E7087]">
                {timeframe} / {analysis?.htfInterval ?? '—'}
                {analysis && analysis.secondaryHtfInterval !== analysis.htfInterval
                  ? ` + ${analysis.secondaryHtfInterval}`
                  : ''}
              </span>
            </div>

            <p className="mt-2 text-[13px] leading-relaxed text-[#8B9BB0]">
              {analysis?.summary ?? 'Waiting for closed-candle analysis.'}
            </p>

            {negativeExpectancy && (
              <p className="mt-2.5 text-xs text-[#F59E0B]">
                Backtest warning: recent expectancy is{' '}
                {backtestSummary.expectancyR.toFixed(2)}R across{' '}
                {backtestSummary.totalTrades} trades. Paper-test cautiously.
              </p>
            )}
          </div>

          {/* 7-Point Confluence Checklist */}
          <div className="p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="text-[13px] font-semibold text-[#E6EDF5]">
                7-Point Confluence
              </h3>
              <span className="text-xs text-[#5E7087]">
                Min {botConfig.minConfluence}/7 required
              </span>
            </div>

            <ul className="space-y-2.5">
              {(analysis?.checks ?? []).map((check) => {
                const isBuy = check.direction === 'BUY';
                const isSell = check.direction === 'SELL';
                return (
                  <li key={check.id} className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center ${
                          isBuy
                            ? 'text-[#22C55E]'
                            : isSell
                              ? 'text-[#EF4444]'
                              : check.passed
                                ? 'text-[#8B9BB0]'
                                : 'text-[#5E7087]'
                        }`}
                        aria-hidden="true"
                      >
                        {isBuy ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : isSell ? (
                          <X className="h-3.5 w-3.5" />
                        ) : (
                          <Minus className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <div>
                        <p className="text-xs font-medium text-[#E6EDF5]">
                          {check.label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#8B9BB0]">
                          {check.detail}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-[11px] font-semibold ${
                        isBuy
                          ? 'text-[#22C55E]'
                          : isSell
                            ? 'text-[#EF4444]'
                            : 'text-[#5E7087]'
                      }`}
                    >
                      {check.direction}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* ATR Risk & Order Plan */}
          <div className="p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="text-[13px] font-semibold text-[#E6EDF5]">
                Risk &amp; Order Plan
              </h3>
              <span className="font-mono text-xs tabular-nums text-[#8B9BB0]">
                {botConfig.riskPercent.toFixed(2)}% max · ≥1:2 R:R
              </span>
            </div>

            {tradePlan ? (
              <div className="space-y-2.5">
                <dl className="divide-y divide-[#1B2430] text-xs">
                  <PlanRow
                    label="Entry Price"
                    value={formatPrice(tradePlan.entry, pair.decimals)}
                  />
                  <PlanRow
                    label={`Mandatory SL (${tradePlan.stopDistancePips.toFixed(1)} pips)`}
                    value={formatPrice(tradePlan.stopLoss, pair.decimals)}
                    tone="bear"
                  />
                  <PlanRow
                    label={`Take Profit 1 (1:${tradePlan.rewardToTp1.toFixed(1)})`}
                    value={formatPrice(tradePlan.tp1, pair.decimals)}
                    tone="bull"
                  />
                  <PlanRow
                    label={`Take Profit 2 (1:${tradePlan.rewardToTp2.toFixed(1)})`}
                    value={formatPrice(tradePlan.tp2, pair.decimals)}
                    tone="bull"
                  />
                  <PlanRow
                    label="Max Risk ($)"
                    value={formatUsd(tradePlan.riskAmountUsd)}
                  />
                  <PlanRow
                    label={
                      tradePlan.standardLots !== null
                        ? 'Position Size (Std Lots)'
                        : `Position Size (${pair.baseAsset})`
                    }
                    value={
                      tradePlan.standardLots !== null
                        ? `${tradePlan.standardLots.toFixed(2)} lots`
                        : `${tradePlan.positionUnits.toFixed(
                            tradePlan.positionUnits >= 10 ? 2 : 4,
                          )} ${pair.baseAsset}`
                    }
                  />
                </dl>

                <button
                  type="button"
                  onClick={handleOpenTrade}
                  className={`mt-3 w-full rounded-md px-4 py-2.5 text-xs font-semibold text-white transition-colors ${
                    tradePlan.direction === 'BUY'
                      ? 'bg-[#16A34A] hover:bg-[#15803D]'
                      : 'bg-[#DC2626] hover:bg-[#B91C1C]'
                  }`}
                >
                  Open Paper {tradePlan.direction} on {pair.label}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-[#8B9BB0]">
                  No entry plan is active because one or more safety filters (dual HTF
                  trend, structure, S/R clearance, ADX chop, news blackout, or 7-point
                  confluence) blocked the setup.
                </p>
                <button
                  type="button"
                  onClick={onRunBacktestClick}
                  className="w-full rounded-md border border-[#212B38] px-4 py-2 text-xs font-medium text-[#E6EDF5] transition-colors hover:bg-[#161E29]"
                >
                  Backtest {pair.label} ({timeframe})
                </button>
              </div>
            )}

            {tradeFeedback && (
              <p
                className={`mt-2.5 text-xs ${
                  tradeFeedback.ok ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                }`}
              >
                {tradeFeedback.message}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function MetricCell({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'bull' | 'bear' | 'warn' | 'neutral';
}) {
  return (
    <div className="px-4 py-3">
      <div className="text-[11px] text-[#8B9BB0]">{label}</div>
      <div
        className={`mt-0.5 truncate font-mono text-xs font-semibold tabular-nums ${
          tone === 'bull'
            ? 'text-[#22C55E]'
            : tone === 'bear'
              ? 'text-[#EF4444]'
              : tone === 'warn'
                ? 'text-[#F59E0B]'
                : 'text-[#E6EDF5]'
        }`}
      >
        {value}
      </div>
      {sub && (
        <div className="mt-0.5 truncate font-mono text-[11px] text-[#5E7087]">
          {sub}
        </div>
      )}
    </div>
  );
}

function PlanRow({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'bull' | 'bear' | 'neutral';
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <dt className="text-[#8B9BB0]">{label}</dt>
      <dd
        className={`font-mono font-medium tabular-nums ${
          tone === 'bull'
            ? 'text-[#22C55E]'
            : tone === 'bear'
              ? 'text-[#EF4444]'
              : 'text-[#E6EDF5]'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
