const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const Price = require('../models/Price');
const { requirePermission } = require('../middleware/authorization');
const TcmbProvider = require('../providers/tcmbProvider');
const priceRefreshRateLimit = require('../middleware/priceRateLimit');
const { getMarketData, expireRefreshableCache, getProviderHealth } = require('../services/marketDataService');
const { MAX_QUOTE_AGE_MS } = require('../services/finance/metalPricing');
const marketDataWorker = require('../services/marketDataWorker');
const { findLastCloseQuotes } = require('../services/lastCloseQuotes');

/**
 * Backward-compatible TCMB response used by existing consumers and tests.
 */
async function getTcmbCurrencies() {
  try {
    const quotes = await new TcmbProvider().fetchQuotes();
    return quotes.map((quote) => ({
      currency: quote.symbol,
      buyPrice: quote.buy.toFixed(4),
      sellPrice: quote.sell.toFixed(4),
    }));
  } catch (err) {
    console.error('⚠️ TCMB verisi alınamadı:', err.message);
    return [];
  }
}

/**
 * live        usable for pricing (fresh, real quote)
 * official    current official reference rate published once a day (TCMB)
 * closing     the market is closed; last close, display only
 * delayed     cached / last known during an outage, display only
 * indicative  theoretical reference, never used for transactions
 */
function freshnessOf(quote, session) {
  if (quote.isCalculated || quote.priceType === 'indicative') return 'indicative';
  if (quote.marketClosed) return 'closing';
  if (quote.rateKind === 'official' && !quote.isStale) return 'official';
  if (quote.lastClose) return session && session.state !== 'open' ? 'closing' : 'delayed';
  if (quote.isStale || quote.priceType === 'cached') return 'delayed';
  const ts = new Date(quote.sourceTimestamp || quote.updatedAt).getTime();
  if (!Number.isFinite(ts) || Date.now() - ts > MAX_QUOTE_AGE_MS) return 'delayed';
  return 'live';
}

/**
 * Normalizes quote object with both bid/ask and buy/sell fields for API clients.
 */
function enrichQuote(quote, session) {
  const buy = Number(quote.buy);
  const sell = Number(quote.sell);
  const spread = quote.spread !== undefined ? quote.spread : Number(Math.abs(sell - buy).toFixed(4));
  const isStale = Boolean(quote.isStale);

  return {
    symbol: quote.symbol,
    type: quote.type || quote.symbol,
    asset: quote.asset || 'unknown',
    buy,
    sell,
    bid: buy,
    ask: sell,
    last: quote.last !== undefined ? Number(quote.last) : Number(((buy + sell) / 2).toFixed(4)),
    spread,
    currency: quote.currency || 'TRY',
    source: quote.source,
    // Never invent a timestamp: unknown stays null.
    sourceTimestamp: quote.sourceTimestamp || quote.updatedAt || null,
    fetchedAt: quote.fetchedAt || new Date().toISOString(),
    status: isStale ? 'stale' : 'live',
    freshness: freshnessOf(quote, session),
    rateKind: quote.rateKind || null,
    isStale,
    priceType: quote.priceType || (isStale ? 'cached' : 'live'),
    isCalculated: Boolean(quote.isCalculated),
    changeRate: quote.changeRate || 0,
    formula: quote.formula || null,
  };
}

/** Currency row of the TCMB panel; `asOf` dates the rate, `isStale` marks a non-current one. */
function toCurrencyRow(quote) {
  return {
    currency: quote.symbol.replace('/TRY', '/TL'),
    buyPrice: quote.buy.toFixed(4),
    sellPrice: quote.sell.toFixed(4),
    asOf: quote.sourceTimestamp || quote.updatedAt || null,
    isStale: Boolean(quote.isStale),
  };
}

/**
 * GET /api/prices
 * Main market data endpoint (Currencies, Physical precious metals, Shop DB prices, Theoretical references)
 */
router.get('/', requirePermission('prices:read'), asyncHandler(async (req, res) => {
  const marketData = await getMarketData();

  // TCMB specific currencies for backward compatibility
  let tcmbPrices = (marketData.quotes || [])
    .filter((quote) => quote.source === 'tcmb')
    .map(toCurrencyRow);

  // Fallback to active free market currencies if TCMB is temporarily down
  if (tcmbPrices.length === 0) {
    tcmbPrices = (marketData.preferredQuotes || [])
      .filter((quote) => quote.asset === 'currency')
      .map(toCurrencyRow);
  }

  // Symbols with no quote at all (market closed, feed unreachable) get their
  // last recorded live quote, for display only.
  const session = marketData.session;
  const closingQuotes = await findLastCloseQuotes({
    excludeSymbols: (marketData.preferredQuotes || []).map((quote) => quote.symbol),
  });
  if (tcmbPrices.length === 0) {
    const closingCurrencies = closingQuotes.filter((quote) => quote.asset === 'currency');
    const official = closingCurrencies.filter((quote) => quote.source === 'tcmb');
    tcmbPrices = (official.length ? official : closingCurrencies).map(toCurrencyRow);
  }

  // Retrieve latest distinct prices from MongoDB
  let dbPrices = [];
  try {
    dbPrices = await Price.find().sort({ createdAt: -1 }).limit(50);
  } catch (err) {
    dbPrices = [];
  }

  // Format market data quotes with rich metadata
  const enrich = (quote) => enrichQuote(quote, session);
  const enrichedMarketData = {
    updatedAt: marketData.updatedAt,
    session,
    providers: marketData.providers,
    quotes: (marketData.quotes || []).map(enrich),
    preferredQuotes: (marketData.preferredQuotes || []).map(enrich),
    indicativeQuotes: (marketData.indicativeQuotes || []).map(enrich),
    // Display only; never part of preferredQuotes, so never used for pricing.
    closingQuotes: closingQuotes.map(enrich),
    isStale: marketData.preferredQuotes.some((q) => q.isStale),
  };

  res.json({
    timestamp: marketData.updatedAt,
    marketSession: session,
    currencies: tcmbPrices,
    prices: dbPrices,
    marketData: enrichedMarketData,
  });
}));

/**
 * GET /api/prices/tcmb
 * TCMB currencies only (backward compatibility)
 */
router.get('/tcmb', requirePermission('prices:read'), asyncHandler(async (req, res) => {
  const tcmbPrices = await getTcmbCurrencies();
  res.json(tcmbPrices);
}));

/**
 * GET /api/prices/database
 * Database stored prices only
 */
router.get('/database', requirePermission('prices:read'), asyncHandler(async (req, res) => {
  const dbPrices = await Price.find().sort({ createdAt: -1 }).limit(100);
  res.json(dbPrices);
}));

/**
 * POST /api/prices/refresh
 * Force cache invalidation and immediate market re-fetch.
 * Protected with permissions and client rate limiting (1 request per 5 seconds).
 */
router.post('/refresh', requirePermission('prices:read'), priceRefreshRateLimit, asyncHandler(async (req, res) => {
  // Respects provider quotas (a rate-limited API is not re-fetched early).
  expireRefreshableCache();
  const refreshedData = await marketDataWorker.poll();

  const session = refreshedData?.session;
  const preferredQuotes = (refreshedData?.preferredQuotes || []).map((quote) => enrichQuote(quote, session));
  const indicativeQuotes = (refreshedData?.indicativeQuotes || []).map((quote) => enrichQuote(quote, session));

  res.json({
    success: true,
    timestamp: refreshedData?.updatedAt || new Date().toISOString(),
    marketSession: session || null,
    preferredQuotes,
    indicativeQuotes,
    providers: refreshedData?.providers || [],
  });
}));

/**
 * GET /api/prices/history
 * Historical quotes query from MongoDB Price collection
 */
router.get('/history', requirePermission('prices:read'), asyncHandler(async (req, res) => {
  const { symbol, limit = 50 } = req.query;
  const filter = {};
  if (symbol && typeof symbol === 'string') {
    filter.symbol = symbol.toUpperCase().trim();
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const history = await Price.find(filter)
    .sort({ createdAt: -1 })
    .limit(safeLimit);

  res.json({
    count: history.length,
    symbol: filter.symbol || 'ALL',
    history,
  });
}));

/**
 * GET /api/prices/status
 * Provider health and background worker metrics
 */
router.get('/status', requirePermission('prices:read'), asyncHandler(async (req, res) => {
  const status = marketDataWorker.getStatus();
  res.json({ ...status, pricingMaxQuoteAgeMs: MAX_QUOTE_AGE_MS, providerHealth: getProviderHealth() });
}));

module.exports = router;
module.exports.getTcmbCurrencies = getTcmbCurrencies;
module.exports.enrichQuote = enrichQuote;
