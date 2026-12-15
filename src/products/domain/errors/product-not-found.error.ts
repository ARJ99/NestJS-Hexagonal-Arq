export class ProductNotFoundError extends Error {
  constructor(productId: string) {
    super(`Product '${productId}' does not exist.`);
    this.name = 'ProductNotFoundError';
  }
}
