import { InvalidMoneyError } from '../errors/invalid-money.error.js';

/**
 * An amount of US dollars, held as a whole number of cents so that
 * sums and percentages never drift the way floating-point dollars do.
 * Money is immutable and never negative.
 */
export class Money {
  readonly #cents: number;

  private constructor(cents: number) {
    this.#cents = cents;
  }

  static zero(): Money {
    return new Money(0);
  }

  static fromCents(cents: number): Money {
    if (!Number.isSafeInteger(cents) || cents < 0) {
      throw new InvalidMoneyError(cents);
    }
    return new Money(cents);
  }

  get cents(): number {
    return this.#cents;
  }

  add(other: Money): Money {
    return Money.fromCents(this.#cents + other.#cents);
  }

  subtract(other: Money): Money {
    const result = this.#cents - other.#cents;
    if (result < 0) {
      throw new InvalidMoneyError(
        result,
        `Cannot subtract ${other.cents} cents from ${this.#cents} cents: the result would be negative.`,
      );
    }
    return new Money(result);
  }

  multiplyBy(quantity: number): Money {
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new InvalidMoneyError(quantity);
    }
    return Money.fromCents(this.#cents * quantity);
  }

  /**
   * `percent` of the amount, rounded half-up to the nearest cent.
   * Integer arithmetic throughout: (cents * percent + 50) / 100, floored.
   */
  percent(percent: number): Money {
    if (!Number.isSafeInteger(percent) || percent < 0 || percent > 100) {
      throw new InvalidMoneyError(percent);
    }
    return new Money(Math.floor((this.#cents * percent + 50) / 100));
  }

  equals(other: Money): boolean {
    return this.#cents === other.#cents;
  }

  lessThan(other: Money): boolean {
    return this.#cents < other.#cents;
  }
}
