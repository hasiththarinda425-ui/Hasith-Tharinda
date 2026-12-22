import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {
  DEFAULT_BOT_CONFIG,
  HTF_MAP,
  PAIR_MAP,
  SECONDARY_HTF_MAP,
  TIMEFRAMES,
  TRADING_PAIRS,
  sanitizeBotConfig,
} from './src/lib/pairs';
import {analyzeMarket} from './src/lib/strategy';
import type {
  Candle,
  NewsEvent,
  NewsResponse,
  ScannerRow,
  Timeframe,
  TradingPair,
} from './src/lib/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VALID_TIMEFRAMES = new Set<string>(TIMEFRAMES);
const FETCH_TIMEOUT_MS = 8000;
const NEWS_CACHE_TTL_MS = 15 * 60 * 1000;
const NEWS_FEED_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';

const CACHE_TTL_BY_TF: Record<Timeframe, number> = {
  '5m': 12_000,
  '15m': 15_000,
  '1h': 30_000,
  '4h': 60_000,
  '1d': 120_000,
};

interface CachedCandles {
  candles: Candle[];
  source: string;
  fetchedAt: number;
}

const candleCache = new Map<string, CachedCandles>();
let newsCache: NewsResponse | null = null;

function normalizeCandles(raw: Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const c of raw) {
    if (
      Number.isFinite(c.time) &&
      Number.isFinite(c.open) &&
      Number.isFinite(c.high) &&
      Number.isFinite(c.low) &&
      Number.isFinite(c.close) &&
      c.open > 0 &&
      c.high > 0 &&
      c.low > 0 &&
      c.close > 0
    ) {
      byTime.set(Math.floor(c.time), {
        time: Math.floor(c.time),
        open: c.open,
        high: Math.max(c.high, c.open, c.close),
        low: Math.min(c.low, c.open, c.close),
        close: c.close,
        volume: Number.isFinite(c.volume) && c.volume >= 0 ? c.volume : 0,
      });
    }
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function aggregateCandles(candles: Candle[], bucketSec: number): Candle[] {
  const buckets = new Map<number, Candle>();
  for (const c of candles) {
    const key = Math.floor(c.time / bucketSec) * bucketSec;
    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        time: key,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'PulseDesk/1.0',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function fetchBinance(symbol: string, interval: Timeframe): Promise<Candle[]> {
  const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
    symbol,
  )}&interval=${encodeURIComponent(interval)}&limit=260`;
  const data = await fetchJson(url);
  if (!Array.isArray(data)) {
    throw new Error('Unexpected Binance payload');
  }
  const candles = normalizeCandles(
    data.map((row) => ({
      time: Number(row[0]) / 1000,
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
    })),
  );
  if (candles.length < 40) throw new Error('Insufficient Binance candles');
  return candles;
}

async function fetchBybit(symbol: string, interval: Timeframe): Promise<Candle[]> {
  const map: Record<Timeframe, string> = {
    '5m': '5',
    '15m': '15',
    '1h': '60',
    '4h': '240',
    '1d': 'D',
  };
  const url = `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(
    symbol,
  )}&interval=${map[interval]}&limit=260`;
  const data = (await fetchJson(url)) as {result?: {list?: string[][]}};
  const list = data?.result?.list;
  if (!Array.isArray(list)) throw new Error('Unexpected Bybit payload');
  const candles = normalizeCandles(
    list.map((row) => ({
      time: Number(row[0]) / 1000,
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
    })),
  );
  if (candles.length < 40) throw new Error('Insufficient Bybit candles');
  return candles;
}

async function fetchCoinbase(product: string, interval: Timeframe): Promise<Candle[]> {
  const granularityMap: Record<Timeframe, number> = {
    '5m': 300,
    '15m': 900,
    '1h': 3600,
    '4h': 3600,
    '1d': 86400,
  };
  const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(
    product,
  )}/candles?granularity=${granularityMap[interval]}`;
  const data = await fetchJson(url);
  if (!Array.isArray(data)) throw new Error('Unexpected Coinbase payload');
  let candles = normalizeCandles(
    data.map((row) => ({
      time: Number(row[0]),
      low: Number(row[1]),
      high: Number(row[2]),
      open: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
    })),
  );
  if (interval === '4h') candles = aggregateCandles(candles, 14400);
  if (candles.length < 40) throw new Error('Insufficient Coinbase candles');
  return candles.slice(-260);
}

async function fetchKraken(krakenPair: string, interval: Timeframe): Promise<Candle[]> {
  const map: Record<Timeframe, number> = {
    '5m': 5,
    '15m': 15,
    '1h': 60,
    '4h': 240,
    '1d': 1440,
  };
  const url = `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(
    krakenPair,
  )}&interval=${map[interval]}`;
  const data = (await fetchJson(url)) as {result?: Record<string, unknown>};
  if (!data?.result) throw new Error('Unexpected Kraken payload');
  const key = Object.keys(data.result).find((k) => k !== 'last');
  const rows = key ? data.result[key] : null;
  if (!Array.isArray(rows)) throw new Error('Missing Kraken series');
  const candles = normalizeCandles(
    rows.map((row) => ({
      time: Number(row[0]),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[6]),
    })),
  );
  if (candles.length < 40) throw new Error('Insufficient Kraken candles');
  return candles.slice(-260);
}

async function fetchYahooFinance(yahooSymbol: string, interval: Timeframe): Promise<Candle[]> {
  const yahooInterval = interval === '4h' ? '1h' : interval;
  const rangeMap: Record<Timeframe, string> = {
    '5m': '5d',
    '15m': '5d',
    '1h': '1mo',
    '4h': '3mo',
    '1d': '1y',
  };
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol,
  )}?interval=${encodeURIComponent(yahooInterval)}&range=${encodeURIComponent(
    rangeMap[interval],
  )}&includePrePost=false`;

  const data = (await fetchJson(url)) as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: Array<number | null>;
            high?: Array<number | null>;
            low?: Array<number | null>;
            close?: Array<number | null>;
            volume?: Array<number | null>;
          }>;
        };
      }>;
    };
  };

  const result = data?.chart?.result?.[0];
  const timestamps = result?.timestamp;
  const quote = result?.indicators?.quote?.[0];
  if (!Array.isArray(timestamps) || !quote) {
    throw new Error('Unexpected Yahoo Finance payload');
  }

  const raw: Candle[] = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i];
    if (
      o !== null &&
      o !== undefined &&
      h !== null &&
      h !== undefined &&
      l !== null &&
      l !== undefined &&
      c !== null &&
      c !== undefined
    ) {
      raw.push({
        time: Number(timestamps[i]),
        open: Number(o),
        high: Number(h),
        low: Number(l),
        close: Number(c),
        volume: Number(v ?? 0),
      });
    }
  }

  let normalized = normalizeCandles(raw);
  if (interval === '4h') normalized = aggregateCandles(normalized, 14400);
  if (normalized.length < 40) throw new Error('Insufficient Yahoo Finance candles');
  return normalized.slice(-260);
}

async function getPairCandles(pair: TradingPair, interval: Timeframe): Promise<CachedCandles> {
  const cacheKey = `${pair.symbol}:${interval}`;
  const cached = candleCache.get(cacheKey);
  const ttl = CACHE_TTL_BY_TF[interval];
  if (cached && Date.now() - cached.fetchedAt < ttl) {
    return cached;
  }

  const errors: string[] = [];

  if (pair.market === 'crypto') {
    const providers: Array<{name: string; run: () => Promise<Candle[]>}> = [];
    if (pair.binanceSymbol) {
      providers.push({name: 'Binance', run: () => fetchBinance(pair.binanceSymbol!, interval)});
    }
    if (pair.bybitSymbol) {
      providers.push({name: 'Bybit', run: () => fetchBybit(pair.bybitSymbol!, interval)});
    }
    if (pair.coinbaseProduct) {
      providers.push({name: 'Coinbase', run: () => fetchCoinbase(pair.coinbaseProduct!, interval)});
    }
    if (pair.krakenPair) {
      providers.push({name: 'Kraken', run: () => fetchKraken(pair.krakenPair!, interval)});
    }

    for (const provider of providers) {
      try {
        const candles = await provider.run();
        const entry: CachedCandles = {candles, source: provider.name, fetchedAt: Date.now()};
        candleCache.set(cacheKey, entry);
        return entry;
      } catch (err) {
        errors.push(`${provider.name}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }
  } else if (pair.yahooSymbol) {
    try {
      const candles = await fetchYahooFinance(pair.yahooSymbol, interval);
      const entry: CachedCandles = {
        candles,
        source: 'Yahoo Finance',
        fetchedAt: Date.now(),
      };
      candleCache.set(cacheKey, entry);
      return entry;
    } catch (err) {
      errors.push(`Yahoo Finance: ${err instanceof Error ? err.message : 'failed'}`);
    }
  }

  if (cached) return cached;
  throw new Error(`Unable to fetch live market data (${errors.join('; ')})`);
}

async function getEconomicNews(): Promise<NewsResponse> {
  if (newsCache && Date.now() - newsCache.updatedAt < NEWS_CACHE_TTL_MS) {
    return newsCache;
  }

  try {
    const raw = await fetchJson(NEWS_FEED_URL);
    if (!Array.isArray(raw)) {
      throw new Error('Unexpected economic calendar format');
    }

    const tracked = new Set(['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD']);
    const events: NewsEvent[] = [];

    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const impact = String(rec.impact ?? '');
      const currency = String(rec.country ?? '').toUpperCase().trim();
      const title = String(rec.title ?? '').trim();
      const dateStr = String(rec.date ?? '').trim();
      if (impact !== 'High' || !tracked.has(currency) || !title || !dateStr) continue;

      const parsedMs = Date.parse(dateStr);
      if (!Number.isFinite(parsedMs)) continue;

      events.push({
        id: `${currency}-${Math.floor(parsedMs / 1000)}-${title.slice(0, 20)}`,
        title,
        currency,
        impact: 'High',
        timestamp: Math.floor(parsedMs / 1000),
        forecast: typeof rec.forecast === 'string' && rec.forecast ? rec.forecast : undefined,
        previous: typeof rec.previous === 'string' && rec.previous ? rec.previous : undefined,
      });
    }

    events.sort((a, b) => a.timestamp - b.timestamp);
    newsCache = {
      events,
      source: 'Forex Factory Calendar',
      updatedAt: Date.now(),
    };
    return newsCache;
  } catch (err) {
    if (newsCache) {
      return newsCache;
    }
    return {
      events: [],
      source: 'Calendar Unavailable',
      updatedAt: Date.now(),
      unavailableReason:
        err instanceof Error ? err.message : 'Live economic calendar temporarily unreachable.',
    };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({status: 'ok', pairs: TRADING_PAIRS.length, timestamp: Date.now()});
  });

  app.get('/api/news', async (_req, res) => {
    const news = await getEconomicNews();
    res.json(news);
  });

  app.get('/api/candles', async (req, res) => {
    const symbolParam = String(req.query.symbol ?? '').toUpperCase().trim();
    const intervalParam = String(req.query.interval ?? '15m').trim();

    const pair = PAIR_MAP.get(symbolParam);
    if (!pair) {
      res.status(400).json({error: 'Unsupported trading pair symbol.'});
      return;
    }
    if (!VALID_TIMEFRAMES.has(intervalParam)) {
      res.status(400).json({error: 'Unsupported timeframe interval.'});
      return;
    }

    const interval = intervalParam as Timeframe;
    const htfInterval = HTF_MAP[interval];
    const secondaryHtfInterval = SECONDARY_HTF_MAP[interval];

    try {
      const [primary, htf, secondary] = await Promise.all([
        getPairCandles(pair, interval),
        htfInterval === interval
          ? getPairCandles(pair, interval)
          : getPairCandles(pair, htfInterval),
        secondaryHtfInterval === interval
          ? getPairCandles(pair, interval)
          : secondaryHtfInterval === htfInterval
            ? getPairCandles(pair, htfInterval)
            : getPairCandles(pair, secondaryHtfInterval),
      ]);

      res.json({
        symbol: pair.symbol,
        interval,
        source: primary.source,
        candles: primary.candles,
        htfInterval,
        htfCandles: htf.candles,
        secondaryHtfInterval,
        secondaryHtfCandles: secondary.candles,
        updatedAt: primary.fetchedAt,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to load live market candles.',
      });
    }
  });

  app.get('/api/scan', async (req, res) => {
    const intervalParam = String(req.query.interval ?? '15m').trim();
    if (!VALID_TIMEFRAMES.has(intervalParam)) {
      res.status(400).json({error: 'Unsupported timeframe interval.'});
      return;
    }
    const interval = intervalParam as Timeframe;
    const htfInterval = HTF_MAP[interval];
    const secondaryHtfInterval = SECONDARY_HTF_MAP[interval];

    const config = sanitizeBotConfig({
      ...DEFAULT_BOT_CONFIG,
      accountBalance: Number(req.query.balance) || DEFAULT_BOT_CONFIG.accountBalance,
      riskPercent: Number(req.query.riskPct) || DEFAULT_BOT_CONFIG.riskPercent,
      minConfluence: Number(req.query.minConfluence) || DEFAULT_BOT_CONFIG.minConfluence,
      minAdx: Number(req.query.minAdx) || DEFAULT_BOT_CONFIG.minAdx,
      requireHtfAlignment: req.query.requireHtf !== 'false',
      requireStructureAlignment: req.query.requireStructure !== 'false',
      newsFilterEnabled: req.query.newsFilter !== 'false',
      manualNewsPause: req.query.manualNewsPause === 'true',
      newsBufferMinutes: Number(req.query.newsBuffer) || DEFAULT_BOT_CONFIG.newsBufferMinutes,
      slAtrMultiplier: Number(req.query.slAtr) || DEFAULT_BOT_CONFIG.slAtrMultiplier,
      tp2R: Number(req.query.tp2R) || DEFAULT_BOT_CONFIG.tp2R,
    });

    const newsRes = config.newsFilterEnabled ? await getEconomicNews() : {events: []};

    const rows: ScannerRow[] = await Promise.all(
      TRADING_PAIRS.map(async (pair): Promise<ScannerRow> => {
        try {
          const [primary, htf, secondary] = await Promise.all([
            getPairCandles(pair, interval),
            htfInterval === interval
              ? getPairCandles(pair, interval)
              : getPairCandles(pair, htfInterval),
            secondaryHtfInterval === interval
              ? getPairCandles(pair, interval)
              : secondaryHtfInterval === htfInterval
                ? getPairCandles(pair, htfInterval)
                : getPairCandles(pair, secondaryHtfInterval),
          ]);
          const {analysis} = analyzeMarket(
            pair.symbol,
            interval,
            primary.candles,
            htf.candles,
            config,
            secondary.candles,
            newsRes.events,
          );
          return {
            symbol: pair.symbol,
            label: pair.label,
            market: pair.market,
            decimals: pair.decimals,
            source: primary.source,
            price: analysis.currentPrice,
            changePct: analysis.changePct,
            htfTrend: analysis.htfTrend,
            secondaryHtfTrend: analysis.secondaryHtfTrend,
            structureLabel: analysis.structure.label,
            structureBias: analysis.structure.bias,
            adx: analysis.snapshot.adx14,
            rsi: analysis.snapshot.rsi14,
            direction: analysis.direction,
            score: analysis.score,
            maxScore: analysis.maxScore,
            stopLoss: analysis.tradePlan?.stopLoss ?? null,
            tp2: analysis.tradePlan?.tp2 ?? null,
            rrRatio: analysis.tradePlan?.rewardToTp2 ?? null,
            newsBlocked: analysis.newsBlackout.isBlocked,
            newsReason: analysis.newsBlackout.reason,
            candlePattern: analysis.candleConfirm.pattern,
            summary: analysis.summary,
            evaluatedTime: analysis.evaluatedTime,
          };
        } catch (err) {
          return {
            symbol: pair.symbol,
            label: pair.label,
            market: pair.market,
            decimals: pair.decimals,
            source: 'Unavailable',
            price: NaN,
            changePct: NaN,
            htfTrend: 'NEUTRAL',
            secondaryHtfTrend: 'NEUTRAL',
            structureLabel: '—',
            structureBias: 'RANGING',
            adx: null,
            rsi: null,
            direction: 'WAIT',
            score: 0,
            maxScore: 7,
            stopLoss: null,
            tp2: null,
            rrRatio: null,
            newsBlocked: false,
            newsReason: null,
            candlePattern: '—',
            summary: err instanceof Error ? err.message : 'Feed unavailable',
            evaluatedTime: 0,
            error: err instanceof Error ? err.message : 'Feed unavailable',
          };
        }
      }),
    );

    rows.sort((a, b) => {
      const rank = (r: ScannerRow) =>
        r.error ? 3 : r.direction === 'BUY' || r.direction === 'SELL' ? 0 : 1;
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (b.score !== a.score) return b.score - a.score;
      return (b.adx ?? 0) - (a.adx ?? 0);
    });

    res.json({
      interval,
      htfInterval,
      secondaryHtfInterval,
      updatedAt: Date.now(),
      results: rows,
    });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const indexHtmlPath = path.join(distPath, 'index.html');

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PulseDesk server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
