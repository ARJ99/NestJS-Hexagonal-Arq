export class PriceFloorViolationError extends Error {
  constructor(salePrice: string, costPrice: string) {
    super(
      `Sale price ${salePrice} cannot go below the cost price ${costPrice}.`,
    );
    this.name = 'PriceFloorViolationError';
  }
}
