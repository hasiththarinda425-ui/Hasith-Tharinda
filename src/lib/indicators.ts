import type {Candle, IndicatorSnapshot} from './types';

export function computeEMA(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period || period <= 0) {
    return result;
  }

  let sum = 0;
  for (let i = 0; i < period; i += 1) {
    sum += values[i];
  }
  const k = 2 / (period + 1);
  let prev = sum / period;
  result[period - 1] = prev;

  for (let i = period; i < values.length; i += 1) {
    prev = (values[i] - prev) * k + prev;
    result[i] = prev;
  }
  return result;
}

export function computeRSI(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length <= period) {
    return result;
  }

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) {
      gainSum += diff;
    } else {
      lossSum += Math.abs(diff);
    }
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i += 1) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

export function computeMACD(
  closes: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
): {
  macd: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
} {
  const emaFast = computeEMA(closes, fastPeriod);
  const emaSlow = computeEMA(closes, slowPeriod);
  const macd: (number | null)[] = new Array(closes.length).fill(null);
  const validMacd: number[] = [];
  const validIndices: number[] = [];

  for (let i = 0; i < closes.length; i += 1) {
    const f = emaFast[i];
    const s = emaSlow[i];
    if (f !== null && s !== null) {
      const val = f - s;
      macd[i] = val;
      validMacd.push(val);
      validIndices.push(i);
    }
  }

  const signalRaw = computeEMA(validMacd, signalPeriod);
  const signal: (number | null)[] = new Array(closes.length).fill(null);
  const histogram: (number | null)[] = new Array(closes.length).fill(null);

  for (let i = 0; i < validIndices.length; i += 1) {
    const idx = validIndices[i];
    const sig = signalRaw[i];
    const m = macd[idx];
    if (sig !== null && m !== null) {
      signal[idx] = sig;
      histogram[idx] = m - sig;
    }
  }

  return {macd, signal, histogram};
}

export function computeATR(candles: Candle[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) {
    return result;
  }

  const tr: number[] = new Array(candles.length).fill(0);
  for (let i = 1; i < candles.length; i += 1) {
    const high = candles[i].high;
    const low = candles[i].low;
    const prevClose = candles[i - 1].close;
    tr[i] = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
  }

  let sum = 0;
  for (let i = 1; i <= period; i += 1) {
    sum += tr[i];
  }
  let prevAtr = sum / period;
  result[period] = prevAtr;

  for (let i = period + 1; i < candles.length; i += 1) {
    prevAtr = (prevAtr * (period - 1) + tr[i]) / period;
    result[i] = prevAtr;
  }

  return result;
}

export function computeADX(
  candles: Candle[],
  period = 14,
): {
  adx: (number | null)[];
  plusDi: (number | null)[];
  minusDi: (number | null)[];
} {
  const len = candles.length;
  const adx: (number | null)[] = new Array(len).fill(null);
  const plusDi: (number | null)[] = new Array(len).fill(null);
  const minusDi: (number | null)[] = new Array(len).fill(null);

  if (len <= period * 2) {
    return {adx, plusDi, minusDi};
  }

  const tr: number[] = new Array(len).fill(0);
  const plusDm: number[] = new Array(len).fill(0);
  const minusDm: number[] = new Array(len).fill(0);

  for (let i = 1; i < len; i += 1) {
    const upMove = candles[i].high - candles[i - 1].high;
    const downMove = candles[i - 1].low - candles[i].low;
    plusDm[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDm[i] = downMove > upMove && downMove > 0 ? downMove : 0;
    tr[i] = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close),
    );
  }

  let smoothTr = 0;
  let smoothPlusDm = 0;
  let smoothMinusDm = 0;
  for (let i = 1; i <= period; i += 1) {
    smoothTr += tr[i];
    smoothPlusDm += plusDm[i];
    smoothMinusDm += minusDm[i];
  }

  const dxValues: number[] = new Array(len).fill(0);

  for (let i = period; i < len; i += 1) {
    if (i > period) {
      smoothTr = smoothTr - smoothTr / period + tr[i];
      smoothPlusDm = smoothPlusDm - smoothPlusDm / period + plusDm[i];
      smoothMinusDm = smoothMinusDm - smoothMinusDm / period + minusDm[i];
    }

    const pDi = smoothTr > 0 ? (100 * smoothPlusDm) / smoothTr : 0;
    const mDi = smoothTr > 0 ? (100 * smoothMinusDm) / smoothTr : 0;
    plusDi[i] = pDi;
    minusDi[i] = mDi;

    const diSum = pDi + mDi;
    dxValues[i] = diSum > 0 ? (100 * Math.abs(pDi - mDi)) / diSum : 0;
  }

  const startIdx = period * 2 - 1;
  let dxSum = 0;
  for (let i = period; i <= startIdx; i += 1) {
    dxSum += dxValues[i];
  }
  let prevAdx = dxSum / period;
  adx[startIdx] = prevAdx;

  for (let i = startIdx + 1; i < len; i += 1) {
    prevAdx = (prevAdx * (period - 1) + dxValues[i]) / period;
    adx[i] = prevAdx;
  }

  return {adx, plusDi, minusDi};
}

export function buildIndicatorSeries(candles: Candle[]): IndicatorSnapshot[] {
  const closes = candles.map((c) => c.close);
  const ema9 = computeEMA(closes, 9);
  const ema21 = computeEMA(closes, 21);
  const ema50 = computeEMA(closes, 50);
  const ema200 = computeEMA(closes, 200);
  const rsi14 = computeRSI(closes, 14);
  const {macd, signal: macdSignal, histogram: macdHist} = computeMACD(closes, 12, 26, 9);
  const atr14 = computeATR(candles, 14);
  const {adx: adx14, plusDi, minusDi} = computeADX(candles, 14);

  return candles.map((c, i) => ({
    time: c.time,
    close: c.close,
    ema9: ema9[i],
    ema21: ema21[i],
    ema50: ema50[i],
    ema200: ema200[i],
    rsi14: rsi14[i],
    macd: macd[i],
    macdSignal: macdSignal[i],
    macdHist: macdHist[i],
    atr14: atr14[i],
    adx14: adx14[i],
    plusDi: plusDi[i],
    minusDi: minusDi[i],
  }));
}
