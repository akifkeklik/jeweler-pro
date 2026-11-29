import { describe, expect, it, vi, beforeEach } from 'vitest';
import apiService from '@/services/api';
import marketPriceService, { type MarketQuote, type MarketSession } from '@/services/marketPriceService';
import {
  countLive, marketNotice, marketStatus, noticeKey, providerDot, quoteBadge, withClosingQuotes,
} from '@/services/marketSessionView';

const quote = (over: Partial<MarketQuote>): MarketQuote => ({
  symbol: 'HAS_ALTIN', type: 'Has Altın', asset: 'gold', buy: 6500, sell: 6550, bid: 6500, ask: 6550,
  currency: 'TRY', source: 'genelpara', status: 'live', isStale: false, priceType: 'live', ...over,
});

const group = (open: boolean) => ({ open, closedSince: open ? null : '2026-11-27T21:00:00.000Z', reopensAt: open ? null : '2026-11-29T21:00:00.000Z' });

const SUNDAY: MarketSession = {
  state: 'closed', reason: 'weekend', closedSince: '2026-11-27T21:00:00.000Z', reopensAt: '2026-11-29T21:00:00.000Z',
  global: group(false), physical: group(false),
};
const SATURDAY: MarketSession = { ...SUNDAY, state: 'partial', physical: group(true) };
const HOLIDAY: MarketSession = { ...SUNDAY, state: 'partial', reason: 'holiday', global: group(true) };
const OPEN: MarketSession = { state: 'open', reason: null, closedSince: null, reopensAt: null, global: group(true), physical: group(true) };

describe('market session presentation', () => {
  it('closed market is an expected state, not an error', () => {
    const status = marketStatus({ session: SUNDAY, liveCount: 0, hasAnyData: true, isStale: true, updatedText: 'x' });
    expect(status.tone).toBe('closed');
    expect(status.label).toBe('Piyasa kapalı');
    expect(status.detail).toMatch(/^Açılış: /);
  });

  it('Saturday and holidays are partial closures with their own labels', () => {
    expect(marketStatus({ session: SATURDAY, liveCount: 3, hasAnyData: true, isStale: false, updatedText: 'x' }).label).toBe('Döviz piyasası kapalı');
    expect(marketStatus({ session: HOLIDAY, liveCount: 3, hasAnyData: true, isStale: false, updatedText: 'x' }).label).toBe('Resmî tatil');
  });

  it('open market without any live quote is reported as a fault, never as "live"', () => {
    expect(marketStatus({ session: OPEN, liveCount: 0, hasAnyData: false, isStale: false, updatedText: 'x' }).tone).toBe('down');
    expect(marketStatus({ session: OPEN, liveCount: 2, hasAnyData: true, isStale: false, updatedText: 'x' }).tone).toBe('live');
    expect(marketStatus({ session: null, liveCount: 2, hasAnyData: true, isStale: true, updatedText: 'x' }).tone).toBe('stale');
  });

  it('notice text follows the closure and is keyed per closure', () => {
    expect(marketNotice(OPEN)).toBe('');
    expect(marketNotice(SUNDAY)).toMatch(/hafta sonu kapalı/);
    expect(marketNotice(SATURDAY)).toMatch(/Kapalıçarşı/);
    expect(marketNotice(HOLIDAY)).toMatch(/resmî tatil/);
    expect(noticeKey(OPEN)).toBe('');
    expect(noticeKey(SUNDAY)).toBe('closed:2026-11-27T21:00:00.000Z');
  });

  it('closing quotes fill only instruments without a current quote', () => {
    const merged = withClosingQuotes(
      [quote({ symbol: 'HAS_ALTIN' })],
      [quote({ symbol: 'HAS_ALTIN', sell: 1 }), quote({ symbol: 'USD/TL', asset: 'currency', isStale: true, priceType: 'cached', lastClose: true })],
    );
    expect(merged.map((q) => q.symbol)).toEqual(['HAS_ALTIN', 'USD/TL']);
    expect(merged[0].sell).toBe(6550);
    expect(countLive(merged)).toBe(1);
  });

  it('badges distinguish live, closing, last known and cached prices', () => {
    expect(quoteBadge(quote({})).label).toBe('Canlı');
    expect(quoteBadge(quote({ isStale: true, priceType: 'cached', freshness: 'closing', marketClosed: true })).label).toBe('Kapanış');
    expect(quoteBadge(quote({ isStale: true, priceType: 'cached', freshness: 'delayed', lastClose: true })).label).toBe('Son bilinen');
    expect(quoteBadge(quote({ isStale: true, priceType: 'cached' })).label).toBe('Önbellek');
  });

  it('provider dots: closed is a warning, unconfigured is muted, unreachable is an error', () => {
    expect(providerDot('ok')).toBe('ok');
    expect(providerDot('closed')).toBe('warn');
    expect(providerDot('unconfigured')).toBe('off');
    expect(providerDot('unavailable')).toBe('err');
  });
});

describe('market price service: session and closing quotes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps closing quotes out of preferredQuotes, so they never price anything', async () => {
    vi.spyOn(apiService, 'get').mockResolvedValue({
      timestamp: '2026-11-29T09:00:00.000Z',
      marketSession: SUNDAY,
      currencies: [],
      prices: [],
      marketData: {
        preferredQuotes: [],
        closingQuotes: [quote({ isStale: true, priceType: 'cached', freshness: 'closing', lastClose: true })],
        providers: [],
      },
    });
    const state = await marketPriceService.loadPrices(true);
    expect(state.session?.state).toBe('closed');
    expect(state.closingQuotes).toHaveLength(1);
    expect(state.preferredQuotes).toHaveLength(0);
    expect(marketPriceService.getHasGoldQuote()).toBeNull();
  });
});

describe('official reference rates', () => {
  it('TCMB rates are labelled "Resmî kur", not "Canlı"', () => {
    expect(quoteBadge(quote({ source: 'tcmb', freshness: 'official', rateKind: 'official' })).label).toBe('Resmî kur');
  });
});
