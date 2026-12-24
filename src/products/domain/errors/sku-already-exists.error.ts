export class SkuAlreadyExistsError extends Error {
  constructor(sku: string) {
    super(`A product with SKU '${sku}' already exists.`);
    this.name = 'SkuAlreadyExistsError';
  }
}
