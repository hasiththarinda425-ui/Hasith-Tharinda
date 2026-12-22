import {PAIR_MAP} from './pairs';
import type {ActiveNewsBlackout, BotConfig, NewsEvent} from './types';

export function checkNewsBlackout(
  symbol: string,
  events: NewsEvent[],
  config: BotConfig,
  nowSec = Math.floor(Date.now() / 1000),
): ActiveNewsBlackout {
  if (config.manualNewsPause) {
    return {
      isBlocked: true,
      reason: 'Manual News Pause enabled — entries blocked.',
      event: null,
      minutesDelta: null,
    };
  }

  if (!config.newsFilterEnabled || events.length === 0) {
    return {isBlocked: false, reason: null, event: null, minutesDelta: null};
  }

  const pair = PAIR_MAP.get(symbol);
  const currencies = new Set(pair?.newsCurrencies ?? ['USD']);
  const bufferSec = Math.max(15, config.newsBufferMinutes) * 60;

  let closest: {event: NewsEvent; absDiff: number; minutesDelta: number} | null = null;

  for (const ev of events) {
    if (ev.impact !== 'High') continue;
    if (!currencies.has(ev.currency.toUpperCase())) continue;
    const diff = nowSec - ev.timestamp; // negative = upcoming, positive = passed
    const absDiff = Math.abs(diff);
    if (absDiff <= bufferSec) {
      if (!closest || absDiff < closest.absDiff) {
        closest = {event: ev, absDiff, minutesDelta: Math.round(diff / 60)};
      }
    }
  }

  if (!closest) {
    return {isBlocked: false, reason: null, event: null, minutesDelta: null};
  }

  const timingText =
    closest.minutesDelta < 0
      ? `in ${Math.abs(closest.minutesDelta)}m`
      : closest.minutesDelta === 0
        ? 'now'
        : `${closest.minutesDelta}m ago`;

  return {
    isBlocked: true,
    reason: `High-impact ${closest.event.currency} news (${closest.event.title}, ${timingText})`,
    event: closest.event,
    minutesDelta: closest.minutesDelta,
  };
}

export function getRelevantUpcomingNews(
  symbol: string | null,
  events: NewsEvent[],
  nowSec = Math.floor(Date.now() / 1000),
  limit = 6,
): NewsEvent[] {
  const pair = symbol ? PAIR_MAP.get(symbol) : null;
  const currencies = pair ? new Set(pair.newsCurrencies) : null;
  return events
    .filter((ev) => {
      if (ev.impact !== 'High') return false;
      if (ev.timestamp < nowSec - 3600) return false;
      if (currencies && !currencies.has(ev.currency.toUpperCase())) return false;
      return true;
    })
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(0, limit);
}
