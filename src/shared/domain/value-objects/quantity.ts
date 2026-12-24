import { InvalidQuantityError } from '../errors/invalid-quantity.error.js';

/**
 * A whole number of units of a Product, from 1 to 999.
 */
export class Quantity {
  static readonly MIN = 1;
  static readonly MAX = 999;

  readonly #value: number;

  constructor(value: number) {
    if (
      !Number.isInteger(value) ||
      value < Quantity.MIN ||
      value > Quantity.MAX
    ) {
      throw new InvalidQuantityError(value);
    }
    this.#value = value;
  }

  get value(): number {
    return this.#value;
  }

  add(other: Quantity): Quantity {
    // Constructing the sum re-validates it, so going over MAX throws.
    return new Quantity(this.#value + other.#value);
  }

  equals(other: Quantity): boolean {
    return this.#value === other.#value;
  }
}
