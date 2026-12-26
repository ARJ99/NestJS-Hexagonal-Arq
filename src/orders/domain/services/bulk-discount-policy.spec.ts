import { Money } from '../../../shared/domain/value-objects/money.js';
import { Quantity } from '../../../shared/domain/value-objects/quantity.js';
import { OrderLine } from '../entities/order-line.js';
import { BulkDiscountPolicy } from './bulk-discount-policy.js';

function line(price: string, quantity: number): OrderLine {
  return new OrderLine({
    productId: `p-${price}-${Math.random()}`,
    productName: 'Anything',
    unitPrice: Money.fromDollars(price),
    quantity: new Quantity(quantity),
  });
}

describe('BulkDiscountPolicy', () => {
  const policy = new BulkDiscountPolicy();

  it('gives no discount when there are no lines', () => {
    expect(policy.discountFor([]).toDollars()).toBe('0.00');
  });

  it('gives no discount below 10 units in total', () => {
    expect(policy.discountFor([line('10.00', 4), line('5.00', 5)]).toDollars()).toBe('0.00');
  });

  it('gives 5% of the subtotal once the total quantity reaches 10', () => {
    // subtotal = 4 * 10.00 + 6 * 5.00 = 70.00 -> 5% = 3.50
    expect(policy.discountFor([line('10.00', 4), line('5.00', 6)]).toDollars()).toBe('3.50');
  });

  it('rounds the discount half-up to the nearest cent', () => {
    // 10 * 19.99 = 199.90 -> 5% = 9.995 -> 10.00
    expect(policy.discountFor([line('19.99', 10)]).toDollars()).toBe('10.00');
    // 10 * 19.89 = 198.90 -> 5% = 9.945 -> 9.95
    expect(policy.discountFor([line('19.89', 10)]).toDollars()).toBe('9.95');
  });
});
