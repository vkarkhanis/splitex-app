/**
 * TA-16: every active ISO 4217 currency can be chosen for an event.
 */
import {
  CURRENCIES,
  POPULAR_CURRENCIES,
  SUPPORTED_CURRENCIES,
  currenciesPopularFirst,
  currencyExponent,
  currencyLabel,
  currencyName,
  formatMinor,
  formatMoney,
  fromMinor,
  isCurrencyCode,
  searchCurrencies,
  toMinor,
} from '../index';

const codes = (list: { code: string }[]) => list.map((c) => c.code);

describe('CURRENCIES', () => {
  it('lists every active ISO 4217 currency once, sorted by code, each with a name', () => {
    const all = codes([...CURRENCIES]);
    expect(all.length).toBeGreaterThanOrEqual(150);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual([...all].sort());
    for (const c of CURRENCIES) {
      expect(c.code).toMatch(/^[A-Z]{3}$/);
      expect(c.name.trim()).not.toBe('');
    }
  });

  it('keeps the old seven and adds the rest of the world', () => {
    for (const code of [...POPULAR_CURRENCIES, 'SGD', 'AED', 'CHF', 'BRL', 'ZAR', 'MXN', 'IDR', 'KWD', 'VND', 'NGN', 'CNY']) {
      expect(isCurrencyCode(code)).toBe(true);
    }
  });

  it('leaves out fund, metal, test and withdrawn codes', () => {
    for (const code of ['XAU', 'XDR', 'XTS', 'XXX', 'BOV', 'USN', 'ANG', 'BGN', 'HRK', 'SLL', 'CUC']) {
      expect(isCurrencyCode(code)).toBe(false);
    }
  });

  it('is frozen so no caller can change it', () => {
    expect(Object.isFrozen(CURRENCIES)).toBe(true);
    expect(Object.isFrozen(CURRENCIES[0])).toBe(true);
  });
});

describe('POPULAR_CURRENCIES', () => {
  it('are the seven quick picks, in their order, and SUPPORTED_CURRENCIES still names them', () => {
    expect([...POPULAR_CURRENCIES]).toEqual(['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD']);
    expect(SUPPORTED_CURRENCIES).toBe(POPULAR_CURRENCIES);
  });
});

describe('isCurrencyCode', () => {
  it.each([undefined, null, 42, {}, '', 'usd', ' USD', 'USD ', 'US', 'USDT', 'toString', '__proto__', 'constructor'])(
    'rejects %p',
    (value) => expect(isCurrencyCode(value)).toBe(false),
  );
});

describe('currencyName / currencyLabel', () => {
  it('names known currencies and falls back to the code', () => {
    expect(currencyName('SGD')).toBe('Singapore Dollar');
    expect(currencyLabel('SGD')).toBe('SGD — Singapore Dollar');
    expect(currencyName('ZZZ')).toBe('ZZZ');
    expect(currencyLabel('ZZZ')).toBe('ZZZ');
    expect(currencyName('toString')).toBe('toString');
  });
});

describe('currenciesPopularFirst', () => {
  it('puts the quick picks first, then every other currency once, by code', () => {
    const list = codes(currenciesPopularFirst());
    expect(list.slice(0, 7)).toEqual([...POPULAR_CURRENCIES]);
    expect(list).toHaveLength(CURRENCIES.length);
    expect(new Set(list).size).toBe(list.length);
    const rest = list.slice(7);
    expect(rest).toEqual([...rest].sort());
  });
});

describe('searchCurrencies', () => {
  it('returns the whole list for a blank query', () => {
    expect(searchCurrencies('')).toHaveLength(CURRENCIES.length);
    expect(searchCurrencies('   ')).toHaveLength(CURRENCIES.length);
  });

  it('matches codes case-insensitively, exact code first', () => {
    expect(codes(searchCurrencies('sgd'))[0]).toBe('SGD');
    expect(codes(searchCurrencies('  Sgd '))[0]).toBe('SGD');
    const us = codes(searchCurrencies('us'));
    expect(us[0]).toBe('USD');
    // Anywhere in a name still matches, after the code and word-start matches ("Australian").
    expect(us).toContain('AUD');
    expect(us.indexOf('USD')).toBeLessThan(us.indexOf('AUD'));
  });

  it('matches a word of the name, ignoring accents', () => {
    expect(codes(searchCurrencies('rupiah'))).toEqual(['IDR']);
    expect(codes(searchCurrencies('zloty'))).toEqual(['PLN']);
    expect(codes(searchCurrencies('dong'))).toEqual(['VND']);
    expect(codes(searchCurrencies('KRONA'))).toEqual(expect.arrayContaining(['ISK', 'SEK']));
    expect(codes(searchCurrencies('herzegovina'))).toEqual(['BAM']);
  });

  it('ranks code prefixes before name matches', () => {
    const result = codes(searchCurrencies('in'));
    expect(result[0]).toBe('INR');
    expect(result.indexOf('INR')).toBeLessThan(result.indexOf('IDR'));
  });

  it('keeps the given list order for equal matches and searches only that list', () => {
    const list = currenciesPopularFirst();
    const dollars = codes(searchCurrencies('dollar', list));
    expect(dollars.slice(0, 3)).toEqual(['USD', 'AUD', 'CAD']);
    expect(codes(searchCurrencies('yen', list.slice(0, 2)))).toEqual([]);
  });

  it('finds nothing for gibberish and treats regex characters literally', () => {
    expect(searchCurrencies('qqqq')).toEqual([]);
    expect(searchCurrencies('.*')).toEqual([]);
    expect(searchCurrencies('(')).toEqual([]);
  });
});

describe('minor units for the new currencies', () => {
  it.each([
    ['BIF', 0], ['CLP', 0], ['DJF', 0], ['GNF', 0], ['ISK', 0], ['JPY', 0], ['KMF', 0], ['KRW', 0],
    ['PYG', 0], ['RWF', 0], ['UGX', 0], ['VND', 0], ['VUV', 0], ['XAF', 0], ['XOF', 0], ['XPF', 0],
    ['BHD', 3], ['IQD', 3], ['JOD', 3], ['KWD', 3], ['LYD', 3], ['OMR', 3], ['TND', 3],
    ['USD', 2], ['SGD', 2], ['BRL', 2], ['ZAR', 2],
  ])('%s has %i decimals', (code, exp) => {
    expect(currencyExponent(code)).toBe(exp);
  });

  it('converts and formats three-decimal currencies', () => {
    expect(toMinor(1.2345, 'KWD')).toBe(1235);
    expect(fromMinor(1250, 'KWD')).toBe(1.25);
    expect(formatMoney(1234.5, 'KWD')).toBe('KWD 1,234.500');
    expect(formatMinor(1250, 'KWD')).toContain('1.250');
  });

  it('formats zero-decimal currencies without decimals', () => {
    expect(formatMoney(150000, 'VND')).toBe('VND 150,000');
    expect(toMinor(1500.4, 'PYG')).toBe(1500);
  });
});
