export type MarketType = 'crypto' | 'forex';

export type Timeframe = '5m' | '15m' | '1h' | '4h' | '1d';

export type SignalDirection = 'BUY' | 'SELL' | 'WAIT';

export interface TradingPair {
  symbol: string;
  label: string;
  market: MarketType;
  decimals: number;
  pipSize: number;
  contractSize: number; // 1 for crypto/gold units, 100000 for standard FX lot display
  baseAsset: string;
  quoteAsset: string;
  newsCurrencies: string[]; // Currencies whose high-impact news affects this pair
  binanceSymbol?: string;
  bybitSymbol?: string;
  coinbaseProduct?: string;
  krakenPair?: string;
  yahooSymbol?: string;
}

export interface Candle {
  time: number; // UNIX timestamp in seconds (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface NewsEvent {
  id: string;
  title: string;
  currency: string;
  impact: 'High' | 'Medium' | 'Low';
  timestamp: number; // UNIX timestamp in seconds (UTC)
  forecast?: string;
  previous?: string;
}

export interface NewsResponse {
  events: NewsEvent[];
  source: string;
  updatedAt: number;
  unavailableReason?: string;
}

export interface CandleResponse {
  symbol: string;
  interval: Timeframe;
  source: string;
  candles: Candle[];
  htfInterval: Timeframe;
  htfCandles: Candle[];
  secondaryHtfInterval: Timeframe;
  secondaryHtfCandles: Candle[];
  updatedAt: number;
}

export interface IndicatorSnapshot {
  time: number;
  close: number;
  ema9: number | null;
  ema21: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi14: number | null;
  macd: number | null;
  macdSignal: number | null;
  macdHist: number | null;
  atr14: number | null;
  adx14: number | null;
  plusDi: number | null;
  minusDi: number | null;
}

export interface SwingPoint {
  index: number;
  time: number;
  price: number;
  type: 'HIGH' | 'LOW';
}

export interface SupportResistanceLevels {
  nearestSupport: number | null;
  nearestResistance: number | null;
  supports: number[];
  resistances: number[];
}

export interface MarketStructureResult {
  bias: 'BULLISH' | 'BEARISH' | 'RANGING';
  label: string; // e.g. "HH + HL", "LH + LL", "Bullish BOS", "Mixed"
  lastSwingHigh: number | null;
  prevSwingHigh: number | null;
  lastSwingLow: number | null;
  prevSwingLow: number | null;
}

export interface CandlestickConfirmation {
  direction: SignalDirection;
  pattern: string;
  volumeRatio: number | null;
  hasRealVolume: boolean;
  detail: string;
}

export interface ConfluenceCheck {
  id:
    | 'htf'
    | 'structure'
    | 'sr'
    | 'ema'
    | 'momentum'
    | 'candle_vol'
    | 'chop_news';
  label: string;
  passed: boolean;
  direction: SignalDirection;
  detail: string;
}

export interface TradePlan {
  direction: 'BUY' | 'SELL';
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  riskPerUnit: number;
  rewardToTp1: number;
  rewardToTp2: number;
  riskAmountUsd: number;
  positionUnits: number;
  standardLots: number | null;
  stopDistancePips: number;
}

export interface BotConfig {
  accountBalance: number;
  riskPercent: number; // Strictly capped 0.25% - 2.0%
  minConfluence: number; // 4..7
  minAdx: number; // e.g., 20
  slAtrMultiplier: number; // e.g., 1.5
  tp1R: number; // e.g., 1.2
  tp2R: number; // Strictly >= 2.0
  requireHtfAlignment: boolean;
  requireStructureAlignment: boolean;
  newsFilterEnabled: boolean;
  manualNewsPause: boolean;
  newsBufferMinutes: number; // e.g. 45 minutes before & after high-impact news
  blockNegativeBacktest: boolean;
  maxOpenPositions: number;
  dailyLossLimitPct: number;
  autoTradeEnabled: boolean;
  scanIntervalSec: number;
}

export interface ActiveNewsBlackout {
  isBlocked: boolean;
  reason: string | null;
  event: NewsEvent | null;
  minutesDelta: number | null; // negative = upcoming, positive = just passed
}

export interface SignalAnalysis {
  symbol: string;
  interval: Timeframe;
  htfInterval: Timeframe;
  secondaryHtfInterval: Timeframe;
  direction: SignalDirection;
  score: number; // 0 to 7
  maxScore: number; // 7
  buyScore: number;
  sellScore: number;
  htfTrend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  secondaryHtfTrend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  structure: MarketStructureResult;
  srLevels: SupportResistanceLevels;
  candleConfirm: CandlestickConfirmation;
  newsBlackout: ActiveNewsBlackout;
  isSpikeBlocked: boolean;
  evaluatedTime: number; // Closed candle timestamp (non-repainting)
  currentPrice: number;
  changePct: number;
  snapshot: IndicatorSnapshot;
  checks: ConfluenceCheck[];
  summary: string;
  tradePlan: TradePlan | null;
  isNonRepainting: true;
}

export interface ChartSignalMarker {
  time: number;
  direction: 'BUY' | 'SELL';
  price: number;
  score: number;
}

export interface BacktestTrade {
  id: string;
  direction: 'BUY' | 'SELL';
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  outcome: 'TP2' | 'TP1' | 'SL' | 'EOD';
  pnlUsd: number;
  rMultiple: number;
  score: number;
  equityAfter: number;
}

export interface BacktestResult {
  symbol: string;
  interval: Timeframe;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  profitFactor: number;
  expectancyR: number;
  netProfitUsd: number;
  netReturnPct: number;
  maxDrawdownPct: number;
  averageWinR: number;
  averageLossR: number;
  endingEquity: number;
  equityCurve: {time: number; value: number}[];
  trades: BacktestTrade[];
  candlesTested: number;
}

export interface ScannerRow {
  symbol: string;
  label: string;
  market: MarketType;
  decimals: number;
  source: string;
  price: number;
  changePct: number;
  htfTrend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  secondaryHtfTrend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  structureLabel: string;
  structureBias: 'BULLISH' | 'BEARISH' | 'RANGING';
  adx: number | null;
  rsi: number | null;
  direction: SignalDirection;
  score: number;
  maxScore: number;
  stopLoss: number | null;
  tp2: number | null;
  rrRatio: number | null;
  newsBlocked: boolean;
  newsReason: string | null;
  candlePattern: string;
  summary: string;
  evaluatedTime: number;
  error?: string;
}

export interface PaperPosition {
  id: string;
  symbol: string;
  label: string;
  market: MarketType;
  decimals: number;
  interval: Timeframe;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp1Hit: boolean;
  units: number;
  riskAmountUsd: number;
  openedAt: number;
  signalCandleTime: number;
  score: number;
  sourceMode: 'manual' | 'auto';
}

export interface ClosedPaperTrade {
  id: string;
  symbol: string;
  label: string;
  market: MarketType;
  decimals: number;
  interval: Timeframe;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  tp2: number;
  units: number;
  riskAmountUsd: number;
  pnlUsd: number;
  rMultiple: number;
  outcome: 'TP2' | 'TP1' | 'SL' | 'MANUAL';
  openedAt: number;
  closedAt: number;
  sourceMode: 'manual' | 'auto';
}
