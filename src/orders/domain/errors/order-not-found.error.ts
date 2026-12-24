export class OrderNotFoundError extends Error {
  constructor(orderId: string) {
    super(`Order '${orderId}' does not exist.`);
    this.name = 'OrderNotFoundError';
  }
}
