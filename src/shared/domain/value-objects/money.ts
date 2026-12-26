import { InvalidMoneyError } from '../errors/invalid-money.error.js';

/** Dollars with an optional fractional part of one or two digits: "12", "12.5", "12.50". */
const DOLLARS_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * An amount of US dollars with two-decimal precision, created from and
 * rendered as dollar strings such as "12.50".
 *
 * Internally it holds an exact integer count of hundredths so that sums
 * and percentages never drift the way floating-point dollars do.
 * Money is immutable and never negative.
 */
export class Money {
  readonly #hundredths: number;

  private constructor(hundredths: number) {
    this.#hundredths = hundredths;
  }

  static zero(): Money {
    return new Money(0);
  }

  static fromDollars(value: string): Money {
    if (typeof value !== 'string' || !DOLLARS_PATTERN.test(value)) {
      throw new InvalidMoneyError(value);
    }

    const [whole, fraction = ''] = value.split('.');
    const wholeNumber = Number(whole);
    const hundredths = wholeNumber * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(wholeNumber) || !Number.isSafeInteger(hundredths)) {
      throw new InvalidMoneyError(value);
    }
    return new Money(hundredths);
  }

  /** The amount as a dollar string with exactly two decimals, e.g. "12.50". */
  toDollars(): string {
    const whole = Math.floor(this.#hundredths / 100);
    const fraction = this.#hundredths % 100;
    return `${whole}.${String(fraction).padStart(2, '0')}`;
  }

  add(other: Money): Money {
    return new Money(this.#hundredths + other.#hundredths);
  }

  subtract(other: Money): Money {
    const result = this.#hundredths - other.#hundredths;
    if (result < 0) {
      throw new InvalidMoneyError(
        this.toDollars(),
        `Cannot subtract ${other.toDollars()} from ${this.toDollars()}: the result would be negative.`,
      );
    }
    return new Money(result);
  }

  multiplyBy(quantity: number): Money {
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new InvalidMoneyError(quantity);
    }
    return new Money(this.#hundredths * quantity);
  }

  /**
   * `percent` of the amount, rounded half-up to the nearest cent.
   * Integer arithmetic throughout: (hundredths * percent + 50) / 100, floored.
   */
  percent(percent: number): Money {
    if (!Number.isSafeInteger(percent) || percent < 0 || percent > 100) {
      throw new InvalidMoneyError(percent);
    }
    return new Money(Math.floor((this.#hundredths * percent + 50) / 100));
  }

  equals(other: Money): boolean {
    return this.#hundredths === other.#hundredths;
  }

  lessThan(other: Money): boolean {
    return this.#hundredths < other.#hundredths;
  }
}
