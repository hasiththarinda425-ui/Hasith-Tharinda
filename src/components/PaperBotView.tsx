import {useState} from 'react';
import {Download, Pause, Play, RotateCcw, ShieldAlert} from 'lucide-react';
import {
  MAX_RISK_PERCENT,
  MIN_RISK_PERCENT,
  MIN_RR_TP2,
  formatPrice,
  formatTimeShort,
  formatUsd,
} from '../lib/pairs';
import type {
  BotConfig,
  ClosedPaperTrade,
  PaperPosition,
  ScannerRow,
} from '../lib/types';

interface PaperBotViewProps {
  botConfig: BotConfig;
  onUpdateConfig: (patch: Partial<BotConfig>) => void;
  positions: PaperPosition[];
  closedTrades: ClosedPaperTrade[];
  scanMap: Map<string, ScannerRow>;
  realizedPnl: number;
  dailyLossUsd: number;
  isDailyLimitHit: boolean;
  onClosePosition: (id: string) => void;
  onResetAccount: () => void;
  lastBotRunAt: number | null;
}

export function PaperBotView({
  botConfig,
  onUpdateConfig,
  positions,
  closedTrades,
  scanMap,
  realizedPnl,
  dailyLossUsd,
  isDailyLimitHit,
  onClosePosition,
  onResetAccount,
  lastBotRunAt,
}: PaperBotViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const unrealizedPnl = positions.reduce((sum, pos) => {
    const live = scanMap.get(pos.symbol)?.price;
    if (live === undefined || !Number.isFinite(live)) return sum;
    const diff =
      pos.direction === 'BUY' ? live - pos.entryPrice : pos.entryPrice - live;
    return sum + diff * pos.units;
  }, 0);

  const currentEquity = botConfig.accountBalance + realizedPnl + unrealizedPnl;
  const winCount = closedTrades.filter((t) => t.pnlUsd > 0).length;
  const winRate =
    closedTrades.length > 0 ? (winCount / closedTrades.length) * 100 : 0;

  const handleExportCsv = () => {
    const header = [
      'ID',
      'Symbol',
      'Interval',
      'Direction',
      'Entry',
      'Exit',
      'Outcome',
      'R_Multiple',
      'PnL_USD',
      'Opened',
      'Closed',
      'Mode',
    ].join(',');
    const lines = closedTrades.map((t) =>
      [
        t.id,
        t.symbol,
        t.interval,
        t.direction,
        t.entryPrice,
        t.exitPrice,
        t.outcome,
        t.rMultiple.toFixed(2),
        t.pnlUsd.toFixed(2),
        new Date(t.openedAt * 1000).toISOString(),
        new Date(t.closedAt * 1000).toISOString(),
        t.sourceMode,
      ].join(','),
    );
    const blob = new Blob([[header, ...lines].join('\n')], {type: 'text/csv'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pulsedesk-paper-trades.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#0B0F14]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#212B38] bg-[#111720] px-5 py-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#E6EDF5]">
            Automated Paper-Trading Bot
          </h1>
          <p className="mt-0.5 text-xs text-[#8B9BB0]">
            Virtual execution with live market prices · Risk capped at 2% · Mandatory SL &amp;
            ≥1:2 R:R ·
            {lastBotRunAt
              ? ` Last check ${new Date(lastBotRunAt).toLocaleTimeString('en-US', {
                  hour12: false,
                })}`
              : ' Ready to scan'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdateConfig({manualNewsPause: !botConfig.manualNewsPause})
            }
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              botConfig.manualNewsPause
                ? 'border-[#D97706] bg-[#D97706]/20 text-[#FCD34D]'
                : 'border-[#212B38] text-[#8B9BB0] hover:text-[#E6EDF5]'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>{botConfig.manualNewsPause ? 'News Pause: ON' : 'News Pause'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateConfig({autoTradeEnabled: !botConfig.autoTradeEnabled})
            }
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors ${
              botConfig.autoTradeEnabled
                ? 'bg-[#D97706] hover:bg-[#B45309]'
                : 'bg-[#16A34A] hover:bg-[#15803D]'
            }`}
          >
            {botConfig.autoTradeEnabled ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause Auto-Bot</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Start Auto-Bot</span>
              </>
            )}
          </button>

          {closedTrades.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#212B38] px-3 py-2 text-xs font-medium text-[#E6EDF5] whitespace-nowrap transition-colors hover:bg-[#161E29]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          )}

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetAccount();
                  setConfirmReset(false);
                }}
                className="rounded-md bg-[#DC2626] px-3 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-md border border-[#212B38] px-2.5 py-2 text-xs text-[#8B9BB0] hover:text-[#E6EDF5]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#212B38] px-3 py-2 text-xs font-medium text-[#8B9BB0] whitespace-nowrap transition-colors hover:text-[#E6EDF5]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Account metrics */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[#1B2430] border-b border-[#212B38] bg-[#111720] sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0">
        <Stat label="Paper Equity" value={formatUsd(currentEquity)} />
        <Stat
          label="Realized P&L"
          value={formatUsd(realizedPnl, true)}
          tone={realizedPnl >= 0 ? 'bull' : 'bear'}
        />
        <Stat
          label="Floating P&L"
          value={formatUsd(unrealizedPnl, true)}
          tone={unrealizedPnl >= 0 ? 'bull' : 'bear'}
        />
        <Stat
          label="Closed Win Rate"
          value={`${winRate.toFixed(1)}%`}
          sub={`${winCount}W / ${closedTrades.length - winCount}L`}
        />
        <Stat
          label="Daily Loss Breaker"
          value={
            isDailyLimitHit
              ? 'PAUSED'
              : `${formatUsd(Math.max(0, -dailyLossUsd))}`
          }
          sub={`Limit ${botConfig.dailyLossLimitPct.toFixed(1)}%`}
          tone={isDailyLimitHit ? 'bear' : 'neutral'}
        />
      </div>

      {/* Bot safety configuration */}
      <div className="grid grid-cols-2 gap-4 border-b border-[#212B38] bg-[#111720]/40 px-5 py-4 sm:grid-cols-3 lg:grid-cols-6">
        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">Starting Balance ($)</span>
          <input
            type="number"
            min={100}
            step={100}
            value={botConfig.accountBalance}
            onChange={(e) =>
              onUpdateConfig({
                accountBalance: Math.max(100, Number(e.target.value) || 10000),
              })
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] tabular-nums focus:border-[#3B82F6] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">Risk % (Max 2.0%)</span>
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
          <span className="text-[#8B9BB0]">TP2 R:R (Min 1:2.0)</span>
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

        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">News Buffer (mins)</span>
          <select
            value={botConfig.newsBufferMinutes}
            onChange={(e) =>
              onUpdateConfig({newsBufferMinutes: Number(e.target.value)})
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] focus:border-[#3B82F6] focus:outline-none"
          >
            <option value={30}>±30 mins</option>
            <option value={45}>±45 mins</option>
            <option value={60}>±60 mins</option>
            <option value={120}>±120 mins</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">Max Open Trades</span>
          <input
            type="number"
            min={1}
            max={10}
            step={1}
            value={botConfig.maxOpenPositions}
            onChange={(e) =>
              onUpdateConfig({
                maxOpenPositions: Math.max(
                  1,
                  Math.min(10, Number(e.target.value) || 3),
                ),
              })
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] tabular-nums focus:border-[#3B82F6] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs">
          <span className="text-[#8B9BB0]">Auto-Scan Interval</span>
          <select
            value={botConfig.scanIntervalSec}
            onChange={(e) =>
              onUpdateConfig({scanIntervalSec: Number(e.target.value)})
            }
            className="rounded-md border border-[#212B38] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF5] focus:border-[#3B82F6] focus:outline-none"
          >
            <option value={30}>Every 30s</option>
            <option value={60}>Every 60s</option>
            <option value={180}>Every 3m</option>
          </select>
        </label>
      </div>

      {/* Discipline Safety Toggles */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#212B38] bg-[#0B0F14] px-5 py-3 text-xs">
        <ToggleButton
          active={botConfig.newsFilterEnabled}
          label="Auto News Filter (NFP/CPI/FOMC)"
          onClick={() =>
            onUpdateConfig({newsFilterEnabled: !botConfig.newsFilterEnabled})
          }
        />
        <ToggleButton
          active={botConfig.requireHtfAlignment}
          label="Dual HTF Alignment"
          onClick={() =>
            onUpdateConfig({requireHtfAlignment: !botConfig.requireHtfAlignment})
          }
        />
        <ToggleButton
          active={botConfig.requireStructureAlignment}
          label="Market Structure (BOS/HH-HL)"
          onClick={() =>
            onUpdateConfig({
              requireStructureAlignment: !botConfig.requireStructureAlignment,
            })
          }
        />
        <ToggleButton
          active={botConfig.blockNegativeBacktest}
          label="Warn / Block Negative Backtest"
          onClick={() =>
            onUpdateConfig({
              blockNegativeBacktest: !botConfig.blockNegativeBacktest,
            })
          }
        />
      </div>

      {/* Open Positions */}
      <section className="border-b border-[#212B38]">
        <div className="flex items-baseline justify-between border-b border-[#212B38] bg-[#111720]/60 px-5 py-3">
          <h2 className="text-[13px] font-semibold text-[#E6EDF5]">
            Open Paper Positions ({positions.length}/{botConfig.maxOpenPositions})
          </h2>
          <span className="text-xs text-[#5E7087]">
            Skips sideways ADX, counter-trend HTF, news windows, and whipsaw spikes
          </span>
        </div>

        {positions.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-[#8B9BB0]">
            No open positions. Click Start Auto-Bot above or open a setup directly from the
            Terminal view.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#212B38] text-[11px] font-medium text-[#8B9BB0]">
                  <th className="px-5 py-2.5">Pair</th>
                  <th className="px-3 py-2.5">Side</th>
                  <th className="px-3 py-2.5 text-right">Entry</th>
                  <th className="px-3 py-2.5 text-right">Live</th>
                  <th className="px-3 py-2.5 text-right">SL</th>
                  <th className="px-3 py-2.5 text-right">TP2</th>
                  <th className="px-3 py-2.5 text-right">Floating P&amp;L</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2430] font-mono tabular-nums">
                {positions.map((pos) => {
                  const live = scanMap.get(pos.symbol)?.price ?? pos.entryPrice;
                  const diff =
                    pos.direction === 'BUY'
                      ? live - pos.entryPrice
                      : pos.entryPrice - live;
                  const pnl = diff * pos.units;
                  return (
                    <tr key={pos.id} className="hover:bg-[#111720]">
                      <td className="px-5 py-3 font-sans font-semibold text-[#E6EDF5]">
                        {pos.label}{' '}
                        <span className="font-mono text-[11px] font-normal text-[#5E7087]">
                          {pos.interval} · {pos.sourceMode}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-3 font-semibold ${
                          pos.direction === 'BUY' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                        }`}
                      >
                        {pos.direction}
                      </td>
                      <td className="px-3 py-3 text-right text-[#E6EDF5]">
                        {formatPrice(pos.entryPrice, pos.decimals)}
                      </td>
                      <td className="px-3 py-3 text-right text-[#E6EDF5]">
                        {formatPrice(live, pos.decimals)}
                      </td>
                      <td className="px-3 py-3 text-right text-[#EF4444]">
                        {formatPrice(pos.stopLoss, pos.decimals)}
                        {pos.tp1Hit ? ' (BE)' : ''}
                      </td>
                      <td className="px-3 py-3 text-right text-[#22C55E]">
                        {formatPrice(pos.tp2, pos.decimals)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-semibold ${
                          pnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatUsd(pnl, true)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onClosePosition(pos.id)}
                          className="rounded border border-[#212B38] px-2.5 py-1 font-sans text-xs font-medium text-[#E6EDF5] hover:bg-[#1C2634]"
                        >
                          Close
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Closed Trades Journal */}
      <section className="flex-1">
        <div className="border-b border-[#212B38] bg-[#111720]/60 px-5 py-3">
          <h2 className="text-[13px] font-semibold text-[#E6EDF5]">
            Closed Trade Journal ({closedTrades.length})
          </h2>
        </div>

        {closedTrades.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-[#8B9BB0]">
            Closed paper trades and their outcome (TP1, TP2, SL, or Manual) will appear
            here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#212B38] text-[11px] font-medium text-[#8B9BB0]">
                  <th className="px-5 py-2.5">Closed</th>
                  <th className="px-3 py-2.5">Pair</th>
                  <th className="px-3 py-2.5">Side</th>
                  <th className="px-3 py-2.5 text-right">Entry</th>
                  <th className="px-3 py-2.5 text-right">Exit</th>
                  <th className="px-3 py-2.5">Outcome</th>
                  <th className="px-3 py-2.5 text-right">R</th>
                  <th className="px-5 py-2.5 text-right">P&amp;L ($)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2430] font-mono tabular-nums">
                {closedTrades.map((t) => (
                  <tr key={t.id} className="hover:bg-[#111720]">
                    <td className="px-5 py-2.5 text-[#8B9BB0]">
                      {formatTimeShort(t.closedAt)}
                    </td>
                    <td className="px-3 py-2.5 font-sans font-semibold text-[#E6EDF5]">
                      {t.label}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-semibold ${
                        t.direction === 'BUY' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {t.direction}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#E6EDF5]">
                      {formatPrice(t.entryPrice, t.decimals)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#E6EDF5]">
                      {formatPrice(t.exitPrice, t.decimals)}
                    </td>
                    <td
                      className={`px-3 py-2.5 ${
                        t.outcome === 'SL'
                          ? 'text-[#EF4444]'
                          : t.outcome === 'MANUAL'
                            ? 'text-[#8B9BB0]'
                            : 'text-[#22C55E]'
                      }`}
                    >
                      {t.outcome}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right ${
                        t.rMultiple >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {t.rMultiple >= 0 ? '+' : ''}
                      {t.rMultiple.toFixed(2)}R
                    </td>
                    <td
                      className={`px-5 py-2.5 text-right font-semibold ${
                        t.pnlUsd >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {formatUsd(t.pnlUsd, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ToggleButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md border px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors ${
        active
          ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#E6EDF5]'
          : 'border-[#212B38] bg-[#111720] text-[#8B9BB0] hover:text-[#E6EDF5]'
      }`}
    >
      {label}: {active ? 'On' : 'Off'}
    </button>
  );
}

function Stat({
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
