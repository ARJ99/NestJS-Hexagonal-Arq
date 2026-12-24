export class InvalidQuantityError extends Error {
  constructor(value: number) {
    super(
      `Quantity must be a whole number between 1 and 999 (got ${String(value)}).`,
    );
    this.name = 'InvalidQuantityError';
  }
}
