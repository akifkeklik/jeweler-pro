/**
 * Presentation of market state on the price screens: whether prices are
 * live, the market is closed (an expected state, e.g. at the weekend) or
 * data is missing (a fault). Pure functions, so the rules are unit-tested.
 */
import { t, time, weekday } from '@/i18n';
import type { MarketQuote, MarketSession, ProviderStatus } from './marketPriceService';

export type StatusTone = 'live' | 'stale' | 'closed' | 'down';

export interface MarketStatus {
  tone: StatusTone;
  label: string;
  detail: string;
}

export const isMarketOpen = (session: MarketSession | null | undefined): boolean => !session || session.state === 'open';

/** Current quotes, plus the last close of instruments that have none (display only). */
export function withClosingQuotes(current: MarketQuote[], closing: MarketQuote[]): MarketQuote[] {
  const present = new Set(current.map((q) => q.symbol));
  return [...current, ...closing.filter((q) => !present.has(q.symbol))];
}

export const countLive = (quotes: MarketQuote[]): number => quotes.filter((q) => !q.isStale && q.priceType === 'live').length;

/** "Pazartesi 00:00" style opening time. */
export function formatOpening(value: string | null | undefined): string {
  return value ? `${weekday(value)} ${time(value)}` : '—';
}

export function marketStatus(input: {
  session: MarketSession | null;
  liveCount: number;
  hasAnyData: boolean;
  isStale: boolean;
  updatedText: string;
}): MarketStatus {
  const { session, liveCount, hasAnyData, isStale, updatedText } = input;
  if (session && !isMarketOpen(session)) {
    let label = t('market.marketClosed');
    if (session.state === 'partial') label = session.reason === 'holiday' ? t('market.marketHoliday') : t('market.marketPartial');
    const detail = session.reopensAt ? t('market.reopensAt', { time: formatOpening(session.reopensAt) }) : updatedText;
    return { tone: 'closed', label, detail };
  }
  if (!liveCount) return { tone: 'down', label: hasAnyData ? t('market.staleData') : t('market.noData'), detail: updatedText };
  if (isStale) return { tone: 'stale', label: t('market.staleData'), detail: updatedText };
  return { tone: 'live', label: t('market.liveMarket'), detail: updatedText };
}

/** Identifies one closure, so a dismissed notice comes back at the next one. */
export function noticeKey(session: MarketSession | null): string {
  return session && !isMarketOpen(session) ? `${session.state}:${session.closedSince || ''}` : '';
}

/** Informational notice while a market is closed ('' when open). */
export function marketNotice(session: MarketSession | null): string {
  if (!session || isMarketOpen(session)) return '';
  if (session.reason === 'holiday') return t('market.notice.holiday');
  if (session.state === 'partial') return t('market.notice.saturday');
  return t('market.notice.weekend', { time: formatOpening(session.reopensAt) });
}

/** Status badge of a quote row. */
export function quoteBadge(quote: MarketQuote): { cls: string; label: string } {
  if (quote.freshness === 'closing' || quote.marketClosed) return { cls: 'jp-badge-neutral', label: t('market.closing') };
  if (quote.lastClose) return { cls: 'jp-badge-warning', label: t('market.lastKnown') };
  if (quote.freshness === 'official') return { cls: 'jp-badge-info', label: t('market.official') };
  if (quote.isStale) return { cls: 'jp-badge-warning', label: t('market.cached') };
  if (quote.priceType === 'live') return { cls: 'jp-badge-success', label: t('market.live') };
  return { cls: 'jp-badge-info', label: t('market.reference') };
}

/** Dot colour of a provider: a closed market is a warning, an unconfigured feed is muted. */
export function providerDot(status: ProviderStatus['status']): 'ok' | 'warn' | 'off' | 'err' {
  if (status === 'ok') return 'ok';
  if (status === 'stale' || status === 'closed') return 'warn';
  if (status === 'unconfigured') return 'off';
  return 'err';
}
