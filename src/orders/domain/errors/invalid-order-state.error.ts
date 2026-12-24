export class InvalidOrderStateError extends Error {
  constructor(action: string, status: string) {
    super(`Cannot ${action} an order that is ${status}.`);
    this.name = 'InvalidOrderStateError';
  }
}
