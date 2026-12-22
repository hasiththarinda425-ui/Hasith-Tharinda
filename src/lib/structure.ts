import type {
  Candle,
  CandlestickConfirmation,
  MarketStructureResult,
  SupportResistanceLevels,
  SwingPoint,
} from './types';

/**
 * Finds confirmed non-repainting swing highs and lows strictly up to `endIdx`.
 * A pivot at index `i` is only confirmed once `rightBars` closed candles exist after it.
 */
export function findConfirmedSwings(
  candles: Candle[],
  endIdx: number,
  leftBars = 3,
  rightBars = 3,
): SwingPoint[] {
  const swings: SwingPoint[] = [];
  const maxPivot = Math.min(candles.length - 1 - rightBars, endIdx - rightBars);
  if (maxPivot < leftBars) {
    return swings;
  }

  for (let i = leftBars; i <= maxPivot; i += 1) {
    const high = candles[i].high;
    const low = candles[i].low;
    let isSwingHigh = true;
    let isSwingLow = true;

    for (let j = i - leftBars; j <= i + rightBars; j += 1) {
      if (j === i) continue;
      if (candles[j].high >= high) isSwingHigh = false;
      if (candles[j].low <= low) isSwingLow = false;
      if (!isSwingHigh && !isSwingLow) break;
    }

    if (isSwingHigh) {
      swings.push({index: i, time: candles[i].time, price: high, type: 'HIGH'});
    }
    if (isSwingLow) {
      swings.push({index: i, time: candles[i].time, price: low, type: 'LOW'});
    }
  }

  return swings;
}

/**
 * Clusters confirmed swing levels into clean Support & Resistance zones around current price.
 */
export function computeSupportResistance(
  candles: Candle[],
  endIdx: number,
  atr: number | null,
): SupportResistanceLevels {
  const swings = findConfirmedSwings(candles, endIdx, 3, 3);
  const currentClose = candles[endIdx]?.close ?? 0;
  const clusterTol = atr && atr > 0 ? atr * 0.6 : currentClose * 0.0025;

  const rawLevels = swings.slice(-40).map((s) => s.price);
  const clusters: {sum: number; count: number; avg: number}[] = [];

  for (const level of rawLevels) {
    const match = clusters.find((c) => Math.abs(c.avg - level) <= clusterTol);
    if (match) {
      match.sum += level;
      match.count += 1;
      match.avg = match.sum / match.count;
    } else {
      clusters.push({sum: level, count: 1, avg: level});
    }
  }

  const levels = clusters
    .map((c) => c.avg)
    .sort((a, b) => a - b);

  const supports = levels.filter((lvl) => lvl <= currentClose * 1.0005).slice(-3).reverse();
  const resistances = levels.filter((lvl) => lvl >= currentClose * 0.9995).slice(0, 3);

  return {
    nearestSupport: supports[0] ?? null,
    nearestResistance: resistances[0] ?? null,
    supports,
    resistances,
  };
}

/**
 * Evaluates Market Structure (HH/HL vs LH/LL and recent Break of Structure)
 * strictly from closed candles up to `endIdx`.
 */
export function evaluateMarketStructure(
  candles: Candle[],
  endIdx: number,
): MarketStructureResult {
  const swings = findConfirmedSwings(candles, endIdx, 3, 3);
  const highs = swings.filter((s) => s.type === 'HIGH');
  const lows = swings.filter((s) => s.type === 'LOW');

  const lastHigh = highs[highs.length - 1]?.price ?? null;
  const prevHigh = highs[highs.length - 2]?.price ?? null;
  const lastLow = lows[lows.length - 1]?.price ?? null;
  const prevLow = lows[lows.length - 2]?.price ?? null;
  const close = candles[endIdx]?.close ?? 0;

  if (lastHigh === null || prevHigh === null || lastLow === null || prevLow === null) {
    return {
      bias: 'RANGING',
      label: 'Developing',
      lastSwingHigh: lastHigh,
      prevSwingHigh: prevHigh,
      lastSwingLow: lastLow,
      prevSwingLow: prevLow,
    };
  }

  // Confirmed Break of Structure (BOS)
  if (close > lastHigh && lastLow >= prevLow) {
    return {
      bias: 'BULLISH',
      label: 'Bullish BOS',
      lastSwingHigh: lastHigh,
      prevSwingHigh: prevHigh,
      lastSwingLow: lastLow,
      prevSwingLow: prevLow,
    };
  }
  if (close < lastLow && lastHigh <= prevHigh) {
    return {
      bias: 'BEARISH',
      label: 'Bearish BOS',
      lastSwingHigh: lastHigh,
      prevSwingHigh: prevHigh,
      lastSwingLow: lastLow,
      prevSwingLow: prevLow,
    };
  }

  // Classic swing sequence
  if (lastHigh > prevHigh && lastLow > prevLow) {
    return {
      bias: 'BULLISH',
      label: 'HH + HL',
      lastSwingHigh: lastHigh,
      prevSwingHigh: prevHigh,
      lastSwingLow: lastLow,
      prevSwingLow: prevLow,
    };
  }
  if (lastHigh < prevHigh && lastLow < prevLow) {
    return {
      bias: 'BEARISH',
      label: 'LH + LL',
      lastSwingHigh: lastHigh,
      prevSwingHigh: prevHigh,
      lastSwingLow: lastLow,
      prevSwingLow: prevLow,
    };
  }

  if (close > lastHigh) {
    return {
      bias: 'BULLISH',
      label: 'BOS High',
      lastSwingHigh: lastHigh,
      prevSwingHigh: prevHigh,
      lastSwingLow: lastLow,
      prevSwingLow: prevLow,
    };
  }
  if (close < lastLow) {
    return {
      bias: 'BEARISH',
      label: 'BOS Low',
      lastSwingHigh: lastHigh,
      prevSwingHigh: prevHigh,
      lastSwingLow: lastLow,
      prevSwingLow: prevLow,
    };
  }

  return {
    bias: 'RANGING',
    label: 'Mixed',
    lastSwingHigh: lastHigh,
    prevSwingHigh: prevHigh,
    lastSwingLow: lastLow,
    prevSwingLow: prevLow,
  };
}

/**
 * Evaluates closed-candle candlestick confirmation + relative volume confirmation.
 * Gracefully handles Forex feeds that omit tick volume (all-zero volume).
 */
export function evaluateCandleAndVolume(
  candles: Candle[],
  endIdx: number,
): CandlestickConfirmation {
  if (endIdx < 2) {
    return {
      direction: 'WAIT',
      pattern: 'None',
      volumeRatio: null,
      hasRealVolume: false,
      detail: 'Insufficient candles for price-action check.',
    };
  }

  const bar = candles[endIdx];
  const prev = candles[endIdx - 1];
  const range = Math.max(bar.high - bar.low, bar.close * 0.00001);
  const body = Math.abs(bar.close - bar.open);
  const bodyRatio = body / range;
  const upperWick = bar.high - Math.max(bar.open, bar.close);
  const lowerWick = Math.min(bar.open, bar.close) - bar.low;
  const isBull = bar.close > bar.open;
  const isBear = bar.close < bar.open;

  // Volume SMA(20)
  const volStart = Math.max(0, endIdx - 20);
  let volSum = 0;
  let volCount = 0;
  for (let i = volStart; i < endIdx; i += 1) {
    if (candles[i].volume > 0) {
      volSum += candles[i].volume;
      volCount += 1;
    }
  }
  const hasRealVolume = volCount >= 5 && bar.volume > 0;
  const volumeAvg = hasRealVolume ? volSum / volCount : null;
  const volumeRatio = volumeAvg && volumeAvg > 0 ? bar.volume / volumeAvg : null;
  const volumeConfirmed = !hasRealVolume || (volumeRatio !== null && volumeRatio >= 1.0);

  // Bullish Engulfing
  if (
    isBull &&
    prev.close < prev.open &&
    bar.close >= prev.open &&
    bar.open <= prev.close &&
    bodyRatio >= 0.45
  ) {
    return {
      direction: volumeConfirmed ? 'BUY' : 'WAIT',
      pattern: 'Bullish Engulfing',
      volumeRatio,
      hasRealVolume,
      detail: volumeConfirmed
        ? `Bullish Engulfing${volumeRatio ? ` with ${volumeRatio.toFixed(2)}× volume` : ''}.`
        : `Bullish Engulfing lacks volume (${volumeRatio?.toFixed(2)}× avg).`,
    };
  }

  // Bearish Engulfing
  if (
    isBear &&
    prev.close > prev.open &&
    bar.close <= prev.open &&
    bar.open >= prev.close &&
    bodyRatio >= 0.45
  ) {
    return {
      direction: volumeConfirmed ? 'SELL' : 'WAIT',
      pattern: 'Bearish Engulfing',
      volumeRatio,
      hasRealVolume,
      detail: volumeConfirmed
        ? `Bearish Engulfing${volumeRatio ? ` with ${volumeRatio.toFixed(2)}× volume` : ''}.`
        : `Bearish Engulfing lacks volume (${volumeRatio?.toFixed(2)}× avg).`,
    };
  }

  // Bullish Pin Bar / Hammer rejection
  if (lowerWick >= range * 0.55 && upperWick <= range * 0.25 && bar.close >= bar.low + range * 0.6) {
    return {
      direction: volumeConfirmed ? 'BUY' : 'WAIT',
      pattern: 'Bullish Pin Bar',
      volumeRatio,
      hasRealVolume,
      detail: volumeConfirmed
        ? `Lower-wick rejection (Hammer)${volumeRatio ? ` · ${volumeRatio.toFixed(2)}× vol` : ''}.`
        : `Hammer wick lacks volume confirmation (${volumeRatio?.toFixed(2)}× avg).`,
    };
  }

  // Bearish Pin Bar / Shooting Star rejection
  if (upperWick >= range * 0.55 && lowerWick <= range * 0.25 && bar.close <= bar.low + range * 0.4) {
    return {
      direction: volumeConfirmed ? 'SELL' : 'WAIT',
      pattern: 'Bearish Pin Bar',
      volumeRatio,
      hasRealVolume,
      detail: volumeConfirmed
        ? `Upper-wick rejection (Shooting Star)${volumeRatio ? ` · ${volumeRatio.toFixed(2)}× vol` : ''}.`
        : `Shooting Star lacks volume confirmation (${volumeRatio?.toFixed(2)}× avg).`,
    };
  }

  // Strong momentum candle close
  const closePos = (bar.close - bar.low) / range;
  if (isBull && bodyRatio >= 0.55 && closePos >= 0.7) {
    return {
      direction: volumeConfirmed ? 'BUY' : 'WAIT',
      pattern: 'Bullish Impulse',
      volumeRatio,
      hasRealVolume,
      detail: volumeConfirmed
        ? `Strong bullish close (${Math.round(bodyRatio * 100)}% body)${volumeRatio ? ` · ${volumeRatio.toFixed(2)}× vol` : ''}.`
        : `Bullish close lacks volume (${volumeRatio?.toFixed(2)}× avg).`,
    };
  }
  if (isBear && bodyRatio >= 0.55 && closePos <= 0.3) {
    return {
      direction: volumeConfirmed ? 'SELL' : 'WAIT',
      pattern: 'Bearish Impulse',
      volumeRatio,
      hasRealVolume,
      detail: volumeConfirmed
        ? `Strong bearish close (${Math.round(bodyRatio * 100)}% body)${volumeRatio ? ` · ${volumeRatio.toFixed(2)}× vol` : ''}.`
        : `Bearish close lacks volume (${volumeRatio?.toFixed(2)}× avg).`,
    };
  }

  return {
    direction: 'WAIT',
    pattern: 'Indecision',
    volumeRatio,
    hasRealVolume,
    detail: `Small body (${Math.round(bodyRatio * 100)}% of range)${volumeRatio ? ` · ${volumeRatio.toFixed(2)}× vol` : ''} — waiting for confirmation candle.`,
  };
}
