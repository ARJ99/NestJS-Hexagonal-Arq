export class InvalidSkuError extends Error {
  constructor(value: unknown) {
    super(
      `SKU must be 3 to 20 characters of A-Z, 0-9 or '-' (got ${JSON.stringify(value)}).`,
    );
    this.name = 'InvalidSkuError';
  }
}
