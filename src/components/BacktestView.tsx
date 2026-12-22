import {useMemo} from 'react';
import {
  MAX_RISK_PERCENT,
  MIN_RISK_PERCENT,
  MIN_RR_TP2,
  TIMEFRAMES,
  formatPercent,
  formatPrice,
  formatTimeShort,
  formatUsd,
} from '../lib/pairs';
import {runBacktest} from '../lib/strategy';
import type {BotConfig, Candle, Timeframe, TradingPair} from '../lib/types';
import {EquityCurveChart} from './EquityCurveChart';

interface BacktestViewProps {
  pair: TradingPair;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  candles: Candle[];
  htfCandles: Candle[];
  secondaryHtfCandles: Candle[];
  botConfig: BotConfig;
  onUpdateConfig: (patch: Partial<BotConfig>) => void;
  isLoading: boolean;
  error: string | null;
}

export function BacktestView({
  pair,
  timeframe,
  onChangeTimeframe,
  candles,
  htfCandles,
  secondaryHtfCandles,
  botConfig,
  onUpdateConfig,
  isLoading,
  error,
}: BacktestViewProps) {
  const result = useMemo(() => {
    if (candles.length < 60) return null;
    return runBacktest(
      pair.symbol,
      timeframe,
      candles,
      htfCandles,
      botConfig,
      secondaryHtfCandles,
    );
  }, [pair.symbol, timeframe, candles, htfCandles, secondaryHtfCandles, botConfig]);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#0B0F14]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#212B38] bg-[#111720] px-5 py-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#E6EDF5]">
            Strategy Backtester — {pair.label}
          </h1>
          <p className="mt-0.5 text-xs text-[#8B9BB0]">
            7-point closed-candle rules · Dual HTF + Market Structure + S/R + Candle/Vol ·
            Risk capped ≤2% · Mandatory SL &amp; ≥1:2 R:R
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Backtest timeframe"
          className="flex items-center gap-1 rounded-md bg-[#0B0F14] p-1"
        >
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              role="tab"
              aria-selected={timeframe === tf}
              onClick={() => onChangeTimeframe(tf)}
              className={`rounded px-2.5 py-1 font-mono text-xs font-medium whitespace-nowrap transition-colors ${
                timeframe === tf
                  ? 'bg-[#1C2634] text-[#E6EDF5]'
                  : 'text-[#8B9BB0] hover:text-[#E6EDF5]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Strategy Rule Controls */}
      <div className="grid grid-cols-2 gap-4 border-b border-[#212B38] bg-[#111720]/50 px-5 py-4 sm:grid-cols-3 lg:grid-cols-7">
        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">Min Confluence</span>
          <select
            value={botConfig.minConfluence}
            onChange={(e) =>
              onUpdateConfig({minConfluence: Number(e.target.value)})
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] focus:border-[#3B82F6] focus:outline-none"
          >
            <option value={4}>4 / 7 (Active)</option>
            <option value={5}>5 / 7 (Balanced)</option>
            <option value={6}>6 / 7 (Strict)</option>
            <option value={7}>7 / 7 (All Match)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">Min ADX Filter</span>
          <input
            type="number"
            min={10}
            max={45}
            step={1}
            value={botConfig.minAdx}
            onChange={(e) =>
              onUpdateConfig({minAdx: Math.max(10, Math.min(45, Number(e.target.value) || 20))})
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] tabular-nums focus:border-[#3B82F6] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">Risk % (Max 2%)</span>
          <input
            type="number"
            min={MIN_RISK_PERCENT}
            max={MAX_RISK_PERCENT}
            step={0.25}
            value={botConfig.riskPercent}
            onChange={(e) =>
              onUpdateConfig({
                riskPercent: Math.max(
                  MIN_RISK_PERCENT,
                  Math.min(MAX_RISK_PERCENT, Number(e.target.value) || 1),
                ),
              })
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] tabular-nums focus:border-[#3B82F6] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">SL ATR Mult.</span>
          <input
            type="number"
            min={0.8}
            max={4}
            step={0.1}
            value={botConfig.slAtrMultiplier}
            onChange={(e) =>
              onUpdateConfig({
                slAtrMultiplier: Math.max(0.8, Math.min(4, Number(e.target.value) || 1.5)),
              })
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] tabular-nums focus:border-[#3B82F6] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">TP2 R (Min 1:2)</span>
          <input
            type="number"
            min={MIN_RR_TP2}
            max={6}
            step={0.1}
            value={botConfig.tp2R}
            onChange={(e) =>
              onUpdateConfig({
                tp2R: Math.max(MIN_RR_TP2, Math.min(6, Number(e.target.value) || 2.2)),
              })
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] tabular-nums focus:border-[#3B82F6] focus:outline-none"
          />
        </label>

        <div className="flex flex-col justify-end text-xs">
          <button
            type="button"
            onClick={() =>
              onUpdateConfig({requireHtfAlignment: !botConfig.requireHtfAlignment})
            }
            className={`rounded-md border px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors ${
              botConfig.requireHtfAlignment
                ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#E6EDF5]'
                : 'border-[#212B38] bg-[#0B0F14] text-[#8B9BB0]'
            }`}
          >
            Dual HTF: {botConfig.requireHtfAlignment ? 'On' : 'Off'}
          </button>
        </div>

        <div className="flex flex-col justify-end text-xs">
          <button
            type="button"
            onClick={() =>
              onUpdateConfig({
                requireStructureAlignment: !botConfig.requireStructureAlignment,
              })
            }
            className={`rounded-md border px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors ${
              botConfig.requireStructureAlignment
                ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#E6EDF5]'
                : 'border-[#212B38] bg-[#0B0F14] text-[#8B9BB0]'
            }`}
          >
            Structure: {botConfig.requireStructureAlignment ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-10 text-center text-sm text-[#EF4444]">{error}</div>
      ) : isLoading && candles.length === 0 ? (
        <div className="p-10 text-center text-sm text-[#8B9BB0]">
          Loading historical candles for backtest…
        </div>
      ) : !result ? (
        <div className="p-10 text-center text-sm text-[#8B9BB0]">
          Not enough historical candles to run a reliable backtest.
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 divide-x divide-y divide-[#1B2430] border-b border-[#212B38] bg-[#111720] sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
            <Kpi
              label="Net Return"
              value={formatPercent(result.netReturnPct)}
              sub={formatUsd(result.netProfitUsd, true)}
              tone={result.netProfitUsd >= 0 ? 'bull' : 'bear'}
            />
            <Kpi
              label="Win Rate"
              value={`${result.winRatePct.toFixed(1)}%`}
              sub={`${result.wins}W / ${result.losses}L`}
            />
            <Kpi
              label="Profit Factor"
              value={result.profitFactor >= 99 ? '∞' : result.profitFactor.toFixed(2)}
              tone={
                result.profitFactor >= 1.2
                  ? 'bull'
                  : result.profitFactor < 1
                    ? 'bear'
                    : 'neutral'
              }
            />
            <Kpi
              label="Expectancy"
              value={`${result.expectancyR >= 0 ? '+' : ''}${result.expectancyR.toFixed(2)}R`}
              sub="Per trade"
              tone={result.expectancyR >= 0 ? 'bull' : 'bear'}
            />
            <Kpi
              label="Max Drawdown"
              value={`${result.maxDrawdownPct.toFixed(2)}%`}
              tone={result.maxDrawdownPct > 10 ? 'bear' : 'neutral'}
            />
            <Kpi
              label="Trades Tested"
              value={String(result.totalTrades)}
              sub={`${result.candlesTested} candles`}
            />
          </div>

          {/* Equity Curve */}
          <div className="border-b border-[#212B38] bg-[#0B0F14] px-5 pt-4 pb-2">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-[13px] font-semibold text-[#E6EDF5]">
                Simulated Equity Curve
              </h2>
              <span className="font-mono text-xs tabular-nums text-[#8B9BB0]">
                Start {formatUsd(botConfig.accountBalance)} · End{' '}
                {formatUsd(result.endingEquity)}
              </span>
            </div>
            <EquityCurveChart
              data={result.equityCurve}
              startingBalance={botConfig.accountBalance}
            />
          </div>

          {/* Trade History Table */}
          <div className="flex-1 overflow-x-auto">
            <div className="border-b border-[#212B38] bg-[#111720]/60 px-5 py-3 text-[13px] font-semibold text-[#E6EDF5]">
              Backtest Trade Log
            </div>
            {result.trades.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-[#8B9BB0]">
                No trades met these strict rules in the last {result.candlesTested} candles.
                Try adjusting Min Confluence (e.g. 4/7) or Min ADX to inspect looser setups.
              </div>
            ) : (
              <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#212B38] text-[11px] font-medium text-[#8B9BB0]">
                    <th className="px-5 py-2.5">Entry Time</th>
                    <th className="px-3 py-2.5">Direction</th>
                    <th className="px-3 py-2.5 text-right">Entry</th>
                    <th className="px-3 py-2.5 text-right">Exit</th>
                    <th className="px-3 py-2.5">Outcome</th>
                    <th className="px-3 py-2.5 text-right">R Multiple</th>
                    <th className="px-5 py-2.5 text-right">P&amp;L ($)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1B2430] font-mono tabular-nums">
                  {result.trades.map((trade) => (
                    <tr key={trade.id} className="hover:bg-[#111720]">
                      <td className="px-5 py-2.5 text-[#8B9BB0]">
                        {formatTimeShort(trade.entryTime)}
                      </td>
                      <td
                        className={`px-3 py-2.5 font-semibold ${
                          trade.direction === 'BUY' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                        }`}
                      >
                        {trade.direction}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#E6EDF5]">
                        {formatPrice(trade.entryPrice, pair.decimals)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#E6EDF5]">
                        {formatPrice(trade.exitPrice, pair.decimals)}
                      </td>
                      <td
                        className={`px-3 py-2.5 ${
                          trade.outcome === 'SL'
                            ? 'text-[#EF4444]'
                            : trade.outcome === 'EOD'
                              ? 'text-[#8B9BB0]'
                              : 'text-[#22C55E]'
                        }`}
                      >
                        {trade.outcome}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right ${
                          trade.rMultiple >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                        }`}
                      >
                        {trade.rMultiple >= 0 ? '+' : ''}
                        {trade.rMultiple.toFixed(2)}R
                      </td>
                      <td
                        className={`px-5 py-2.5 text-right font-medium ${
                          trade.pnlUsd >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatUsd(trade.pnlUsd, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'bull' | 'bear' | 'neutral';
}) {
  return (
    <div className="px-5 py-3.5">
      <div className="text-[11px] text-[#8B9BB0]">{label}</div>
      <div
        className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
          tone === 'bull'
            ? 'text-[#22C55E]'
            : tone === 'bear'
              ? 'text-[#EF4444]'
              : 'text-[#E6EDF5]'
        }`}
      >
        {value}
      </div>
      {sub && <div className="mt-0.5 font-mono text-[11px] text-[#5E7087]">{sub}</div>}
    </div>
  );
}
