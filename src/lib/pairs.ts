import type {BotConfig, Timeframe, TradingPair} from './types';

export const TRADING_PAIRS: TradingPair[] = [
  {
    symbol: 'BTCUSDT',
    label: 'BTC/USDT',
    market: 'crypto',
    decimals: 2,
    pipSize: 1,
    contractSize: 1,
    baseAsset: 'BTC',
    quoteAsset: 'USDT',
    newsCurrencies: ['USD'],
    binanceSymbol: 'BTCUSDT',
    bybitSymbol: 'BTCUSDT',
    coinbaseProduct: 'BTC-USD',
    krakenPair: 'XXBTZUSD',
  },
  {
    symbol: 'ETHUSDT',
    label: 'ETH/USDT',
    market: 'crypto',
    decimals: 2,
    pipSize: 0.1,
    contractSize: 1,
    baseAsset: 'ETH',
    quoteAsset: 'USDT',
    newsCurrencies: ['USD'],
    binanceSymbol: 'ETHUSDT',
    bybitSymbol: 'ETHUSDT',
    coinbaseProduct: 'ETH-USD',
    krakenPair: 'XETHZUSD',
  },
  {
    symbol: 'SOLUSDT',
    label: 'SOL/USDT',
    market: 'crypto',
    decimals: 3,
    pipSize: 0.01,
    contractSize: 1,
    baseAsset: 'SOL',
    quoteAsset: 'USDT',
    newsCurrencies: ['USD'],
    binanceSymbol: 'SOLUSDT',
    bybitSymbol: 'SOLUSDT',
    coinbaseProduct: 'SOL-USD',
    krakenPair: 'SOLUSD',
  },
  {
    symbol: 'BNBUSDT',
    label: 'BNB/USDT',
    market: 'crypto',
    decimals: 2,
    pipSize: 0.1,
    contractSize: 1,
    baseAsset: 'BNB',
    quoteAsset: 'USDT',
    newsCurrencies: ['USD'],
    binanceSymbol: 'BNBUSDT',
    bybitSymbol: 'BNBUSDT',
  },
  {
    symbol: 'XRPUSDT',
    label: 'XRP/USDT',
    market: 'crypto',
    decimals: 4,
    pipSize: 0.0001,
    contractSize: 1,
    baseAsset: 'XRP',
    quoteAsset: 'USDT',
    newsCurrencies: ['USD'],
    binanceSymbol: 'XRPUSDT',
    bybitSymbol: 'XRPUSDT',
    coinbaseProduct: 'XRP-USD',
    krakenPair: 'XXRPZUSD',
  },
  {
    symbol: 'EURUSD',
    label: 'EUR/USD',
    market: 'forex',
    decimals: 5,
    pipSize: 0.0001,
    contractSize: 100000,
    baseAsset: 'EUR',
    quoteAsset: 'USD',
    newsCurrencies: ['EUR', 'USD'],
    yahooSymbol: 'EURUSD=X',
  },
  {
    symbol: 'GBPUSD',
    label: 'GBP/USD',
    market: 'forex',
    decimals: 5,
    pipSize: 0.0001,
    contractSize: 100000,
    baseAsset: 'GBP',
    quoteAsset: 'USD',
    newsCurrencies: ['GBP', 'USD'],
    yahooSymbol: 'GBPUSD=X',
  },
  {
    symbol: 'USDJPY',
    label: 'USD/JPY',
    market: 'forex',
    decimals: 3,
    pipSize: 0.01,
    contractSize: 100000,
    baseAsset: 'USD',
    quoteAsset: 'JPY',
    newsCurrencies: ['USD', 'JPY'],
    yahooSymbol: 'JPY=X',
  },
  {
    symbol: 'AUDUSD',
    label: 'AUD/USD',
    market: 'forex',
    decimals: 5,
    pipSize: 0.0001,
    contractSize: 100000,
    baseAsset: 'AUD',
    quoteAsset: 'USD',
    newsCurrencies: ['AUD', 'USD'],
    yahooSymbol: 'AUDUSD=X',
  },
  {
    symbol: 'USDCAD',
    label: 'USD/CAD',
    market: 'forex',
    decimals: 5,
    pipSize: 0.0001,
    contractSize: 100000,
    baseAsset: 'USD',
    quoteAsset: 'CAD',
    newsCurrencies: ['USD', 'CAD'],
    yahooSymbol: 'CAD=X',
  },
  {
    symbol: 'XAUUSD',
    label: 'XAU/USD',
    market: 'forex',
    decimals: 2,
    pipSize: 0.1,
    contractSize: 100,
    baseAsset: 'XAU',
    quoteAsset: 'USD',
    newsCurrencies: ['USD'],
    yahooSymbol: 'GC=F',
  },
];

export const PAIR_MAP = new Map<string, TradingPair>(
  TRADING_PAIRS.map((pair) => [pair.symbol, pair]),
);

export const TIMEFRAMES: Timeframe[] = ['5m', '15m', '1h', '4h', '1d'];

// Primary higher timeframe for intraday/swing alignment
export const HTF_MAP: Record<Timeframe, Timeframe> = {
  '5m': '1h',
  '15m': '1h',
  '1h': '4h',
  '4h': '1d',
  '1d': '1d',
};

// Secondary higher timeframe for dual trend verification
export const SECONDARY_HTF_MAP: Record<Timeframe, Timeframe> = {
  '5m': '4h',
  '15m': '4h',
  '1h': '1d',
  '4h': '1d',
  '1d': '1d',
};

export const MIN_RISK_PERCENT = 0.25;
export const MAX_RISK_PERCENT = 2.0; // Strict 1%–2% capital protection rule
export const MIN_RR_TP2 = 2.0; // Mandatory minimum 1:2 Risk-to-Reward

export const DEFAULT_BOT_CONFIG: BotConfig = {
  accountBalance: 10000,
  riskPercent: 1.0,
  minConfluence: 5, // 5 out of 7 institutional checks
  minAdx: 20,
  slAtrMultiplier: 1.5,
  tp1R: 1.2,
  tp2R: 2.2,
  requireHtfAlignment: true,
  requireStructureAlignment: true,
  newsFilterEnabled: true,
  manualNewsPause: false,
  newsBufferMinutes: 45,
  blockNegativeBacktest: true,
  maxOpenPositions: 3,
  dailyLossLimitPct: 3.0,
  autoTradeEnabled: false,
  scanIntervalSec: 60,
};

export function sanitizeBotConfig(config: BotConfig): BotConfig {
  return {
    ...config,
    accountBalance: Math.max(100, Number(config.accountBalance) || 10000),
    riskPercent: Math.min(
      MAX_RISK_PERCENT,
      Math.max(MIN_RISK_PERCENT, Number(config.riskPercent) || 1.0),
    ),
    minConfluence: Math.min(7, Math.max(4, Math.round(Number(config.minConfluence) || 5))),
    minAdx: Math.min(50, Math.max(10, Number(config.minAdx) || 20)),
    slAtrMultiplier: Math.min(4, Math.max(0.8, Number(config.slAtrMultiplier) || 1.5)),
    tp1R: Math.min(2.5, Math.max(1.0, Number(config.tp1R) || 1.2)),
    tp2R: Math.min(6.0, Math.max(MIN_RR_TP2, Number(config.tp2R) || 2.2)),
    newsBufferMinutes: Math.min(180, Math.max(15, Number(config.newsBufferMinutes) || 45)),
    maxOpenPositions: Math.min(10, Math.max(1, Math.round(Number(config.maxOpenPositions) || 3))),
    dailyLossLimitPct: Math.min(10, Math.max(1, Number(config.dailyLossLimitPct) || 3.0)),
  };
}

export function formatPrice(price: number | null | undefined, decimals: number): string {
  if (price === null || price === undefined || !Number.isFinite(price)) {
    return '—';
  }
  return price.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatUsd(value: number | null | undefined, showSign = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = showSign ? (value > 0 ? '+' : value < 0 ? '-' : '') : value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPercent(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatTimeShort(unixSec: number): string {
  const date = new Date(unixSec * 1000);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
