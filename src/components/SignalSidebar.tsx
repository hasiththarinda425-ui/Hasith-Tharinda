import {RefreshCw} from 'lucide-react';
import {TRADING_PAIRS, formatPercent, formatPrice} from '../lib/pairs';
import type {MarketType, ScannerRow} from '../lib/types';

interface SignalSidebarProps {
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  marketFilter: 'all' | MarketType;
  onChangeMarketFilter: (filter: 'all' | MarketType) => void;
  scanMap: Map<string, ScannerRow>;
  isScanning: boolean;
  onRefreshScan: () => void;
}

export function SignalSidebar({
  selectedSymbol,
  onSelectSymbol,
  marketFilter,
  onChangeMarketFilter,
  scanMap,
  isScanning,
  onRefreshScan,
}: SignalSidebarProps) {
  const filteredPairs = TRADING_PAIRS.filter((pair) =>
    marketFilter === 'all' ? true : pair.market === marketFilter,
  );

  return (
    <aside className="flex h-full w-full flex-col border-b border-[#212B38] bg-[#111720] lg:w-[264px] lg:shrink-0 lg:border-r lg:border-b-0">
      <div className="flex items-center justify-between border-b border-[#212B38] px-4 py-3">
        <span className="text-[13px] font-semibold tracking-tight text-[#E6EDF5]">
          Watchlist
        </span>
        <button
          type="button"
          onClick={onRefreshScan}
          disabled={isScanning}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#8B9BB0] transition-colors hover:bg-[#161E29] hover:text-[#E6EDF5] disabled:opacity-50"
          aria-label="Refresh watchlist quotes"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      <div className="border-b border-[#212B38] px-3 py-2.5">
        <div
          role="tablist"
          aria-label="Filter markets"
          className="grid grid-cols-3 gap-1 rounded-md bg-[#0B0F14] p-1"
        >
          {(['all', 'crypto', 'forex'] as const).map((filter) => {
            const active = marketFilter === filter;
            const label =
              filter === 'all' ? 'All' : filter === 'crypto' ? 'Crypto' : 'Forex';
            return (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeMarketFilter(filter)}
                className={`rounded px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#1C2634] text-[#E6EDF5]'
                    : 'text-[#8B9BB0] hover:text-[#E6EDF5]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#1B2430]">
        {filteredPairs.map((pair) => {
          const row = scanMap.get(pair.symbol);
          const isSelected = pair.symbol === selectedSymbol;
          const direction = row?.direction ?? 'WAIT';
          const priceText =
            row && !row.error && Number.isFinite(row.price)
              ? formatPrice(row.price, pair.decimals)
              : '—';
          const changeText =
            row && !row.error && Number.isFinite(row.changePct)
              ? formatPercent(row.changePct)
              : '';
          const changePositive = (row?.changePct ?? 0) >= 0;

          return (
            <button
              key={pair.symbol}
              type="button"
              onClick={() => onSelectSymbol(pair.symbol)}
              className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#3B82F6] ${
                isSelected ? 'bg-[#182230]' : 'hover:bg-[#141C27]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-[#E6EDF5] whitespace-nowrap">
                    {pair.label}
                  </span>
                  <span className="text-[11px] text-[#5E7087]">
                    {pair.market === 'crypto' ? 'Crypto' : 'FX'}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                  <span
                    className={
                      direction === 'BUY'
                        ? 'font-semibold text-[#22C55E]'
                        : direction === 'SELL'
                          ? 'font-semibold text-[#EF4444]'
                          : 'text-[#5E7087]'
                    }
                  >
                    {row?.error ? 'ERR' : direction}
                  </span>
                  {row && !row.error && (
                    <>
                      <span className="text-[#37465A]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#8B9BB0]">
                        {row.score}/{row.maxScore}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="text-[13px] font-medium text-[#E6EDF5]">
                  {priceText}
                </div>
                <div
                  className={`mt-0.5 text-[11px] ${
                    changeText
                      ? changePositive
                        ? 'text-[#22C55E]'
                        : 'text-[#EF4444]'
                      : 'text-[#5E7087]'
                  }`}
                >
                  {changeText || (isScanning ? 'Loading' : 'Pending')}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
