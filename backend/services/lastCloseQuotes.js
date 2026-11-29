/**
 * Last known live quote per symbol, from the price history the market data
 * worker records (Price collection).
 *
 * Used for display only: when a market is closed (or a feed cannot be
 * reached) the price screens show the last close, labelled with its time,
 * instead of an empty table. These quotes are never handed to pricing:
 * metalPricing reads getMarketData() directly and accepts only live quotes.
 */
const mongoose = require('mongoose');
const Price = require('../models/Price');

const DEFAULT_LOOKBACK_DAYS = 10; // covers the longest holiday run (Kurban Bayramı + weekends)
// Every price screen refreshes /api/prices; the history scan runs once per
// minute at most. A last close only changes when a market closes.
const CACHE_TTL_MS = 60 * 1000;
let cache = null; // { at, quotes }

function clearLastCloseCache() {
  cache = null;
}

function lookbackMs() {
  const days = Number(process.env.MARKET_LAST_CLOSE_LOOKBACK_DAYS);
  return (Number.isFinite(days) && days > 0 ? days : DEFAULT_LOOKBACK_DAYS) * 24 * 60 * 60 * 1000;
}

/**
 * @param {object}   options
 * @param {string[]} options.excludeSymbols  symbols that already have a quote
 * @param {Date}     options.now
 * @returns {Promise<object[]>} normalised quotes marked `isStale` / `cached` / `lastClose`
 */
async function findLastCloseQuotes({ excludeSymbols = [], now = new Date() } = {}) {
  if (mongoose.connection.readyState !== 1) return [];
  if (!cache || now.getTime() - cache.at > CACHE_TTL_MS || now.getTime() < cache.at) {
    const quotes = await queryLastCloses(now);
    if (quotes === null) return [];
    cache = { at: now.getTime(), quotes };
  }
  const exclude = new Set(excludeSymbols);
  return cache.quotes.filter((quote) => !exclude.has(quote.symbol));
}

/** Latest live row per symbol inside the lookback window; null when the query fails. */
async function queryLastCloses(now) {
  try {
    const rows = await Price.aggregate([
      {
        $match: {
          priceType: 'live',
          isStale: false,
          createdAt: { $gte: new Date(now.getTime() - lookbackMs()) },
        },
      },
      { $sort: { symbol: 1, createdAt: -1 } },
      { $group: { _id: '$symbol', doc: { $first: '$$ROOT' } } },
      { $replaceRoot: { newRoot: '$doc' } },
      { $sort: { symbol: 1 } },
    ]);
    return rows.map((row) => ({
      symbol: row.symbol,
      type: row.type,
      asset: row.metadata?.asset || (row.symbol.includes('/') ? 'currency' : 'gold'),
      buy: row.buy,
      sell: row.sell,
      last: row.last,
      spread: row.spread,
      currency: row.currency,
      source: row.source,
      sourceTimestamp: (row.sourceTimestamp || row.createdAt).toISOString(),
      updatedAt: (row.sourceTimestamp || row.createdAt).toISOString(),
      fetchedAt: row.fetchedAt ? row.fetchedAt.toISOString() : null,
      isStale: true,
      priceType: 'cached',
      lastClose: true,
    }));
  } catch (err) {
    console.warn('[lastCloseQuotes] lookup failed:', err.message);
    return null;
  }
}

module.exports = { findLastCloseQuotes, clearLastCloseCache };
