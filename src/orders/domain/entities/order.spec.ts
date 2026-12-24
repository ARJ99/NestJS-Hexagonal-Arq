import { Money } from '../../../shared/domain/value-objects/money.js';
import { Quantity } from '../../../shared/domain/value-objects/quantity.js';
import { InvalidCustomerNameError } from '../errors/invalid-customer-name.error.js';
import { InvalidOrderStateError } from '../errors/invalid-order-state.error.js';
import { OrderHasNoLinesError } from '../errors/order-has-no-lines.error.js';
import { BulkDiscountPolicy } from '../services/bulk-discount-policy.js';
import { Order, OrderStatus } from './order.js';
import { OrderLine } from './order-line.js';

const policy = new BulkDiscountPolicy();

function newOrder(overrides: Partial<{ customerName: string; lines: OrderLine[] }> = {}): Order {
  return new Order({
    id: 'o1',
    customerName: overrides.customerName ?? 'Ada Lovelace',
    status: OrderStatus.Draft,
    lines: overrides.lines ?? [],
  });
}

function snapshot(productId: string, priceCents: number) {
  return {
    productId,
    productName: `Product ${productId}`,
    unitPrice: Money.fromCents(priceCents),
  };
}

describe('Order', () => {
  it('starts as a Draft with no lines and zero totals', () => {
    const order = newOrder();
    expect(order.status).toBe(OrderStatus.Draft);
    expect(order.lines).toHaveLength(0);
    expect(order.totals(policy)).toEqual({
      subtotal: Money.zero(),
      discount: Money.zero(),
      total: Money.zero(),
    });
  });

  it('trims the customer name and refuses an empty one', () => {
    expect(newOrder({ customerName: '  Grace Hopper ' }).customerName).toBe(
      'Grace Hopper',
    );
    expect(() => newOrder({ customerName: '   ' })).toThrow(
      InvalidCustomerNameError,
    );
  });

  it('adds a line carrying the product price snapshot', () => {
    const order = newOrder();
    order.addLine(snapshot('p1', 1200), new Quantity(2));

    expect(order.lines).toHaveLength(1);
    expect(order.lines[0].productId).toBe('p1');
    expect(order.lines[0].unitPrice.cents).toBe(1200);
    expect(order.lines[0].quantity.value).toBe(2);
    expect(order.lines[0].lineAmount().cents).toBe(2400);
  });

  it('merges a repeated product into the same line, keeping the original price snapshot', () => {
    const order = newOrder();
    order.addLine(snapshot('p1', 1000), new Quantity(2));
    order.addLine(snapshot('p1', 1500), new Quantity(3));

    expect(order.lines).toHaveLength(1);
    expect(order.lines[0].quantity.value).toBe(5);
    expect(order.lines[0].unitPrice.cents).toBe(1000);
  });

  it('refuses a merge that would push the quantity above 999', () => {
    const order = newOrder();
    order.addLine(snapshot('p1', 1000), new Quantity(900));
    expect(() => order.addLine(snapshot('p1', 1000), new Quantity(100))).toThrow();
  });

  it('removes a line, and ignores a product that is not on the order', () => {
    const order = newOrder();
    order.addLine(snapshot('p1', 1000), new Quantity(1));
    order.removeLine('p1');
    expect(order.lines).toHaveLength(0);

    expect(() => order.removeLine('not-on-the-order')).not.toThrow();
  });

  it('refuses to place an order with no lines', () => {
    const order = newOrder();
    expect(() => order.place()).toThrow(OrderHasNoLinesError);
    expect(order.status).toBe(OrderStatus.Draft);
  });

  it('places a Draft order that has at least one line', () => {
    const order = newOrder();
    order.addLine(snapshot('p1', 1000), new Quantity(1));
    order.place();
    expect(order.status).toBe(OrderStatus.Placed);
  });

  it('refuses to edit a Placed order', () => {
    const order = newOrder();
    order.addLine(snapshot('p1', 1000), new Quantity(1));
    order.place();

    expect(() => order.addLine(snapshot('p2', 500), new Quantity(1))).toThrow(
      InvalidOrderStateError,
    );
    expect(() => order.removeLine('p1')).toThrow(InvalidOrderStateError);
    expect(() => order.place()).toThrow(InvalidOrderStateError);
  });

  it('cancels an order from Draft or Placed, but not twice', () => {
    const draft = newOrder();
    draft.cancel();
    expect(draft.status).toBe(OrderStatus.Cancelled);

    const placed = newOrder();
    placed.addLine(snapshot('p1', 1000), new Quantity(1));
    placed.place();
    placed.cancel();
    expect(placed.status).toBe(OrderStatus.Cancelled);

    expect(() => placed.cancel()).toThrow(InvalidOrderStateError);
    expect(() => placed.addLine(snapshot('p2', 100), new Quantity(1))).toThrow(
      InvalidOrderStateError,
    );
    expect(() => placed.place()).toThrow(InvalidOrderStateError);
  });

  it('derives subtotal, no discount and total below the Bulk Discount threshold', () => {
    const order = newOrder();
    order.addLine(snapshot('p1', 1200), new Quantity(3)); // 3600
    order.addLine(snapshot('p2', 500), new Quantity(2)); // 1000

    expect(order.totals(policy)).toEqual({
      subtotal: Money.fromCents(4600),
      discount: Money.zero(),
      total: Money.fromCents(4600),
    });
  });

  it('applies the Bulk Discount to Subtotal to get Total', () => {
    const order = newOrder();
    order.addLine(snapshot('p1', 1000), new Quantity(4)); // 4000
    order.addLine(snapshot('p2', 500), new Quantity(6)); // 3000
    // total quantity 10 -> 5% of 7000 = 350

    expect(order.totals(policy)).toEqual({
      subtotal: Money.fromCents(7000),
      discount: Money.fromCents(350),
      total: Money.fromCents(6650),
    });
  });

  it('refuses duplicate lines for the same product when rebuilding from storage', () => {
    expect(
      () =>
        new Order({
          id: 'o1',
          customerName: 'Ada Lovelace',
          status: OrderStatus.Draft,
          lines: [
            new OrderLine({
              productId: 'p1',
              productName: 'Coffee',
              unitPrice: Money.fromCents(1000),
              quantity: new Quantity(1),
            }),
            new OrderLine({
              productId: 'p1',
              productName: 'Coffee',
              unitPrice: Money.fromCents(1000),
              quantity: new Quantity(2),
            }),
          ],
        }),
    ).toThrow(/more than one line/);
  });
});
