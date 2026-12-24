export class InvalidProductNameError extends Error {
  constructor() {
    super('A product name cannot be empty.');
    this.name = 'InvalidProductNameError';
  }
}
