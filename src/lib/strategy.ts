import {buildIndicatorSeries} from './indicators';
import {checkNewsBlackout} from './news';
import {
  DEFAULT_BOT_CONFIG,
  HTF_MAP,
  PAIR_MAP,
  SECONDARY_HTF_MAP,
  sanitizeBotConfig,
} from './pairs';
import {
  computeSupportResistance,
  evaluateCandleAndVolume,
  evaluateMarketStructure,
} from './structure';
import type {
  ActiveNewsBlackout,
  BacktestResult,
  BacktestTrade,
  BotConfig,
  Candle,
  ChartSignalMarker,
  ConfluenceCheck,
  IndicatorSnapshot,
  NewsEvent,
  SignalAnalysis,
  SignalDirection,
  Timeframe,
  TradePlan,
} from './types';

function getHtfBiasAtTime(
  htfCandles: Candle[],
  htfSnapshots: IndicatorSnapshot[],
  targetTime: number,
): 'BULLISH' | 'BEARISH' | 'NEUTRAL' {
  if (htfCandles.length < 25) {
    return 'NEUTRAL';
  }
  let idx = -1;
  for (let i = htfCandles.length - 1; i >= 0; i -= 1) {
    if (htfCandles[i].time <= targetTime) {
      idx = i;
      break;
    }
  }
  if (idx < 0) {
    idx = Math.max(0, htfCandles.length - 2);
  }
  const snap = htfSnapshots[idx];
  if (!snap || snap.ema50 === null) {
    return 'NEUTRAL';
  }
  if (snap.ema200 !== null) {
    if (snap.close > snap.ema50 && snap.ema50 > snap.ema200) return 'BULLISH';
    if (snap.close < snap.ema50 && snap.ema50 < snap.ema200) return 'BEARISH';
    if (snap.close > snap.ema200 && snap.ema21 !== null && snap.ema21 > snap.ema50) {
      return 'BULLISH';
    }
    if (snap.close < snap.ema200 && snap.ema21 !== null && snap.ema21 < snap.ema50) {
      return 'BEARISH';
    }
    return 'NEUTRAL';
  }
  if (snap.ema21 !== null) {
    if (snap.close > snap.ema50 && snap.ema21 > snap.ema50) return 'BULLISH';
    if (snap.close < snap.ema50 && snap.ema21 < snap.ema50) return 'BEARISH';
  }
  return 'NEUTRAL';
}

function evaluateIndex(
  index: number,
  candles: Candle[],
  snapshots: IndicatorSnapshot[],
  htfCandles: Candle[],
  htfSnapshots: IndicatorSnapshot[],
  secondaryHtfCandles: Candle[],
  secondaryHtfSnapshots: IndicatorSnapshot[],
  config: BotConfig,
  newsBlackout: ActiveNewsBlackout,
) {
  const bar = candles[index];
  const snap = snapshots[index];
  const prev = index > 0 ? snapshots[index - 1] : null;
  const htfTrend = getHtfBiasAtTime(htfCandles, htfSnapshots, bar.time);
  const secondaryHtfTrend =
    secondaryHtfCandles.length > 0
      ? getHtfBiasAtTime(secondaryHtfCandles, secondaryHtfSnapshots, bar.time)
      : htfTrend;

  // 1. Dual Higher-Timeframe Trend Alignment
  let htfDir: SignalDirection = 'WAIT';
  let htfDetail = `HTF1 ${htfTrend} / HTF2 ${secondaryHtfTrend} — conflicting.`;
  if (htfTrend === 'BULLISH' && secondaryHtfTrend !== 'BEARISH') {
    htfDir = 'BUY';
    htfDetail =
      secondaryHtfTrend === 'BULLISH'
        ? 'Both higher timeframes aligned BULLISH.'
        : 'Primary HTF is BULLISH (secondary neutral).';
  } else if (htfTrend === 'BEARISH' && secondaryHtfTrend !== 'BULLISH') {
    htfDir = 'SELL';
    htfDetail =
      secondaryHtfTrend === 'BEARISH'
        ? 'Both higher timeframes aligned BEARISH.'
        : 'Primary HTF is BEARISH (secondary neutral).';
  }
  const htfCheck: ConfluenceCheck = {
    id: 'htf',
    label: 'Dual Higher-Timeframe Trend',
    passed: htfDir !== 'WAIT',
    direction: htfDir,
    detail: htfDetail,
  };

  // 2. Market Structure (HH/HL vs LH/LL / BOS)
  const structure = evaluateMarketStructure(candles, index);
  const structDir: SignalDirection =
    structure.bias === 'BULLISH'
      ? 'BUY'
      : structure.bias === 'BEARISH'
        ? 'SELL'
        : 'WAIT';
  const structCheck: ConfluenceCheck = {
    id: 'structure',
    label: 'Market Structure (BOS / HH-HL)',
    passed: structDir !== 'WAIT',
    direction: structDir,
    detail:
      structure.bias === 'BULLISH'
        ? `Confirmed bullish structure (${structure.label}).`
        : structure.bias === 'BEARISH'
          ? `Confirmed bearish structure (${structure.label}).`
          : `Ranging / mixed swings (${structure.label}) — no clear break.`,
  };

  // 3. Support & Resistance Clearance (avoid buying straight into resistance / selling into support)
  const atr = snap.atr14;
  const srLevels = computeSupportResistance(candles, index, atr);
  const minClearance = atr && atr > 0 ? atr * 0.9 : bar.close * 0.002;
  const distToRes =
    srLevels.nearestResistance !== null ? srLevels.nearestResistance - bar.close : Infinity;
  const distToSup =
    srLevels.nearestSupport !== null ? bar.close - srLevels.nearestSupport : Infinity;
  const nearSupport = srLevels.nearestSupport !== null && distToSup <= minClearance * 1.4;
  const nearResistance = srLevels.nearestResistance !== null && distToRes <= minClearance * 1.4;
  const roomUp = distToRes >= minClearance;
  const roomDown = distToSup >= minClearance;

  let srDir: SignalDirection = 'WAIT';
  let srDetail = 'Price sits between S/R levels with no clean edge.';
  if (nearSupport && roomUp && bar.close >= bar.open) {
    srDir = 'BUY';
    srDetail = 'Bouncing off confirmed support with room toward resistance.';
  } else if (nearResistance && roomDown && bar.close <= bar.open) {
    srDir = 'SELL';
    srDetail = 'Rejecting confirmed resistance with room toward support.';
  } else if (!nearResistance && roomUp && structure.bias === 'BULLISH') {
    srDir = 'BUY';
    srDetail = 'Clear upside headroom to next confirmed resistance zone.';
  } else if (!nearSupport && roomDown && structure.bias === 'BEARISH') {
    srDir = 'SELL';
    srDetail = 'Clear downside headroom to next confirmed support zone.';
  } else if (!roomUp) {
    srDetail = 'Too close beneath resistance — blocking late BUY entry.';
  } else if (!roomDown) {
    srDetail = 'Too close above support — blocking late SELL entry.';
  }
  const srCheck: ConfluenceCheck = {
    id: 'sr',
    label: 'Support / Resistance Zone',
    passed: srDir !== 'WAIT',
    direction: srDir,
    detail: srDetail,
  };

  // 4. EMA 9 / 21 / 50 Structure
  let emaDir: SignalDirection = 'WAIT';
  let emaDetail = 'Moving averages not yet aligned.';
  if (snap.ema9 !== null && snap.ema21 !== null && snap.ema50 !== null) {
    const bullStack = snap.ema9 > snap.ema21 && snap.close > snap.ema21 && snap.ema21 >= snap.ema50;
    const bearStack = snap.ema9 < snap.ema21 && snap.close < snap.ema21 && snap.ema21 <= snap.ema50;
    const freshBull =
      prev !== null &&
      prev.ema9 !== null &&
      prev.ema21 !== null &&
      prev.ema9 <= prev.ema21 &&
      snap.ema9 > snap.ema21;
    const freshBear =
      prev !== null &&
      prev.ema9 !== null &&
      prev.ema21 !== null &&
      prev.ema9 >= prev.ema21 &&
      snap.ema9 < snap.ema21;

    if (bullStack) {
      emaDir = 'BUY';
      emaDetail = freshBull
        ? 'Fresh EMA 9 crossed above EMA 21 with trend.'
        : 'EMA 9 > 21 ≥ 50 bullish stack intact.';
    } else if (bearStack) {
      emaDir = 'SELL';
      emaDetail = freshBear
        ? 'Fresh EMA 9 crossed below EMA 21 with trend.'
        : 'EMA 9 < 21 ≤ 50 bearish stack intact.';
    } else {
      emaDetail = `Mixed stack (${snap.close >= snap.ema50 ? 'above' : 'below'} EMA 50).`;
    }
  }
  const emaCheck: ConfluenceCheck = {
    id: 'ema',
    label: 'EMA 9 / 21 / 50 Alignment',
    passed: emaDir !== 'WAIT',
    direction: emaDir,
    detail: emaDetail,
  };

  // 5. RSI + MACD Momentum Confirmation
  let momDir: SignalDirection = 'WAIT';
  let momDetail = 'Momentum indicators conflicting.';
  const rsi = snap.rsi14;
  const hist = snap.macdHist;
  const prevHist = prev?.macdHist ?? null;

  if (rsi !== null && hist !== null) {
    const histRising = prevHist === null ? hist > 0 : hist >= prevHist;
    const histFalling = prevHist === null ? hist < 0 : hist <= prevHist;
    if (rsi >= 48 && rsi <= 70 && hist > 0 && histRising) {
      momDir = 'BUY';
      momDetail = `RSI ${rsi.toFixed(1)} bullish & MACD histogram rising.`;
    } else if (rsi <= 52 && rsi >= 30 && hist < 0 && histFalling) {
      momDir = 'SELL';
      momDetail = `RSI ${rsi.toFixed(1)} bearish & MACD histogram falling.`;
    } else if (rsi > 70) {
      momDetail = `RSI ${rsi.toFixed(1)} overbought — blocking BUY chasing.`;
    } else if (rsi < 30) {
      momDetail = `RSI ${rsi.toFixed(1)} oversold — blocking SELL chasing.`;
    } else {
      momDetail = `RSI ${rsi.toFixed(1)} · MACD Hist ${hist >= 0 ? '+' : ''}${hist.toPrecision(3)}.`;
    }
  }
  const momCheck: ConfluenceCheck = {
    id: 'momentum',
    label: 'RSI + MACD Momentum',
    passed: momDir !== 'WAIT',
    direction: momDir,
    detail: momDetail,
  };

  // 6. Candlestick Pattern + Relative Volume Confirmation
  const candleConfirm = evaluateCandleAndVolume(candles, index);
  const candleVolCheck: ConfluenceCheck = {
    id: 'candle_vol',
    label: 'Candle & Volume Confirmation',
    passed: candleConfirm.direction !== 'WAIT',
    direction: candleConfirm.direction,
    detail: candleConfirm.detail,
  };

  // 7. Chop (ADX) + Volatility Spike + Economic News Guard
  const adxVal = snap.adx14;
  const adxPassed = adxVal !== null && adxVal >= config.minAdx;
  const barRange = bar.high - bar.low;
  const isSpikeBlocked = atr !== null && atr > 0 && barRange > atr * 2.5;
  let chopNewsDir: SignalDirection = 'WAIT';
  let chopNewsDetail = '';
  const isCurrentBar = index === candles.length - 2;
  const activeNewsBlock = isCurrentBar && newsBlackout.isBlocked;

  if (activeNewsBlock) {
    chopNewsDetail = newsBlackout.reason ?? 'High-impact news blackout active.';
  } else if (isSpikeBlocked) {
    chopNewsDetail = `News/whipsaw spike (${(barRange / (atr ?? 1)).toFixed(1)}× ATR) — standing aside.`;
  } else if (!adxPassed) {
    chopNewsDetail = `Sideways chop (ADX ${adxVal?.toFixed(1) ?? '—'} < ${config.minAdx}).`;
  } else {
    if (snap.plusDi !== null && snap.minusDi !== null) {
      chopNewsDir = snap.plusDi >= snap.minusDi ? 'BUY' : 'SELL';
    }
    chopNewsDetail = `Trending (ADX ${adxVal?.toFixed(1)}), no news spike detected.`;
  }

  const chopNewsCheck: ConfluenceCheck = {
    id: 'chop_news',
    label: `ADX ≥ ${config.minAdx} · News / Spike Guard`,
    passed: !activeNewsBlock && !isSpikeBlocked && adxPassed,
    direction: chopNewsDir,
    detail: chopNewsDetail,
  };

  const checks: ConfluenceCheck[] = [
    htfCheck,
    structCheck,
    srCheck,
    emaCheck,
    momCheck,
    candleVolCheck,
    chopNewsCheck,
  ];
  const buyScore = checks.filter((c) => c.direction === 'BUY').length;
  const sellScore = checks.filter((c) => c.direction === 'SELL').length;

  let direction: SignalDirection = 'WAIT';
  let summary = 'No high-probability setup — waiting for confluence.';

  const htfBlocksBuy = config.requireHtfAlignment && htfDir !== 'BUY';
  const htfBlocksSell = config.requireHtfAlignment && htfDir !== 'SELL';
  const structBlocksBuy =
    config.requireStructureAlignment && structure.bias === 'BEARISH';
  const structBlocksSell =
    config.requireStructureAlignment && structure.bias === 'BULLISH';

  if (activeNewsBlock) {
    summary = `Paused for news safety: ${newsBlackout.reason}`;
  } else if (isSpikeBlocked) {
    summary = `Whipsaw candle spike blocked (${(barRange / (atr ?? 1)).toFixed(1)}× ATR).`;
  } else if (buyScore >= config.minConfluence && buyScore > sellScore) {
    if (!adxPassed) {
      summary = `Bullish (${buyScore}/7), blocked by sideways ADX filter.`;
    } else if (htfBlocksBuy) {
      summary = `Bullish (${buyScore}/7), blocked by higher-timeframe trend filter.`;
    } else if (structBlocksBuy) {
      summary = `Bullish (${buyScore}/7), blocked by bearish market structure (${structure.label}).`;
    } else if (!roomUp) {
      summary = `Bullish (${buyScore}/7), blocked right beneath confirmed resistance.`;
    } else {
      direction = 'BUY';
      summary = `Closed-candle BUY (${buyScore}/7 confluence · ${structure.label} · ${candleConfirm.pattern}).`;
    }
  } else if (sellScore >= config.minConfluence && sellScore > buyScore) {
    if (!adxPassed) {
      summary = `Bearish (${sellScore}/7), blocked by sideways ADX filter.`;
    } else if (htfBlocksSell) {
      summary = `Bearish (${sellScore}/7), blocked by higher-timeframe trend filter.`;
    } else if (structBlocksSell) {
      summary = `Bearish (${sellScore}/7), blocked by bullish market structure (${structure.label}).`;
    } else if (!roomDown) {
      summary = `Bearish (${sellScore}/7), blocked right above confirmed support.`;
    } else {
      direction = 'SELL';
      summary = `Closed-candle SELL (${sellScore}/7 confluence · ${structure.label} · ${candleConfirm.pattern}).`;
    }
  } else if (!adxPassed) {
    summary = `Sideways market (ADX ${adxVal?.toFixed(1) ?? '—'} < ${config.minAdx}) — standing aside.`;
  }

  return {
    direction,
    buyScore,
    sellScore,
    htfTrend,
    secondaryHtfTrend,
    structure,
    srLevels,
    candleConfirm,
    isSpikeBlocked,
    checks,
    summary,
  };
}

export function buildTradePlan(
  symbol: string,
  direction: 'BUY' | 'SELL',
  entry: number,
  atr: number,
  rawConfig: BotConfig,
): TradePlan {
  const config = sanitizeBotConfig(rawConfig);
  const pair = PAIR_MAP.get(symbol);
  const pipSize = pair?.pipSize ?? 0.0001;
  const riskPerUnit = Math.max(atr * config.slAtrMultiplier, entry * 0.0005);

  const stopLoss = direction === 'BUY' ? entry - riskPerUnit : entry + riskPerUnit;
  const tp1 =
    direction === 'BUY'
      ? entry + riskPerUnit * config.tp1R
      : entry - riskPerUnit * config.tp1R;
  const tp2 =
    direction === 'BUY'
      ? entry + riskPerUnit * config.tp2R
      : entry - riskPerUnit * config.tp2R;

  const riskAmountUsd = (config.accountBalance * config.riskPercent) / 100;
  const positionUnits = riskPerUnit > 0 ? riskAmountUsd / riskPerUnit : 0;
  const standardLots =
    pair && pair.market === 'forex' && pair.contractSize > 0
      ? positionUnits / pair.contractSize
      : null;

  return {
    direction,
    entry,
    stopLoss,
    tp1,
    tp2,
    riskPerUnit,
    rewardToTp1: config.tp1R,
    rewardToTp2: config.tp2R,
    riskAmountUsd,
    positionUnits,
    standardLots,
    stopDistancePips: riskPerUnit / pipSize,
  };
}

export function analyzeMarket(
  symbol: string,
  interval: Timeframe,
  candles: Candle[],
  htfCandles: Candle[],
  rawConfig: BotConfig = DEFAULT_BOT_CONFIG,
  secondaryHtfCandles: Candle[] = [],
  newsEvents: NewsEvent[] = [],
): {
  analysis: SignalAnalysis;
  snapshots: IndicatorSnapshot[];
  markers: ChartSignalMarker[];
} {
  const config = sanitizeBotConfig(rawConfig);
  const htfInterval = HTF_MAP[interval];
  const secondaryHtfInterval = SECONDARY_HTF_MAP[interval];
  const snapshots = buildIndicatorSeries(candles);
  const htfSnapshots = buildIndicatorSeries(htfCandles);
  const secondaryHtfSnapshots =
    secondaryHtfCandles.length > 0 ? buildIndicatorSeries(secondaryHtfCandles) : [];

  const newsBlackout = checkNewsBlackout(symbol, newsEvents, config);

  // Strictly use last CLOSED candle (length - 2) for non-repainting signals
  const closedIdx = Math.max(0, candles.length - 2);
  const liveCandle = candles[candles.length - 1];
  const open24BackIdx = Math.max(0, candles.length - 25);
  const changePct =
    candles[open24BackIdx] && candles[open24BackIdx].close > 0
      ? ((liveCandle.close - candles[open24BackIdx].close) / candles[open24BackIdx].close) * 100
      : 0;

  const evalRes = evaluateIndex(
    closedIdx,
    candles,
    snapshots,
    htfCandles,
    htfSnapshots,
    secondaryHtfCandles,
    secondaryHtfSnapshots,
    config,
    newsBlackout,
  );
  const snap = snapshots[closedIdx];
  const atr = snap.atr14 ?? Math.max(liveCandle.high - liveCandle.low, liveCandle.close * 0.005);

  const tradePlan =
    evalRes.direction === 'BUY' || evalRes.direction === 'SELL'
      ? buildTradePlan(symbol, evalRes.direction, liveCandle.close, atr, config)
      : null;

  // Historical non-repainting signal markers (transition into BUY/SELL)
  const markers: ChartSignalMarker[] = [];
  const noHistoricalNews: ActiveNewsBlackout = {
    isBlocked: false,
    reason: null,
    event: null,
    minutesDelta: null,
  };
  let prevDir: SignalDirection = 'WAIT';
  const warmup = Math.min(55, Math.floor(candles.length / 4));
  for (let i = warmup; i <= closedIdx; i += 1) {
    const r = evaluateIndex(
      i,
      candles,
      snapshots,
      htfCandles,
      htfSnapshots,
      secondaryHtfCandles,
      secondaryHtfSnapshots,
      config,
      i === closedIdx ? newsBlackout : noHistoricalNews,
    );
    if ((r.direction === 'BUY' || r.direction === 'SELL') && r.direction !== prevDir) {
      markers.push({
        time: candles[i].time,
        direction: r.direction,
        price: candles[i].close,
        score: r.direction === 'BUY' ? r.buyScore : r.sellScore,
      });
    }
    prevDir = r.direction;
  }

  const analysis: SignalAnalysis = {
    symbol,
    interval,
    htfInterval,
    secondaryHtfInterval,
    direction: evalRes.direction,
    score:
      evalRes.direction === 'BUY'
        ? evalRes.buyScore
        : evalRes.direction === 'SELL'
          ? evalRes.sellScore
          : Math.max(evalRes.buyScore, evalRes.sellScore),
    maxScore: 7,
    buyScore: evalRes.buyScore,
    sellScore: evalRes.sellScore,
    htfTrend: evalRes.htfTrend,
    secondaryHtfTrend: evalRes.secondaryHtfTrend,
    structure: evalRes.structure,
    srLevels: evalRes.srLevels,
    candleConfirm: evalRes.candleConfirm,
    newsBlackout,
    isSpikeBlocked: evalRes.isSpikeBlocked,
    evaluatedTime: candles[closedIdx].time,
    currentPrice: liveCandle.close,
    changePct,
    snapshot: snap,
    checks: evalRes.checks,
    summary: evalRes.summary,
    tradePlan,
    isNonRepainting: true,
  };

  return {analysis, snapshots, markers};
}

export function runBacktest(
  symbol: string,
  interval: Timeframe,
  candles: Candle[],
  htfCandles: Candle[],
  rawConfig: BotConfig,
  secondaryHtfCandles: Candle[] = [],
): BacktestResult {
  const config = sanitizeBotConfig(rawConfig);
  const snapshots = buildIndicatorSeries(candles);
  const htfSnapshots = buildIndicatorSeries(htfCandles);
  const secondaryHtfSnapshots =
    secondaryHtfCandles.length > 0 ? buildIndicatorSeries(secondaryHtfCandles) : [];
  const noNews: ActiveNewsBlackout = {
    isBlocked: false,
    reason: null,
    event: null,
    minutesDelta: null,
  };

  const startingEquity = Math.max(100, config.accountBalance);
  let equity = startingEquity;
  let peakEquity = startingEquity;
  let maxDrawdownPct = 0;

  const trades: BacktestTrade[] = [];
  const equityCurve: {time: number; value: number}[] = [];

  const warmup = Math.min(55, Math.max(30, Math.floor(candles.length * 0.2)));
  const lastClosedIdx = candles.length - 2;

  let active: {
    direction: 'BUY' | 'SELL';
    entryTime: number;
    entryPrice: number;
    stopLoss: number;
    tp1: number;
    tp2: number;
    tp1Hit: boolean;
    riskPerUnit: number;
    riskAmountUsd: number;
    score: number;
  } | null = null;

  let prevSignalDir: SignalDirection = 'WAIT';

  if (candles.length > warmup) {
    equityCurve.push({time: candles[warmup].time, value: equity});
  }

  for (let i = warmup; i <= lastClosedIdx; i += 1) {
    const bar = candles[i];

    if (active) {
      let exitPrice: number | null = null;
      let outcome: BacktestTrade['outcome'] | null = null;
      let rMultiple = 0;

      if (active.direction === 'BUY') {
        if (bar.low <= active.stopLoss) {
          exitPrice = active.stopLoss;
          outcome = active.tp1Hit ? 'TP1' : 'SL';
          rMultiple = active.tp1Hit ? 0.5 * config.tp1R : -1;
        } else if (bar.high >= active.tp2) {
          exitPrice = active.tp2;
          outcome = 'TP2';
          rMultiple = 0.5 * config.tp1R + 0.5 * config.tp2R;
        } else if (!active.tp1Hit && bar.high >= active.tp1) {
          active.tp1Hit = true;
          active.stopLoss = active.entryPrice;
        }
      } else {
        if (bar.high >= active.stopLoss) {
          exitPrice = active.stopLoss;
          outcome = active.tp1Hit ? 'TP1' : 'SL';
          rMultiple = active.tp1Hit ? 0.5 * config.tp1R : -1;
        } else if (bar.low <= active.tp2) {
          exitPrice = active.tp2;
          outcome = 'TP2';
          rMultiple = 0.5 * config.tp1R + 0.5 * config.tp2R;
        } else if (!active.tp1Hit && bar.low <= active.tp1) {
          active.tp1Hit = true;
          active.stopLoss = active.entryPrice;
        }
      }

      if (outcome && exitPrice !== null) {
        const pnlUsd = active.riskAmountUsd * rMultiple;
        equity += pnlUsd;
        if (equity > peakEquity) peakEquity = equity;
        const dd = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
        if (dd > maxDrawdownPct) maxDrawdownPct = dd;

        trades.push({
          id: `${symbol}-${active.entryTime}`,
          direction: active.direction,
          entryTime: active.entryTime,
          exitTime: bar.time,
          entryPrice: active.entryPrice,
          exitPrice,
          stopLoss: active.stopLoss,
          tp1: active.tp1,
          tp2: active.tp2,
          outcome,
          pnlUsd,
          rMultiple,
          score: active.score,
          equityAfter: equity,
        });
        equityCurve.push({time: bar.time, value: Number(equity.toFixed(2))});
        active = null;
      }
    }

    const evalRes = evaluateIndex(
      i,
      candles,
      snapshots,
      htfCandles,
      htfSnapshots,
      secondaryHtfCandles,
      secondaryHtfSnapshots,
      config,
      noNews,
    );
    if (
      !active &&
      i + 1 <= lastClosedIdx &&
      (evalRes.direction === 'BUY' || evalRes.direction === 'SELL') &&
      evalRes.direction !== prevSignalDir
    ) {
      const nextBar = candles[i + 1];
      const atr = snapshots[i].atr14;
      if (atr !== null && atr > 0) {
        const riskPerUnit = Math.max(atr * config.slAtrMultiplier, nextBar.open * 0.0005);
        const stopLoss =
          evalRes.direction === 'BUY'
            ? nextBar.open - riskPerUnit
            : nextBar.open + riskPerUnit;
        const tp1 =
          evalRes.direction === 'BUY'
            ? nextBar.open + riskPerUnit * config.tp1R
            : nextBar.open - riskPerUnit * config.tp1R;
        const tp2 =
          evalRes.direction === 'BUY'
            ? nextBar.open + riskPerUnit * config.tp2R
            : nextBar.open - riskPerUnit * config.tp2R;

        active = {
          direction: evalRes.direction,
          entryTime: nextBar.time,
          entryPrice: nextBar.open,
          stopLoss,
          tp1,
          tp2,
          tp1Hit: false,
          riskPerUnit,
          riskAmountUsd: (equity * config.riskPercent) / 100,
          score: evalRes.direction === 'BUY' ? evalRes.buyScore : evalRes.sellScore,
        };
      }
    }

    prevSignalDir = evalRes.direction;
  }

  if (active && lastClosedIdx >= 0) {
    const finalBar = candles[lastClosedIdx];
    const diff =
      active.direction === 'BUY'
        ? finalBar.close - active.entryPrice
        : active.entryPrice - finalBar.close;
    const rawR = active.riskPerUnit > 0 ? diff / active.riskPerUnit : 0;
    const rMultiple = active.tp1Hit ? 0.5 * config.tp1R + 0.5 * rawR : rawR;
    const pnlUsd = active.riskAmountUsd * rMultiple;
    equity += pnlUsd;
    if (equity > peakEquity) peakEquity = equity;
    const dd = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;

    trades.push({
      id: `${symbol}-${active.entryTime}-eod`,
      direction: active.direction,
      entryTime: active.entryTime,
      exitTime: finalBar.time,
      entryPrice: active.entryPrice,
      exitPrice: finalBar.close,
      stopLoss: active.stopLoss,
      tp1: active.tp1,
      tp2: active.tp2,
      outcome: 'EOD',
      pnlUsd,
      rMultiple,
      score: active.score,
      equityAfter: equity,
    });
    equityCurve.push({time: finalBar.time, value: Number(equity.toFixed(2))});
  }

  const wins = trades.filter((t) => t.pnlUsd > 0);
  const losses = trades.filter((t) => t.pnlUsd <= 0);
  const grossWin = wins.reduce((acc, t) => acc + t.pnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((acc, t) => acc + t.pnlUsd, 0));
  const avgWinR =
    wins.length > 0 ? wins.reduce((acc, t) => acc + t.rMultiple, 0) / wins.length : 0;
  const avgLossR =
    losses.length > 0 ? losses.reduce((acc, t) => acc + t.rMultiple, 0) / losses.length : 0;
  const totalR = trades.reduce((acc, t) => acc + t.rMultiple, 0);

  return {
    symbol,
    interval,
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: trades.length > 0 ? (wins.length / trades.length) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99.9 : 0,
    expectancyR: trades.length > 0 ? totalR / trades.length : 0,
    netProfitUsd: equity - startingEquity,
    netReturnPct: startingEquity > 0 ? ((equity - startingEquity) / startingEquity) * 100 : 0,
    maxDrawdownPct,
    averageWinR: avgWinR,
    averageLossR: avgLossR,
    endingEquity: equity,
    equityCurve,
    trades: trades.slice().reverse(),
    candlesTested: Math.max(0, lastClosedIdx - warmup + 1),
  };
}
