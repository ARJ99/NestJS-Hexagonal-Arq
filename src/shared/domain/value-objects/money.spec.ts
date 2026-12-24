import { InvalidMoneyError } from '../errors/invalid-money.error.js';
import { Money } from './money.js';

describe('Money', () => {
  it('holds a whole number of cents', () => {
    expect(Money.fromCents(1200).cents).toBe(1200);
    expect(Money.zero().cents).toBe(0);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects %s as a cent amount',
    (cents) => {
      expect(() => Money.fromCents(cents)).toThrow(InvalidMoneyError);
    },
  );

  it('adds two amounts', () => {
    expect(Money.fromCents(800).add(Money.fromCents(400)).cents).toBe(1200);
  });

  it('subtracts a smaller amount', () => {
    expect(Money.fromCents(1200).subtract(Money.fromCents(500)).cents).toBe(
      700,
    );
  });

  it('refuses to go negative when subtracting', () => {
    expect(() =>
      Money.fromCents(500).subtract(Money.fromCents(600)),
    ).toThrow(InvalidMoneyError);
  });

  it('multiplies by a whole quantity', () => {
    expect(Money.fromCents(1200).multiplyBy(3).cents).toBe(3600);
  });

  it('refuses non-integer or negative multipliers', () => {
    expect(() => Money.fromCents(100).multiplyBy(1.5)).toThrow(
      InvalidMoneyError,
    );
    expect(() => Money.fromCents(100).multiplyBy(-2)).toThrow(InvalidMoneyError);
  });

  it('takes a percentage rounded half-up to the nearest cent', () => {
    // 5% of 10000 = 500 exactly
    expect(Money.fromCents(10000).percent(5).cents).toBe(500);
    // 5% of 1990 = 99.5 -> 100 (the half rounds up)
    expect(Money.fromCents(1990).percent(5).cents).toBe(100);
    // 5% of 1989 = 99.45 -> 99
    expect(Money.fromCents(1989).percent(5).cents).toBe(99);
    // 5% of 10 = 0.5 -> 1
    expect(Money.fromCents(10).percent(5).cents).toBe(1);
  });

  it('refuses a percentage outside 0..100 or not a whole number', () => {
    expect(() => Money.fromCents(100).percent(101)).toThrow(InvalidMoneyError);
    expect(() => Money.fromCents(100).percent(2.5)).toThrow(InvalidMoneyError);
  });

  it('compares amounts', () => {
    const low = Money.fromCents(500);
    const high = Money.fromCents(800);
    expect(low.lessThan(high)).toBe(true);
    expect(high.lessThan(low)).toBe(false);
    expect(low.equals(Money.fromCents(500))).toBe(true);
  });
});
