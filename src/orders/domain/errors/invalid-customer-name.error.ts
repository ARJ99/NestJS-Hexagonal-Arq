export class InvalidCustomerNameError extends Error {
  constructor() {
    super('A customer name cannot be empty.');
    this.name = 'InvalidCustomerNameError';
  }
}
