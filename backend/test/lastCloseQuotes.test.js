const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Price = require('../models/Price');
const { findLastCloseQuotes, clearLastCloseCache } = require('../services/lastCloseQuotes');

const NOW = new Date('2026-11-29T09:00:00.000Z'); // Sunday
const at = (iso) => new Date(iso);

describe('last close quotes (display-only fallback)', () => {
  before(async () => {
    await mongoose.connect(process.env.MONGO_URI.replace(/\/[^/?]*(\?|$)/, '/last_close_quotes$1'));
    await Price.deleteMany({});
    clearLastCloseCache();
    const base = { currency: 'TRY', isStale: false, priceType: 'live' };
    await Price.insertMany([
      // Friday close is the latest live HAS_ALTIN row.
      { ...base, symbol: 'HAS_ALTIN', type: 'Has Altın', buy: 6400, sell: 6450, source: 'genelpara', createdAt: at('2026-11-27T14:00:00Z'), metadata: { asset: 'gold' } },
      { ...base, symbol: 'HAS_ALTIN', type: 'Has Altın', buy: 6500, sell: 6550, source: 'genelpara', createdAt: at('2026-11-27T20:59:00Z'), metadata: { asset: 'gold' } },
      // Weekend rows recorded as closing prices must not win.
      { ...base, symbol: 'HAS_ALTIN', type: 'Has Altın', buy: 6500, sell: 6550, source: 'genelpara', isStale: true, priceType: 'cached', createdAt: at('2026-11-28T10:00:00Z') },
      { ...base, symbol: 'USD/TL', type: 'USD (TCMB)', buy: 42.1, sell: 42.2, source: 'tcmb', sourceTimestamp: at('2026-11-27T00:00:00Z'), createdAt: at('2026-11-27T13:00:00Z'), metadata: { asset: 'currency' } },
      // Outside the 10-day lookback.
      { ...base, symbol: 'GUMUS_GRAM', type: 'Gümüş', buy: 50, sell: 52, source: 'genelpara', createdAt: at('2026-11-01T10:00:00Z') },
    ]);
  });

  after(async () => {
    await Price.deleteMany({});
    await mongoose.connection.close();
  });

  it('returns the latest live row per symbol, flagged as a stale closing quote', async () => {
    const quotes = await findLastCloseQuotes({ now: NOW });
    assert.deepEqual(quotes.map((q) => q.symbol), ['HAS_ALTIN', 'USD/TL']);
    const gold = quotes[0];
    assert.equal(gold.sell, 6550);
    assert.equal(gold.updatedAt, '2026-11-27T20:59:00.000Z');
    assert.equal(gold.isStale, true);
    assert.equal(gold.priceType, 'cached');
    assert.equal(gold.lastClose, true);
    assert.equal(quotes[1].asset, 'currency');
    assert.equal(quotes[1].updatedAt, '2026-11-27T00:00:00.000Z'); // publisher timestamp wins
  });

  it('skips symbols that already have a quote', async () => {
    const quotes = await findLastCloseQuotes({ now: NOW, excludeSymbols: ['HAS_ALTIN'] });
    assert.deepEqual(quotes.map((q) => q.symbol), ['USD/TL']);
  });

  it('scans the history at most once a minute', async () => {
    clearLastCloseCache();
    await findLastCloseQuotes({ now: NOW });
    await Price.create({ symbol: 'EUR/TL', type: 'EUR', buy: 48, sell: 48.2, source: 'tcmb', priceType: 'live', isStale: false, createdAt: at('2026-11-27T13:00:00Z') });
    const cached = await findLastCloseQuotes({ now: new Date(NOW.getTime() + 30 * 1000) });
    assert.equal(cached.some((q) => q.symbol === 'EUR/TL'), false, 'served from cache');
    const refreshed = await findLastCloseQuotes({ now: new Date(NOW.getTime() + 61 * 1000) });
    assert.equal(refreshed.some((q) => q.symbol === 'EUR/TL'), true, 'refreshed after the TTL');
  });

  it('the worker records live quotes only, never cached or closing repeats', async () => {
    const { MarketDataWorker } = require('../services/marketDataWorker');
    const worker = new MarketDataWorker();
    const before = await Price.countDocuments({ symbol: 'GUMUS_GRAM' });
    await worker.persistQuotesToDatabase([
      { symbol: 'GUMUS_GRAM', buy: 50, sell: 52, source: 'genelpara', isStale: true, priceType: 'cached', marketClosed: true },
    ]);
    assert.equal(await Price.countDocuments({ symbol: 'GUMUS_GRAM' }), before);
    await worker.persistQuotesToDatabase([{ symbol: 'GUMUS_GRAM', buy: 50, sell: 52, source: 'genelpara', priceType: 'live' }]);
    assert.equal(await Price.countDocuments({ symbol: 'GUMUS_GRAM' }), before + 1);
  });
});
