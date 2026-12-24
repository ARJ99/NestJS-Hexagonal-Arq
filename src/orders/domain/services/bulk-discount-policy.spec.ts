import { Money } from '../../../shared/domain/value-objects/money.js';
import { Quantity } from '../../../shared/domain/value-objects/quantity.js';
import { OrderLine } from '../entities/order-line.js';
import { BulkDiscountPolicy } from './bulk-discount-policy.js';

function line(priceCents: number, quantity: number): OrderLine {
  return new OrderLine({
    productId: `p-${priceCents}-${Math.random()}`,
    productName: 'Anything',
    unitPrice: Money.fromCents(priceCents),
    quantity: new Quantity(quantity),
  });
}

describe('BulkDiscountPolicy', () => {
  const policy = new BulkDiscountPolicy();

  it('gives no discount when there are no lines', () => {
    expect(policy.discountFor([]).cents).toBe(0);
  });

  it('gives no discount below 10 units in total', () => {
    expect(policy.discountFor([line(1000, 4), line(500, 5)]).cents).toBe(0);
  });

  it('gives 5% of the subtotal once the total quantity reaches 10', () => {
    // subtotal = 4 * 1000 + 6 * 500 = 7000 -> 5% = 350
    expect(policy.discountFor([line(1000, 4), line(500, 6)]).cents).toBe(350);
  });

  it('rounds the discount half-up to the nearest cent', () => {
    // 10 * 1999 = 19990 -> 5% = 999.5 -> 1000
    expect(policy.discountFor([line(1999, 10)]).cents).toBe(1000);
    // 10 * 1989 = 19890 -> 5% = 994.5 -> 995
    expect(policy.discountFor([line(1989, 10)]).cents).toBe(995);
  });
});
