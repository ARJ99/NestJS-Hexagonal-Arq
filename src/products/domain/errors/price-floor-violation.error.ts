export class PriceFloorViolationError extends Error {
  constructor(salePriceCents: number, costPriceCents: number) {
    super(
      `Sale price ${salePriceCents} cents cannot go below the cost price ${costPriceCents} cents.`,
    );
    this.name = 'PriceFloorViolationError';
  }
}
