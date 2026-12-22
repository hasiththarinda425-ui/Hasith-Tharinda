import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  DEFAULT_BOT_CONFIG,
  PAIR_MAP,
  TRADING_PAIRS,
  sanitizeBotConfig,
} from './lib/pairs';
import {analyzeMarket, buildTradePlan, runBacktest} from './lib/strategy';
import type {
  BotConfig,
  Candle,
  CandleResponse,
  ClosedPaperTrade,
  MarketType,
  NewsEvent,
  NewsResponse,
  PaperPosition,
  ScannerRow,
  SignalAnalysis,
  Timeframe,
} from './lib/types';
import {BacktestView} from './components/BacktestView';
import {PaperBotView} from './components/PaperBotView';
import {ScannerView} from './components/ScannerView';
import {SignalSidebar} from './components/SignalSidebar';
import {TerminalView} from './components/TerminalView';

type AppTab = 'terminal' | 'scanner' | 'backtest' | 'bot';

const STORAGE_CONFIG = 'pulsedesk.botConfig.v2';
const STORAGE_POSITIONS = 'pulsedesk.paperPositions.v1';
const STORAGE_CLOSED = 'pulsedesk.closedTrades.v1';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('terminal');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSDT');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [marketFilter, setMarketFilter] = useState<'all' | MarketType>('all');
  const [mobileWatchlistOpen, setMobileWatchlistOpen] = useState(false);

  const [botConfig, setBotConfig] = useState<BotConfig>(() =>
    sanitizeBotConfig({
      ...DEFAULT_BOT_CONFIG,
      ...loadJson<Partial<BotConfig>>(STORAGE_CONFIG, {}),
    }),
  );
  const [positions, setPositions] = useState<PaperPosition[]>(() =>
    loadJson<PaperPosition[]>(STORAGE_POSITIONS, []),
  );
  const [closedTrades, setClosedTrades] = useState<ClosedPaperTrade[]>(() =>
    loadJson<ClosedPaperTrade[]>(STORAGE_CLOSED, []),
  );

  // Live candle data state for selected pair
  const [candles, setCandles] = useState<Candle[]>([]);
  const [htfCandles, setHtfCandles] = useState<Candle[]>([]);
  const [secondaryHtfCandles, setSecondaryHtfCandles] = useState<Candle[]>([]);
  const [dataSource, setDataSource] = useState<string>('');
  const [candlesUpdatedAt, setCandlesUpdatedAt] = useState<number | null>(null);
  const [isLoadingCandles, setIsLoadingCandles] = useState<boolean>(false);
  const [candlesError, setCandlesError] = useState<string | null>(null);

  // Live high-impact economic news state
  const [newsEvents, setNewsEvents] = useState<NewsEvent[]>([]);
  const [newsSource, setNewsSource] = useState<string>('Loading calendar…');
  const [newsUnavailableReason, setNewsUnavailableReason] = useState<string | undefined>(
    undefined,
  );

  // Multi-pair scanner state
  const [scanRows, setScanRows] = useState<ScannerRow[]>([]);
  const [scanUpdatedAt, setScanUpdatedAt] = useState<number | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [lastBotRunAt, setLastBotRunAt] = useState<number | null>(null);

  const enteredSignalKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_CONFIG, JSON.stringify(botConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [botConfig]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_POSITIONS, JSON.stringify(positions));
    } catch {
      // Ignore storage quota errors
    }
  }, [positions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_CLOSED, JSON.stringify(closedTrades));
    } catch {
      // Ignore storage quota errors
    }
  }, [closedTrades]);

  const selectedPair = PAIR_MAP.get(selectedSymbol) ?? TRADING_PAIRS[0];

  const scanMap = useMemo(() => {
    const map = new Map<string, ScannerRow>();
    for (const row of scanRows) {
      map.set(row.symbol, row);
    }
    return map;
  }, [scanRows]);

  const realizedPnl = useMemo(
    () => closedTrades.reduce((acc, t) => acc + t.pnlUsd, 0),
    [closedTrades],
  );

  const dailyLossUsd = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startSec = startOfDay.getTime() / 1000;
    return closedTrades
      .filter((t) => t.closedAt >= startSec)
      .reduce((acc, t) => acc + t.pnlUsd, 0);
  }, [closedTrades]);

  const isDailyLimitHit =
    dailyLossUsd <= -((botConfig.accountBalance * botConfig.dailyLossLimitPct) / 100);

  const updateConfig = useCallback((patch: Partial<BotConfig>) => {
    setBotConfig((prev) => sanitizeBotConfig({...prev, ...patch}));
  }, []);

  const fetchNews = useCallback(async () => {
    try {
      const response = await fetch('/api/news');
      const data = (await response.json()) as NewsResponse;
      if (response.ok && Array.isArray(data.events)) {
        setNewsEvents(data.events);
        setNewsSource(data.source);
        setNewsUnavailableReason(data.unavailableReason);
      }
    } catch {
      setNewsSource('Calendar Unavailable');
      setNewsUnavailableReason('Could not reach economic news feed.');
    }
  }, []);

  const fetchCandles = useCallback(async (symbol: string, tf: Timeframe) => {
    setIsLoadingCandles(true);
    setCandlesError(null);
    try {
      const response = await fetch(
        `/api/candles?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(tf)}`,
      );
      const data = (await response.json()) as CandleResponse & {error?: string};
      if (!response.ok || data.error) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      setCandles(data.candles);
      setHtfCandles(data.htfCandles);
      setSecondaryHtfCandles(data.secondaryHtfCandles ?? []);
      setDataSource(data.source);
      setCandlesUpdatedAt(data.updatedAt);
    } catch (err) {
      setCandlesError(
        err instanceof Error ? err.message : 'Unable to fetch live market data.',
      );
    } finally {
      setIsLoadingCandles(false);
    }
  }, []);

  const fetchScan = useCallback(async () => {
    setIsScanning(true);
    try {
      const params = new URLSearchParams({
        interval: timeframe,
        minConfluence: String(botConfig.minConfluence),
        minAdx: String(botConfig.minAdx),
        requireHtf: String(botConfig.requireHtfAlignment),
        requireStructure: String(botConfig.requireStructureAlignment),
        newsFilter: String(botConfig.newsFilterEnabled),
        manualNewsPause: String(botConfig.manualNewsPause),
        newsBuffer: String(botConfig.newsBufferMinutes),
        balance: String(botConfig.accountBalance),
        riskPct: String(botConfig.riskPercent),
        slAtr: String(botConfig.slAtrMultiplier),
        tp2R: String(botConfig.tp2R),
      });
      const response = await fetch(`/api/scan?${params.toString()}`);
      const data = (await response.json()) as {
        results?: ScannerRow[];
        updatedAt?: number;
        error?: string;
      };
      if (response.ok && Array.isArray(data.results)) {
        setScanRows(data.results);
        setScanUpdatedAt(data.updatedAt ?? Date.now());
        setLastBotRunAt(Date.now());
      }
    } catch {
      // Keep last known scan rows on transient network hiccup
    } finally {
      setIsScanning(false);
    }
  }, [
    timeframe,
    botConfig.minConfluence,
    botConfig.minAdx,
    botConfig.requireHtfAlignment,
    botConfig.requireStructureAlignment,
    botConfig.newsFilterEnabled,
    botConfig.manualNewsPause,
    botConfig.newsBufferMinutes,
    botConfig.accountBalance,
    botConfig.riskPercent,
    botConfig.slAtrMultiplier,
    botConfig.tp2R,
  ]);

  useEffect(() => {
    void fetchNews();
    const timer = window.setInterval(() => {
      void fetchNews();
    }, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [fetchNews]);

  useEffect(() => {
    void fetchCandles(selectedSymbol, timeframe);
  }, [selectedSymbol, timeframe, fetchCandles]);

  useEffect(() => {
    void fetchScan();
  }, [fetchScan]);

  useEffect(() => {
    const intervalMs = Math.max(15, botConfig.scanIntervalSec) * 1000;
    const timer = window.setInterval(() => {
      void fetchScan();
      void fetchCandles(selectedSymbol, timeframe);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [botConfig.scanIntervalSec, fetchScan, fetchCandles, selectedSymbol, timeframe]);

  const computed = useMemo(() => {
    if (candles.length < 40) return null;
    return analyzeMarket(
      selectedSymbol,
      timeframe,
      candles,
      htfCandles,
      botConfig,
      secondaryHtfCandles,
      newsEvents,
    );
  }, [
    selectedSymbol,
    timeframe,
    candles,
    htfCandles,
    secondaryHtfCandles,
    botConfig,
    newsEvents,
  ]);

  const backtestSummary = useMemo(() => {
    if (candles.length < 60) return null;
    return runBacktest(
      selectedSymbol,
      timeframe,
      candles,
      htfCandles,
      botConfig,
      secondaryHtfCandles,
    );
  }, [selectedSymbol, timeframe, candles, htfCandles, secondaryHtfCandles, botConfig]);

  // Automated position SL/TP monitoring + auto-entry logic on live scan ticks
  useEffect(() => {
    if (scanRows.length === 0) return;

    const nowSec = Math.floor(Date.now() / 1000);
    const liveMap = new Map(scanRows.map((r) => [r.symbol, r]));

    setPositions((prevPositions) => {
      if (prevPositions.length === 0) return prevPositions;
      const remaining: PaperPosition[] = [];
      const newlyClosed: ClosedPaperTrade[] = [];

      for (const pos of prevPositions) {
        const row = liveMap.get(pos.symbol);
        if (!row || row.error || !Number.isFinite(row.price)) {
          remaining.push(pos);
          continue;
        }
        const live = row.price;
        const riskPerUnit = Math.abs(pos.entryPrice - pos.stopLoss);

        if (pos.direction === 'BUY') {
          if (live <= pos.stopLoss) {
            const outcome = pos.tp1Hit ? 'TP1' : 'SL';
            const rMult = pos.tp1Hit ? 0.5 * botConfig.tp1R : -1;
            newlyClosed.push({
              id: `${pos.id}-closed`,
              symbol: pos.symbol,
              label: pos.label,
              market: pos.market,
              decimals: pos.decimals,
              interval: pos.interval,
              direction: pos.direction,
              entryPrice: pos.entryPrice,
              exitPrice: live,
              stopLoss: pos.stopLoss,
              tp2: pos.tp2,
              units: pos.units,
              riskAmountUsd: pos.riskAmountUsd,
              pnlUsd: pos.riskAmountUsd * rMult,
              rMultiple: rMult,
              outcome,
              openedAt: pos.openedAt,
              closedAt: nowSec,
              sourceMode: pos.sourceMode,
            });
          } else if (live >= pos.tp2) {
            const rMult = 0.5 * botConfig.tp1R + 0.5 * botConfig.tp2R;
            newlyClosed.push({
              id: `${pos.id}-closed`,
              symbol: pos.symbol,
              label: pos.label,
              market: pos.market,
              decimals: pos.decimals,
              interval: pos.interval,
              direction: pos.direction,
              entryPrice: pos.entryPrice,
              exitPrice: live,
              stopLoss: pos.stopLoss,
              tp2: pos.tp2,
              units: pos.units,
              riskAmountUsd: pos.riskAmountUsd,
              pnlUsd: pos.riskAmountUsd * rMult,
              rMultiple: rMult,
              outcome: 'TP2',
              openedAt: pos.openedAt,
              closedAt: nowSec,
              sourceMode: pos.sourceMode,
            });
          } else if (!pos.tp1Hit && live >= pos.tp1 && riskPerUnit > 0) {
            remaining.push({...pos, tp1Hit: true, stopLoss: pos.entryPrice});
          } else {
            remaining.push(pos);
          }
        } else {
          if (live >= pos.stopLoss) {
            const outcome = pos.tp1Hit ? 'TP1' : 'SL';
            const rMult = pos.tp1Hit ? 0.5 * botConfig.tp1R : -1;
            newlyClosed.push({
              id: `${pos.id}-closed`,
              symbol: pos.symbol,
              label: pos.label,
              market: pos.market,
              decimals: pos.decimals,
              interval: pos.interval,
              direction: pos.direction,
              entryPrice: pos.entryPrice,
              exitPrice: live,
              stopLoss: pos.stopLoss,
              tp2: pos.tp2,
              units: pos.units,
              riskAmountUsd: pos.riskAmountUsd,
              pnlUsd: pos.riskAmountUsd * rMult,
              rMultiple: rMult,
              outcome,
              openedAt: pos.openedAt,
              closedAt: nowSec,
              sourceMode: pos.sourceMode,
            });
          } else if (live <= pos.tp2) {
            const rMult = 0.5 * botConfig.tp1R + 0.5 * botConfig.tp2R;
            newlyClosed.push({
              id: `${pos.id}-closed`,
              symbol: pos.symbol,
              label: pos.label,
              market: pos.market,
              decimals: pos.decimals,
              interval: pos.interval,
              direction: pos.direction,
              entryPrice: pos.entryPrice,
              exitPrice: live,
              stopLoss: pos.stopLoss,
              tp2: pos.tp2,
              units: pos.units,
              riskAmountUsd: pos.riskAmountUsd,
              pnlUsd: pos.riskAmountUsd * rMult,
              rMultiple: rMult,
              outcome: 'TP2',
              openedAt: pos.openedAt,
              closedAt: nowSec,
              sourceMode: pos.sourceMode,
            });
          } else if (!pos.tp1Hit && live <= pos.tp1 && riskPerUnit > 0) {
            remaining.push({...pos, tp1Hit: true, stopLoss: pos.entryPrice});
          } else {
            remaining.push(pos);
          }
        }
      }

      if (newlyClosed.length > 0) {
        setClosedTrades((prev) => [...newlyClosed, ...prev]);
      }
      return remaining;
    });

    // Auto-entry strictly blocked if Auto-Bot paused, Manual News Pause on, or daily loss breaker hit
    if (
      !botConfig.autoTradeEnabled ||
      botConfig.manualNewsPause ||
      isDailyLimitHit
    ) {
      return;
    }

    setPositions((prevPositions) => {
      if (prevPositions.length >= botConfig.maxOpenPositions) return prevPositions;
      const openSymbols = new Set(prevPositions.map((p) => p.symbol));
      const added: PaperPosition[] = [];

      for (const row of scanRows) {
        if (prevPositions.length + added.length >= botConfig.maxOpenPositions) break;
        if (row.error || row.newsBlocked) continue;
        if (row.direction !== 'BUY' && row.direction !== 'SELL') continue;
        if (openSymbols.has(row.symbol)) continue;
        if (row.stopLoss === null || row.tp2 === null) continue;

        if (
          botConfig.blockNegativeBacktest &&
          row.symbol === selectedSymbol &&
          backtestSummary &&
          backtestSummary.totalTrades >= 2 &&
          backtestSummary.expectancyR < 0
        ) {
          continue;
        }

        const key = `${row.symbol}:${timeframe}:${row.evaluatedTime}`;
        if (enteredSignalKeysRef.current.has(key)) continue;

        const pair = PAIR_MAP.get(row.symbol);
        if (!pair) continue;

        const approxAtr =
          Math.abs(row.price - row.stopLoss) / Math.max(0.5, botConfig.slAtrMultiplier);
        const plan = buildTradePlan(
          row.symbol,
          row.direction,
          row.price,
          approxAtr,
          botConfig,
        );

        enteredSignalKeysRef.current.add(key);
        openSymbols.add(row.symbol);
        added.push({
          id: `${row.symbol}-${nowSec}-${Math.random().toString(36).slice(2, 6)}`,
          symbol: row.symbol,
          label: pair.label,
          market: pair.market,
          decimals: pair.decimals,
          interval: timeframe,
          direction: row.direction,
          entryPrice: plan.entry,
          stopLoss: plan.stopLoss,
          tp1: plan.tp1,
          tp2: plan.tp2,
          tp1Hit: false,
          units: plan.positionUnits,
          riskAmountUsd: plan.riskAmountUsd,
          openedAt: nowSec,
          signalCandleTime: row.evaluatedTime,
          score: row.score,
          sourceMode: 'auto',
        });
      }

      return added.length > 0 ? [...added, ...prevPositions] : prevPositions;
    });
  }, [
    scanRows,
    botConfig,
    timeframe,
    isDailyLimitHit,
    selectedSymbol,
    backtestSummary,
  ]);

  const handleOpenPaperTrade = useCallback(
    (analysis: SignalAnalysis): {ok: boolean; message: string} => {
      if (analysis.newsBlackout.isBlocked) {
        return {
          ok: false,
          message: `Blocked by news guard: ${analysis.newsBlackout.reason}`,
        };
      }
      if (!analysis.tradePlan) {
        return {ok: false, message: 'No active trade plan to execute.'};
      }
      if (isDailyLimitHit) {
        return {
          ok: false,
          message: `Daily loss limit (${botConfig.dailyLossLimitPct}%) reached. Trading paused.`,
        };
      }
      if (positions.length >= botConfig.maxOpenPositions) {
        return {
          ok: false,
          message: `Max open positions (${botConfig.maxOpenPositions}) reached.`,
        };
      }
      if (positions.some((p) => p.symbol === analysis.symbol)) {
        return {
          ok: false,
          message: `A paper position is already open on ${selectedPair.label}.`,
        };
      }

      const plan = analysis.tradePlan;
      const nowSec = Math.floor(Date.now() / 1000);
      const pos: PaperPosition = {
        id: `${analysis.symbol}-${nowSec}`,
        symbol: analysis.symbol,
        label: selectedPair.label,
        market: selectedPair.market,
        decimals: selectedPair.decimals,
        interval: analysis.interval,
        direction: plan.direction,
        entryPrice: plan.entry,
        stopLoss: plan.stopLoss,
        tp1: plan.tp1,
        tp2: plan.tp2,
        tp1Hit: false,
        units: plan.positionUnits,
        riskAmountUsd: plan.riskAmountUsd,
        openedAt: nowSec,
        signalCandleTime: analysis.evaluatedTime,
        score: analysis.score,
        sourceMode: 'manual',
      };
      setPositions((prev) => [pos, ...prev]);
      return {
        ok: true,
        message: `Opened paper ${plan.direction} on ${selectedPair.label} with mandatory SL & 1:${plan.rewardToTp2.toFixed(1)} TP2.`,
      };
    },
    [
      positions,
      botConfig.maxOpenPositions,
      botConfig.dailyLossLimitPct,
      isDailyLimitHit,
      selectedPair,
    ],
  );

  const handleClosePosition = useCallback(
    (id: string) => {
      const target = positions.find((p) => p.id === id);
      if (!target) return;
      const live = scanMap.get(target.symbol)?.price ?? target.entryPrice;
      const diff =
        target.direction === 'BUY'
          ? live - target.entryPrice
          : target.entryPrice - live;
      const pnlUsd = diff * target.units;
      const rMultiple = target.riskAmountUsd > 0 ? pnlUsd / target.riskAmountUsd : 0;

      const closed: ClosedPaperTrade = {
        id: `${target.id}-manual`,
        symbol: target.symbol,
        label: target.label,
        market: target.market,
        decimals: target.decimals,
        interval: target.interval,
        direction: target.direction,
        entryPrice: target.entryPrice,
        exitPrice: live,
        stopLoss: target.stopLoss,
        tp2: target.tp2,
        units: target.units,
        riskAmountUsd: target.riskAmountUsd,
        pnlUsd,
        rMultiple,
        outcome: 'MANUAL',
        openedAt: target.openedAt,
        closedAt: Math.floor(Date.now() / 1000),
        sourceMode: target.sourceMode,
      };

      setPositions((prev) => prev.filter((p) => p.id !== id));
      setClosedTrades((prev) => [closed, ...prev]);
    },
    [positions, scanMap],
  );

  const handleResetAccount = useCallback(() => {
    setPositions([]);
    setClosedTrades([]);
    enteredSignalKeysRef.current.clear();
  }, []);

  const handleSelectSymbol = (symbol: string) => {
    setSelectedSymbol(symbol);
    setMobileWatchlistOpen(false);
    if (activeTab === 'scanner') {
      setActiveTab('terminal');
    }
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#0B0F14] text-[#E6EDF5]">
      {/* Strict 3-Zone Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#212B38] bg-[#111720] px-5">
        <button
          type="button"
          onClick={() => setActiveTab('terminal')}
          className="text-base font-semibold tracking-tight text-[#E6EDF5] whitespace-nowrap shrink-0"
        >
          PulseDesk
        </button>

        <nav
          aria-label="Workspace sections"
          className="flex items-center gap-5 overflow-x-auto text-[13px] font-medium"
        >
          {(
            [
              ['terminal', 'Terminal'],
              ['scanner', 'Scanner'],
              ['backtest', 'Backtest'],
              ['bot', 'Paper Bot'],
            ] as const
          ).map(([tab, label]) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`border-b-2 py-4 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-[#3B82F6] text-[#E6EDF5]'
                    : 'border-transparent text-[#8B9BB0] hover:text-[#E6EDF5]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              updateConfig({autoTradeEnabled: !botConfig.autoTradeEnabled})
            }
            className={`rounded-md px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors ${
              botConfig.autoTradeEnabled
                ? 'bg-[#D97706] hover:bg-[#B45309]'
                : 'bg-[#3B82F6] hover:bg-[#2563EB]'
            }`}
          >
            {botConfig.autoTradeEnabled ? 'Pause Bot' : 'Start Bot'}
          </button>
        </div>
      </header>

      {/* Mobile Watchlist Toggle */}
      <div className="flex items-center justify-between border-b border-[#212B38] bg-[#111720] px-4 py-2 lg:hidden">
        <span className="text-xs font-medium text-[#8B9BB0]">
          Active pair: <span className="text-[#E6EDF5]">{selectedPair.label}</span>
        </span>
        <button
          type="button"
          onClick={() => setMobileWatchlistOpen((v) => !v)}
          className="rounded border border-[#212B38] px-2.5 py-1 text-xs font-medium text-[#E6EDF5]"
        >
          {mobileWatchlistOpen ? 'Hide Watchlist' : 'Pairs'}
        </button>
      </div>

      {/* Main Content Shell */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div
          className={`${
            mobileWatchlistOpen ? 'block max-h-[45vh] overflow-y-auto' : 'hidden'
          } lg:block lg:h-full lg:max-h-none`}
        >
          <SignalSidebar
            selectedSymbol={selectedSymbol}
            onSelectSymbol={handleSelectSymbol}
            marketFilter={marketFilter}
            onChangeMarketFilter={setMarketFilter}
            scanMap={scanMap}
            isScanning={isScanning}
            onRefreshScan={() => void fetchScan()}
          />
        </div>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {activeTab === 'terminal' && (
            <TerminalView
              pair={selectedPair}
              timeframe={timeframe}
              onChangeTimeframe={setTimeframe}
              candles={candles}
              snapshots={computed?.snapshots ?? []}
              markers={computed?.markers ?? []}
              analysis={computed?.analysis ?? null}
              backtestSummary={backtestSummary}
              dataSource={dataSource}
              updatedAt={candlesUpdatedAt}
              isLoading={isLoadingCandles}
              error={candlesError}
              onRetry={() => void fetchCandles(selectedSymbol, timeframe)}
              botConfig={botConfig}
              onOpenPaperTrade={handleOpenPaperTrade}
              onRunBacktestClick={() => setActiveTab('backtest')}
            />
          )}

          {activeTab === 'scanner' && (
            <ScannerView
              rows={scanRows}
              timeframe={timeframe}
              onChangeTimeframe={setTimeframe}
              isScanning={isScanning}
              onRefreshScan={() => void fetchScan()}
              updatedAt={scanUpdatedAt}
              onInspectSymbol={handleSelectSymbol}
              newsEvents={newsEvents}
              newsSource={newsSource}
              newsUnavailableReason={newsUnavailableReason}
            />
          )}

          {activeTab === 'backtest' && (
            <BacktestView
              pair={selectedPair}
              timeframe={timeframe}
              onChangeTimeframe={setTimeframe}
              candles={candles}
              htfCandles={htfCandles}
              secondaryHtfCandles={secondaryHtfCandles}
              botConfig={botConfig}
              onUpdateConfig={updateConfig}
              isLoading={isLoadingCandles}
              error={candlesError}
            />
          )}

          {activeTab === 'bot' && (
            <PaperBotView
              botConfig={botConfig}
              onUpdateConfig={updateConfig}
              positions={positions}
              closedTrades={closedTrades}
              scanMap={scanMap}
              realizedPnl={realizedPnl}
              dailyLossUsd={dailyLossUsd}
              isDailyLimitHit={isDailyLimitHit}
              onClosePosition={handleClosePosition}
              onResetAccount={handleResetAccount}
              lastBotRunAt={lastBotRunAt}
            />
          )}
        </main>
      </div>
    </div>
  );
}
