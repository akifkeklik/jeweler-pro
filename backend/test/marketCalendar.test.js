const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const {
  marketSession, isBusinessDay, previousBusinessDay, marketGroupOf, isQuoteMarketClosed,
} = require('../domain/marketCalendar');
const TcmbProvider = require('../providers/tcmbProvider');
const { clearMarketDataCache, getMarketData } = require('../services/marketDataService');

// Istanbul is UTC+3 all year; 09:00Z is 12:00 local.
const WEDNESDAY = new Date('2026-11-25T09:00:00.000Z');
const SATURDAY = new Date('2026-11-28T09:00:00.000Z');
const SUNDAY = new Date('2026-11-29T09:00:00.000Z');

function withHolidays(value, fn) {
  const original = process.env.MARKET_HOLIDAYS;
  if (value === undefined) delete process.env.MARKET_HOLIDAYS;
  else process.env.MARKET_HOLIDAYS = value;
  try {
    return fn();
  } finally {
    if (original === undefined) delete process.env.MARKET_HOLIDAYS;
    else process.env.MARKET_HOLIDAYS = original;
  }
}

test('weekday: every market is open', () => withHolidays(undefined, () => {
  const session = marketSession(WEDNESDAY);
  assert.equal(session.state, 'open');
  assert.equal(session.reason, null);
  assert.equal(session.closedSince, null);
  assert.equal(session.reopensAt, null);
}));

test('Saturday: FX and the ounce are closed, physical gold still trades', () => withHolidays(undefined, () => {
  const session = marketSession(SATURDAY);
  assert.equal(session.state, 'partial');
  assert.equal(session.reason, 'weekend');
  assert.equal(session.global.open, false);
  assert.equal(session.physical.open, true);
  // Closed since Saturday 00:00 Istanbul, reopens Monday 00:00 Istanbul.
  assert.equal(session.closedSince, '2026-11-27T21:00:00.000Z');
  assert.equal(session.reopensAt, '2026-11-29T21:00:00.000Z');
}));

test('Sunday: everything is closed until Monday', () => withHolidays(undefined, () => {
  const session = marketSession(SUNDAY);
  assert.equal(session.state, 'closed');
  assert.equal(session.reason, 'weekend');
  assert.equal(session.reopensAt, '2026-11-29T21:00:00.000Z');
}));

test('configured public holiday closes the physical market and TCMB', () => withHolidays('2026-11-25', () => {
  const session = marketSession(WEDNESDAY);
  assert.equal(session.state, 'partial');
  assert.equal(session.reason, 'holiday');
  assert.equal(session.global.open, true);
  assert.equal(session.physical.open, false);
  assert.equal(isBusinessDay('2026-11-25'), false);
  assert.equal(previousBusinessDay('2026-11-26'), '2026-11-24');
}));

test('business days skip weekends', () => withHolidays(undefined, () => {
  assert.equal(previousBusinessDay('2026-11-30'), '2026-11-27'); // Monday → Friday
  assert.equal(previousBusinessDay('2026-11-29'), '2026-11-27'); // Sunday → Friday
  assert.equal(isBusinessDay('2026-11-28'), false);
}));

test('quotes are grouped by market', () => {
  assert.equal(marketGroupOf({ asset: 'currency', currency: 'TRY' }), 'global');
  assert.equal(marketGroupOf({ asset: 'gold', currency: 'USD' }), 'global');
  assert.equal(marketGroupOf({ asset: 'gold', currency: 'TRY' }), 'physical');
  withHolidays(undefined, () => {
    assert.equal(isQuoteMarketClosed({ asset: 'currency' }, marketSession(SATURDAY)), true);
    assert.equal(isQuoteMarketClosed({ asset: 'gold', currency: 'TRY' }, marketSession(SATURDAY)), false);
  });
});

test('TCMB: Friday rates stay current over the weekend and on Monday', () => withHolidays(undefined, () => {
  const tcmb = new TcmbProvider();
  const friday = { sourceTimestamp: '2026-11-27T00:00:00.000Z' };
  assert.equal(tcmb.isQuoteFresh(friday, SATURDAY), true);
  assert.equal(tcmb.isQuoteFresh(friday, SUNDAY), true);
  assert.equal(tcmb.isQuoteFresh(friday, new Date('2026-11-30T09:00:00.000Z')), true);
  assert.equal(tcmb.isQuoteFresh(friday, new Date('2026-12-01T09:00:00.000Z')), false); // Tuesday
  assert.equal(tcmb.isQuoteFresh({ sourceTimestamp: '2026-11-24T00:00:00.000Z' }, WEDNESDAY), true);
  assert.equal(tcmb.isQuoteFresh({ sourceTimestamp: '2026-11-23T00:00:00.000Z' }, WEDNESDAY), false);
  assert.equal(tcmb.isQuoteFresh({ sourceTimestamp: 'not a date' }, WEDNESDAY), false);
}));

test('TCMB: network errors propagate to the health tracker', async () => {
  const originalGet = axios.get;
  axios.get = async () => { throw new Error('ECONNREFUSED'); };
  try {
    await assert.rejects(new TcmbProvider().fetchQuotes(), /ECONNREFUSED/);
  } finally {
    axios.get = originalGet;
  }
});

/** genelpara-shaped response: receive-time stamped, no publisher timestamps. */
function genelparaResponse(url) {
  if (String(url).includes('tcmb')) throw new Error('offline');
  return {
    data: {
      success: true,
      data: {
        GA: { alis: '6500.00', satis: '6550.00', oran: '0.1' },
        USD: { alis: '42.10', satis: '42.20', oran: '0.1' },
      },
    },
  };
}

test('weekend: receive-stamped quotes become closing prices and never count as live', async () => {
  const originalGet = axios.get;
  axios.get = async (url) => genelparaResponse(url);
  try {
    await withHolidays(undefined, async () => {
      clearMarketDataCache();
      const sunday = await getMarketData({ now: SUNDAY });
      const gold = sunday.preferredQuotes.find((q) => q.symbol === 'HAS_ALTIN');
      const usd = sunday.preferredQuotes.find((q) => q.symbol === 'USD/TRY');
      assert.ok(gold && usd, 'genelpara quotes present');
      assert.equal(gold.isStale, true);
      assert.equal(gold.priceType, 'cached');
      assert.equal(gold.marketClosed, true);
      assert.equal(usd.marketClosed, true);
      assert.equal(sunday.session.state, 'closed');
      assert.equal(sunday.providers.find((p) => p.id === 'genelpara').status, 'closed');
      // Unreachable stays unavailable even at the weekend; unconfigured is its own state.
      assert.equal(sunday.providers.find((p) => p.id === 'tcmb').status, 'unavailable');
      assert.equal(sunday.providers.find((p) => p.id === 'hasfiyat').status, 'unconfigured');

      // Saturday: physical gold trades, FX does not.
      const saturday = await getMarketData({ now: SATURDAY });
      assert.equal(saturday.preferredQuotes.find((q) => q.symbol === 'HAS_ALTIN').isStale, false);
      assert.equal(saturday.preferredQuotes.find((q) => q.symbol === 'USD/TRY').marketClosed, true);
      assert.equal(saturday.providers.find((p) => p.id === 'genelpara').status, 'ok');

      const weekday = await getMarketData({ now: WEDNESDAY });
      assert.equal(weekday.preferredQuotes.find((q) => q.symbol === 'HAS_ALTIN').isStale, false);
      assert.equal(weekday.preferredQuotes.find((q) => q.symbol === 'USD/TRY').isStale, false);
    });
  } finally {
    axios.get = originalGet;
    clearMarketDataCache();
  }
});

test('weekend closing prices are refused by sale pricing', async () => {
  const { liveQuoteFrom } = require('../services/finance/metalPricing');
  const originalGet = axios.get;
  axios.get = async (url) => genelparaResponse(url);
  try {
    await withHolidays(undefined, async () => {
      clearMarketDataCache();
      const sunday = await getMarketData({ now: SUNDAY });
      assert.equal(liveQuoteFrom(sunday, 'XAU', 'sell'), null);
      const weekday = await getMarketData({ now: WEDNESDAY });
      assert.ok(liveQuoteFrom(weekday, 'XAU', 'sell'));
    });
  } finally {
    axios.get = originalGet;
    clearMarketDataCache();
  }
});

test('a provider timeout is not retried (the wait would double past the client deadline)', async () => {
  const health = require('../providers/providerHealth');
  assert.equal(health.isTimeout(Object.assign(new Error('timeout of 8000ms exceeded'), { code: 'ECONNABORTED' })), true);
  assert.equal(health.isTimeout(new Error('ECONNREFUSED')), false);

  const originalGet = axios.get;
  let tcmbCalls = 0;
  axios.get = async (url) => {
    if (String(url).includes('tcmb')) {
      tcmbCalls += 1;
      throw Object.assign(new Error('timeout of 8000ms exceeded'), { code: 'ECONNABORTED' });
    }
    return genelparaResponse(url);
  };
  try {
    clearMarketDataCache();
    await getMarketData({ now: WEDNESDAY });
    assert.equal(tcmbCalls, 1);
  } finally {
    axios.get = originalGet;
    clearMarketDataCache();
  }
});

test('built-in holiday lists: valid, sorted, unique dates in their year', () => {
  const { TURKISH_MARKET_HOLIDAYS } = require('../config/marketHolidays');
  for (const [year, dates] of Object.entries(TURKISH_MARKET_HOLIDAYS)) {
    assert.equal(new Set(dates).size, dates.length, `${year}: duplicates`);
    assert.deepEqual([...dates].sort(), dates, `${year}: sorted`);
    for (const d of dates) {
      assert.match(d, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(d.slice(0, 4), year);
      assert.equal(new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10), d, `${d} is a real date`);
    }
  }
});

test('2027 bayram days close the physical market and TCMB without any configuration', () => withHolidays(undefined, () => {
  // Ramazan Bayramı 2027-03-09 (Tuesday), 12:00 Istanbul.
  const bayram = marketSession(new Date('2027-03-09T09:00:00.000Z'));
  assert.equal(bayram.state, 'partial');
  assert.equal(bayram.reason, 'holiday');
  assert.equal(bayram.physical.open, false);
  assert.equal(bayram.global.open, true);
  // Reopens Friday 2027-03-12 00:00 Istanbul.
  assert.equal(bayram.physical.reopensAt, '2027-03-11T21:00:00.000Z');
  // Monday's TCMB rates stay current through the bayram until Friday.
  assert.equal(previousBusinessDay('2027-03-12'), '2027-03-08');
  // The eve (arefe, half day) is a normal trading day.
  assert.equal(isBusinessDay('2027-03-08'), true);
  // Kurban Bayramı: Monday 2027-05-17 is not a business day.
  assert.equal(isBusinessDay('2027-05-17'), false);
}));

test('genelpara blocked (HTML / error) is unreachable, not "market closed", even at the weekend', async () => {
  const originalGet = axios.get;
  axios.get = async (url) => {
    if (String(url).includes('tcmb')) throw new Error('offline');
    return { data: '<html>Access denied</html>' }; // geo-filter block page
  };
  try {
    await withHolidays(undefined, async () => {
      clearMarketDataCache();
      const sunday = await getMarketData({ now: SUNDAY });
      const genelpara = sunday.providers.find((p) => p.id === 'genelpara');
      assert.equal(genelpara.status, 'unavailable');
      assert.match(genelpara.error, /beklenen biçimde değil/);
    });
  } finally {
    axios.get = originalGet;
    clearMarketDataCache();
  }
});

test('genelpara: one failing list still returns the other', async () => {
  const GenelparaProvider = require('../providers/genelparaProvider');
  const originalGet = axios.get;
  axios.get = async (url) => {
    if (String(url).includes('list=doviz')) throw new Error('ECONNRESET');
    return genelparaResponse(url);
  };
  try {
    const quotes = await new GenelparaProvider().fetchQuotes();
    assert.ok(quotes.some((q) => q.symbol === 'HAS_ALTIN'));
  } finally {
    axios.get = originalGet;
  }
});

test('TCMB quotes are tagged as official reference rates', async () => {
  const originalGet = axios.get;
  axios.get = async () => ({
    data: '<Tarih_Date Tarih="27.11.2026"><Currency Kod="USD"><ForexBuying>42.1</ForexBuying><ForexSelling>42.2</ForexSelling></Currency></Tarih_Date>',
  });
  try {
    const [usd] = await new TcmbProvider().fetchQuotes();
    assert.equal(usd.rateKind, 'official');
    assert.equal(usd.priceType, 'live');
  } finally {
    axios.get = originalGet;
  }
});

test('API freshness: official for current TCMB rates, closing for frozen quotes', () => {
  const { enrichQuote } = require('../routes/prices');
  const base = { symbol: 'USD/TL', buy: 42.1, sell: 42.2, source: 'tcmb', updatedAt: '2026-11-27T00:00:00.000Z' };
  assert.equal(enrichQuote({ ...base, rateKind: 'official' }).freshness, 'official');
  assert.equal(enrichQuote({ ...base, rateKind: 'official', isStale: true, lastClose: true }, { state: 'closed' }).freshness, 'closing');
  assert.equal(enrichQuote({ ...base, source: 'genelpara', marketClosed: true, isStale: true }).freshness, 'closing');
});

test('start-up warns when the current year has no holiday list', () => withHolidays(undefined, () => {
  const { warnIfHolidaysMissing } = require('../services/marketDataWorker');
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (msg) => warnings.push(msg);
  try {
    assert.equal(warnIfHolidaysMissing(new Date('2027-06-01T09:00:00Z')), false);
    assert.equal(warnIfHolidaysMissing(new Date('2030-06-01T09:00:00Z')), true);
    assert.match(warnings[0], /2030 resmî tatil listesi yok/);
  } finally {
    console.warn = originalWarn;
  }
}));
