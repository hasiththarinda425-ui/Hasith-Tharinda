import {useMemo, useState} from 'react';
import {ArrowRight, RefreshCw, ShieldAlert} from 'lucide-react';
import {TIMEFRAMES, formatPercent, formatPrice, formatTimeShort} from '../lib/pairs';
import type {MarketType, NewsEvent, ScannerRow, Timeframe} from '../lib/types';

interface ScannerViewProps {
  rows: ScannerRow[];
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  isScanning: boolean;
  onRefreshScan: () => void;
  updatedAt: number | null;
  onInspectSymbol: (symbol: string) => void;
  newsEvents: NewsEvent[];
  newsSource: string;
  newsUnavailableReason?: string;
}

export function ScannerView({
  rows,
  timeframe,
  onChangeTimeframe,
  isScanning,
  onRefreshScan,
  updatedAt,
  onInspectSymbol,
  newsEvents,
  newsSource,
  newsUnavailableReason,
}: ScannerViewProps) {
  const [marketFilter, setMarketFilter] = useState<'all' | MarketType>('all');
  const [signalFilter, setSignalFilter] = useState<'all' | 'actionable' | 'wait'>('all');

  const filtered = useMemo(() => {
    return rows.filter((row) => {
      if (marketFilter !== 'all' && row.market !== marketFilter) return false;
      if (signalFilter === 'actionable' && row.direction === 'WAIT') return false;
      if (signalFilter === 'wait' && row.direction !== 'WAIT') return false;
      return true;
    });
  }, [rows, marketFilter, signalFilter]);

  const activeSetups = rows.filter((r) => !r.error && r.direction !== 'WAIT').length;
  const newsBlockedCount = rows.filter((r) => !r.error && r.newsBlocked).length;
  const choppyCount = rows.filter((r) => !r.error && (r.adx ?? 0) < 20).length;

  const upcomingNews = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    return newsEvents
      .filter((ev) => ev.impact === 'High' && ev.timestamp >= nowSec - 3600)
      .slice(0, 6);
  }, [newsEvents]);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[#0B0F14]">
      <div className="border-b border-[#212B38] bg-[#111720] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[#E6EDF5]">
              Multi-Pair Signal Scanner
            </h1>
            <p className="mt-0.5 text-xs text-[#8B9BB0]">
              {activeSetups} actionable setups · {choppyCount} sideways filtered ·{' '}
              {newsBlockedCount} news-paused · Updated{' '}
              {updatedAt
                ? new Date(updatedAt).toLocaleTimeString('en-US', {
                    hour12: false,
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })
                : '—'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Scanner timeframe"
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

            <button
              type="button"
              onClick={onRefreshScan}
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6] px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#2563EB] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'Scanning…' : 'Scan All'}</span>
            </button>
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md bg-[#0B0F14] p-1">
            {(['all', 'crypto', 'forex'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMarketFilter(m)}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  marketFilter === m
                    ? 'bg-[#1C2634] text-[#E6EDF5]'
                    : 'text-[#8B9BB0] hover:text-[#E6EDF5]'
                }`}
              >
                {m === 'all' ? 'All Markets' : m === 'crypto' ? 'Crypto' : 'Forex'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-md bg-[#0B0F14] p-1">
            {(
              [
                ['all', 'All States'],
                ['actionable', 'BUY / SELL Only'],
                ['wait', 'Filtered Out'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSignalFilter(key)}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  signalFilter === key
                    ? 'bg-[#1C2634] text-[#E6EDF5]'
                    : 'text-[#8B9BB0] hover:text-[#E6EDF5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scanner Table */}
      <div className="flex-1 overflow-x-auto">
        <table className="w-full min-w-[960px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#212B38] bg-[#111720]/60 text-[11px] font-medium text-[#8B9BB0]">
              <th className="px-5 py-3">Pair</th>
              <th className="px-3 py-3 text-right">Last Price</th>
              <th className="px-3 py-3 text-right">Change</th>
              <th className="px-3 py-3">HTF Bias</th>
              <th className="px-3 py-3">Structure</th>
              <th className="px-3 py-3">Candle</th>
              <th className="px-3 py-3 text-right">ADX</th>
              <th className="px-3 py-3 text-right">Score</th>
              <th className="px-3 py-3">Signal</th>
              <th className="px-3 py-3">Filter / Reason</th>
              <th className="px-5 py-3 text-right">Chart</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2430]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-5 py-12 text-center text-sm text-[#8B9BB0]">
                  {isScanning
                    ? 'Scanning live Crypto and Forex pairs…'
                    : 'No pairs match the current filter.'}
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr
                  key={row.symbol}
                  className="transition-colors hover:bg-[#111720]"
                >
                  <td className="px-5 py-3">
                    <div className="font-semibold text-[#E6EDF5]">{row.label}</div>
                    <div className="text-[11px] text-[#5E7087]">
                      {row.market === 'crypto' ? 'Crypto' : 'Forex'} · {row.source}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#E6EDF5]">
                    {row.error ? '—' : formatPrice(row.price, row.decimals)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono tabular-nums ${
                      row.error
                        ? 'text-[#5E7087]'
                        : row.changePct >= 0
                          ? 'text-[#22C55E]'
                          : 'text-[#EF4444]'
                    }`}
                  >
                    {row.error ? '—' : formatPercent(row.changePct)}
                  </td>
                  <td
                    className={`px-3 py-3 font-mono text-[11px] font-medium ${
                      row.htfTrend === 'BULLISH'
                        ? 'text-[#22C55E]'
                        : row.htfTrend === 'BEARISH'
                          ? 'text-[#EF4444]'
                          : 'text-[#5E7087]'
                    }`}
                  >
                    {row.error ? '—' : row.htfTrend}
                  </td>
                  <td
                    className={`px-3 py-3 font-mono text-[11px] ${
                      row.structureBias === 'BULLISH'
                        ? 'text-[#22C55E]'
                        : row.structureBias === 'BEARISH'
                          ? 'text-[#EF4444]'
                          : 'text-[#8B9BB0]'
                    }`}
                  >
                    {row.error ? '—' : row.structureLabel}
                  </td>
                  <td className="px-3 py-3 text-[11px] text-[#8B9BB0]">
                    {row.error ? '—' : row.candlePattern}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#E6EDF5]">
                    {row.adx !== null ? row.adx.toFixed(1) : '—'}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#E6EDF5]">
                    {row.error ? '—' : `${row.score}/${row.maxScore}`}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`font-mono font-semibold ${
                        row.error
                          ? 'text-[#EF4444]'
                          : row.newsBlocked
                            ? 'text-[#F59E0B]'
                            : row.direction === 'BUY'
                              ? 'text-[#22C55E]'
                              : row.direction === 'SELL'
                                ? 'text-[#EF4444]'
                                : 'text-[#F59E0B]'
                      }`}
                    >
                      {row.error
                        ? 'ERROR'
                        : row.newsBlocked
                          ? 'NEWS'
                          : row.direction}
                    </span>
                  </td>
                  <td
                    className="max-w-[240px] truncate px-3 py-3 text-[#8B9BB0]"
                    title={row.summary}
                  >
                    {row.summary}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onInspectSymbol(row.symbol)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#3B82F6] transition-colors hover:bg-[#3B82F6]/10"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Upcoming High-Impact Economic News Panel */}
      <section className="border-t border-[#212B38] bg-[#111720] px-5 py-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#F59E0B]" />
            <h2 className="text-[13px] font-semibold text-[#E6EDF5]">
              High-Impact Economic News Guard
            </h2>
          </div>
          <span className="text-xs text-[#5E7087]">{newsSource}</span>
        </div>

        {newsUnavailableReason ? (
          <p className="text-xs text-[#8B9BB0]">
            Live calendar temporarily unreachable ({newsUnavailableReason}). Use Manual
            News Pause inside Paper Bot during NFP, CPI, or FOMC releases.
          </p>
        ) : upcomingNews.length === 0 ? (
          <p className="text-xs text-[#8B9BB0]">
            No upcoming high-impact USD/EUR/GBP/JPY/AUD/CAD events remaining in this
            week&apos;s calendar.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingNews.map((ev) => (
              <div
                key={ev.id}
                className="flex items-baseline justify-between gap-3 border-b border-[#1B2430] py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-[#F59E0B]">
                    {ev.currency}
                  </span>{' '}
                  <span className="text-[#E6EDF5]">{ev.title}</span>
                </div>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#8B9BB0]">
                  {formatTimeShort(ev.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
