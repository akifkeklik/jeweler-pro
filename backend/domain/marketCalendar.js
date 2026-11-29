/**
 * Market calendar: when quotes can be expected to move.
 *
 * Two market groups behave differently for a Turkish jeweller:
 *
 *   global    FX (USD/TRY, EUR/TRY …) and the gold ounce (XAU/USD). The
 *             interbank week closes Friday 17:00 New York, about Saturday
 *             00:00 in Istanbul, and reopens Sunday 17:00 New York, about
 *             Monday 00:00 in Istanbul. Modelled as closed on Saturday and
 *             Sunday (business-time-zone dates).
 *   physical  TRY prices of physical gold and silver (Kapalıçarşı, the
 *             jewellers' exchanges). Trades Monday to Saturday; closed on
 *             Sunday and on public holidays.
 *
 * TCMB publishes its indicative rates on business days only (Monday to
 * Friday, excluding public holidays); a publication stays the official rate
 * until the next one.
 *
 * Public holidays move every year (religious holidays follow the lunar
 * calendar). The built-in list lives in config/marketHolidays.js; the
 * MARKET_HOLIDAYS environment variable adds dates without a release:
 *   MARKET_HOLIDAYS=2028-01-01,2028-02-26,...   (YYYY-MM-DD)
 */
const { businessTimeZone, localDateString, localDayRange } = require('../utils/timeZone');
const { BUILT_IN_HOLIDAYS } = require('../config/marketHolidays');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SATURDAY = 6;
const SUNDAY = 0;

function holidays() {
  const configured = String(process.env.MARKET_HOLIDAYS || '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => DATE_RE.test(value));
  return new Set([...BUILT_IN_HOLIDAYS, ...configured]);
}

/** Years that have at least one holiday configured ('2027', ...). */
function holidayYears() {
  return new Set([...holidays()].map((date) => date.slice(0, 4)));
}

/** 'YYYY-MM-DD' shifted by `days` calendar days. */
function addDays(dateString, days) {
  const [y, m, d] = dateString.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 0 (Sunday) … 6 (Saturday) of a calendar date. */
function weekdayOf(dateString) {
  return new Date(`${dateString}T00:00:00.000Z`).getUTCDay();
}

function isHoliday(dateString, holidaySet = holidays()) {
  return holidaySet.has(dateString);
}

/** TCMB business day: Monday to Friday and not a configured public holiday. */
function isBusinessDay(dateString, holidaySet = holidays()) {
  const weekday = weekdayOf(dateString);
  return weekday !== SATURDAY && weekday !== SUNDAY && !isHoliday(dateString, holidaySet);
}

/** The last business day strictly before `dateString`. */
function previousBusinessDay(dateString, holidaySet = holidays()) {
  let candidate = addDays(dateString, -1);
  // A bounded walk: no realistic holiday run is longer than a few weeks.
  for (let i = 0; i < 60 && !isBusinessDay(candidate, holidaySet); i += 1) candidate = addDays(candidate, -1);
  return candidate;
}

function isGlobalOpenOn(dateString) {
  const weekday = weekdayOf(dateString);
  return weekday !== SATURDAY && weekday !== SUNDAY;
}

function isPhysicalOpenOn(dateString, holidaySet) {
  return weekdayOf(dateString) !== SUNDAY && !isHoliday(dateString, holidaySet);
}

/** First date on or after `from` for which `isOpen` holds. */
function nextOpenDate(from, isOpen) {
  let candidate = from;
  for (let i = 0; i < 60 && !isOpen(candidate); i += 1) candidate = addDays(candidate, 1);
  return candidate;
}

/** Last date strictly before `from` on which `isOpen` holds. */
function previousOpenDate(from, isOpen) {
  let candidate = addDays(from, -1);
  for (let i = 0; i < 60 && !isOpen(candidate); i += 1) candidate = addDays(candidate, -1);
  return candidate;
}

function groupSession(today, isOpen, timeZone) {
  if (isOpen(today)) return { open: true, closedSince: null, reopensAt: null };
  // Closed: since local midnight after the last open day, until local
  // midnight of the next open day.
  const lastOpen = previousOpenDate(today, isOpen);
  const reopen = nextOpenDate(today, isOpen);
  return {
    open: false,
    closedSince: localDayRange(addDays(lastOpen, 1), timeZone).start.toISOString(),
    reopensAt: localDayRange(reopen, timeZone).start.toISOString(),
  };
}

/**
 * Session state at `now`.
 *   state   'open'    both groups trade
 *           'partial' one group is closed (Saturday, or a weekday holiday)
 *           'closed'  neither trades (Sunday, or a holiday on a Saturday)
 *   reason  'holiday' | 'weekend' | null
 */
function marketSession(now = new Date(), timeZone = businessTimeZone()) {
  const holidaySet = holidays();
  const today = localDateString(now, timeZone);
  const global = groupSession(today, isGlobalOpenOn, timeZone);
  const physical = groupSession(today, (d) => isPhysicalOpenOn(d, holidaySet), timeZone);

  const openCount = Number(global.open) + Number(physical.open);
  const state = openCount === 2 ? 'open' : openCount === 1 ? 'partial' : 'closed';
  let reason = null;
  if (isHoliday(today, holidaySet)) reason = 'holiday';
  else if (!global.open) reason = 'weekend';

  // The earliest moment everything trades again (null when open).
  const reopenTimes = [global.reopensAt, physical.reopensAt].filter(Boolean);
  const closedTimes = [global.closedSince, physical.closedSince].filter(Boolean);

  return {
    state,
    reason,
    date: today,
    timeZone,
    closedSince: closedTimes.length ? closedTimes.sort()[0] : null,
    reopensAt: reopenTimes.length ? reopenTimes.sort().at(-1) : null,
    global,
    physical,
  };
}

/**
 * Market group of a normalised quote: currencies and quotes not priced in
 * TRY (the ounce in USD) follow the global session; TRY metal prices the
 * physical one.
 */
function marketGroupOf(quote) {
  if (quote?.asset === 'currency') return 'global';
  if (quote?.currency && String(quote.currency).toUpperCase() !== 'TRY') return 'global';
  return 'physical';
}

/** Whether the market group of `quote` is closed in `session`. */
function isQuoteMarketClosed(quote, session) {
  return !session[marketGroupOf(quote)].open;
}

module.exports = {
  addDays,
  weekdayOf,
  isBusinessDay,
  previousBusinessDay,
  holidayYears,
  marketSession,
  marketGroupOf,
  isQuoteMarketClosed,
};
