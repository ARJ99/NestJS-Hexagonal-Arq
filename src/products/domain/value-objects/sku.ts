import { InvalidSkuError } from '../errors/invalid-sku.error.js';

const SKU_PATTERN = /^[A-Z0-9-]{3,20}$/;

/**
 * The business code that uniquely identifies a Product in the catalog.
 * Input is trimmed and uppercased before validation, so "cof-001" and
 * " COF-001 " are the same SKU.
 */
export class Sku {
  readonly #value: string;

  constructor(raw: string) {
    const normalized = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
    if (!SKU_PATTERN.test(normalized)) {
      throw new InvalidSkuError(raw);
    }
    this.#value = normalized;
  }

  get value(): string {
    return this.#value;
  }

  equals(other: Sku): boolean {
    return this.#value === other.#value;
  }
}
