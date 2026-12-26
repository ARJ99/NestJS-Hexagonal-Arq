import { InvalidMoneyError } from '../errors/invalid-money.error.js';
import { Money } from './money.js';

describe('Money', () => {
  it('holds dollars with two decimal places', () => {
    expect(Money.fromDollars('12.00').toDollars()).toBe('12.00');
    expect(Money.fromDollars('12.5').toDollars()).toBe('12.50');
    expect(Money.fromDollars('12').toDollars()).toBe('12.00');
    expect(Money.zero().toDollars()).toBe('0.00');
  });

  it.each([
    '-1.00',
    '12.345',
    '$12.50',
    'abc',
    '',
    '12.',
    '.50',
    '1,000.00',
  ])('rejects %j as a dollar amount', (value) => {
    expect(() => Money.fromDollars(value)).toThrow(InvalidMoneyError);
  });

  it('rejects a non-string dollar amount', () => {
    expect(() => Money.fromDollars(12.5 as unknown as string)).toThrow(
      InvalidMoneyError,
    );
  });

  it('adds two amounts', () => {
    expect(
      Money.fromDollars('8.00').add(Money.fromDollars('4.00')).toDollars(),
    ).toBe('12.00');
  });

  it('subtracts a smaller amount', () => {
    expect(
      Money.fromDollars('12.00')
        .subtract(Money.fromDollars('5.00'))
        .toDollars(),
    ).toBe('7.00');
  });

  it('refuses to go negative when subtracting', () => {
    expect(() =>
      Money.fromDollars('5.00').subtract(Money.fromDollars('6.00')),
    ).toThrow(InvalidMoneyError);
  });

  it('multiplies by a whole quantity', () => {
    expect(
      Money.fromDollars('12.50').multiplyBy(3).toDollars(),
    ).toBe('37.50');
  });

  it('refuses non-integer or negative multipliers', () => {
    expect(() => Money.fromDollars('1.00').multiplyBy(1.5)).toThrow(
      InvalidMoneyError,
    );
    expect(() => Money.fromDollars('1.00').multiplyBy(-2)).toThrow(
      InvalidMoneyError,
    );
  });

  it('takes a percentage rounded half-up to the nearest cent', () => {
    // 5% of 100.00 = 5.00 exactly
    expect(Money.fromDollars('100.00').percent(5).toDollars()).toBe('5.00');
    // 5% of 19.90 = 0.995 -> 1.00 (the half rounds up)
    expect(Money.fromDollars('19.90').percent(5).toDollars()).toBe('1.00');
    // 5% of 19.89 = 0.9945 -> 0.99
    expect(Money.fromDollars('19.89').percent(5).toDollars()).toBe('0.99');
    // 5% of 0.10 = 0.005 -> 0.01
    expect(Money.fromDollars('0.10').percent(5).toDollars()).toBe('0.01');
  });

  it('refuses a percentage outside 0..100 or not a whole number', () => {
    expect(() => Money.fromDollars('1.00').percent(101)).toThrow(
      InvalidMoneyError,
    );
    expect(() => Money.fromDollars('1.00').percent(2.5)).toThrow(
      InvalidMoneyError,
    );
  });

  it('compares amounts', () => {
    const low = Money.fromDollars('5.00');
    const high = Money.fromDollars('8.00');
    expect(low.lessThan(high)).toBe(true);
    expect(high.lessThan(low)).toBe(false);
    expect(low.equals(Money.fromDollars('5.00'))).toBe(true);
  });
});
