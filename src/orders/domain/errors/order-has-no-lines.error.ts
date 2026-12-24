export class OrderHasNoLinesError extends Error {
  constructor(orderId: string) {
    super(`Order '${orderId}' has no lines and cannot be placed.`);
    this.name = 'OrderHasNoLinesError';
  }
}
