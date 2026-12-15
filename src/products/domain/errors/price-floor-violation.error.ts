export class PriceFloorViolationError extends Error {
  constructor(salePrice: number, costPrice: number) {
    super(
      `Sale price ${salePrice} cannot go below the cost price ${costPrice}.`,
    );
    this.name = 'PriceFloorViolationError';
  }
}
