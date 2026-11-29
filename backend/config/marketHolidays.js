/**
 * Turkish public holidays on which the markets the app follows are closed:
 * TCMB publishes no rates and the physical gold market (Kapalıçarşı) is shut.
 *
 * Religious holidays follow the lunar calendar and move every year (dates
 * per the Diyanet calendar). Add next year's list before it starts; the
 * MARKET_HOLIDAYS environment variable can add dates without a release.
 *
 * Half-day eves (arefe) are not listed: markets trade in the morning.
 */
const TURKISH_MARKET_HOLIDAYS = Object.freeze({
  2026: Object.freeze([
    '2026-01-01', // Yılbaşı
    '2026-03-20', // Ramazan Bayramı 1
    '2026-03-21', // Ramazan Bayramı 2
    '2026-03-22', // Ramazan Bayramı 3
    '2026-04-23', // Ulusal Egemenlik ve Çocuk Bayramı
    '2026-05-01', // Emek ve Dayanışma Günü
    '2026-05-19', // Atatürk'ü Anma, Gençlik ve Spor Bayramı
    '2026-05-27', // Kurban Bayramı 1
    '2026-05-28', // Kurban Bayramı 2
    '2026-05-29', // Kurban Bayramı 3
    '2026-05-30', // Kurban Bayramı 4
    '2026-07-15', // Demokrasi ve Millî Birlik Günü
    '2026-08-30', // Zafer Bayramı
    '2026-10-29', // Cumhuriyet Bayramı
  ]),
  2027: Object.freeze([
    '2027-01-01', // Yılbaşı
    '2027-03-09', // Ramazan Bayramı 1
    '2027-03-10', // Ramazan Bayramı 2
    '2027-03-11', // Ramazan Bayramı 3
    '2027-04-23', // Ulusal Egemenlik ve Çocuk Bayramı
    '2027-05-01', // Emek ve Dayanışma Günü
    '2027-05-16', // Kurban Bayramı 1
    '2027-05-17', // Kurban Bayramı 2
    '2027-05-18', // Kurban Bayramı 3
    '2027-05-19', // Kurban Bayramı 4 + Atatürk'ü Anma, Gençlik ve Spor Bayramı
    '2027-07-15', // Demokrasi ve Millî Birlik Günü
    '2027-08-30', // Zafer Bayramı
    '2027-10-29', // Cumhuriyet Bayramı
  ]),
});

const BUILT_IN_HOLIDAYS = Object.freeze(Object.values(TURKISH_MARKET_HOLIDAYS).flat());

module.exports = { TURKISH_MARKET_HOLIDAYS, BUILT_IN_HOLIDAYS };
