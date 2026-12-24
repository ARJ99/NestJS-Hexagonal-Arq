import { Money } from '../../../shared/domain/value-objects/money.js';
import { Quantity } from '../../../shared/domain/value-objects/quantity.js';
import { InvalidCustomerNameError } from '../errors/invalid-customer-name.error.js';
import { InvalidOrderStateError } from '../errors/invalid-order-state.error.js';
import { OrderHasNoLinesError } from '../errors/order-has-no-lines.error.js';
import type { DiscountPolicy } from '../services/discount-policy.js';
import { OrderLine } from './order-line.js';

/**
 * Plain const object + union type instead of a TypeScript enum so the
 * string values are the same type as the Prisma enum generated for it.
 */
export const OrderStatus = {
  Draft: 'Draft',
  Placed: 'Placed',
  Cancelled: 'Cancelled',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export interface OrderProps {
  id: string;
  customerName: string;
  status: OrderStatus;
  lines: OrderLine[];
}

export interface ProductSnapshot {
  productId: string;
  productName: string;
  unitPrice: Money;
}

export interface OrderTotals {
  subtotal: Money;
  discount: Money;
  total: Money;
}

/**
 * The Order aggregate root. Every change to an Order — or to one of its
 * Order Lines — goes through a method on this class so its invariants
 * hold at all times: lines are only edited in Draft, a Placed order has
 * at least one line, and a Cancelled order never changes again.
 */
export class Order {
  readonly id: string;
  readonly customerName: string;
  #status: OrderStatus;
  readonly #lines: Map<string, OrderLine>;

  constructor(props: OrderProps) {
    const customerName =
      typeof props.customerName === 'string' ? props.customerName.trim() : '';
    if (customerName.length === 0) {
      throw new InvalidCustomerNameError();
    }

    this.id = props.id;
    this.customerName = customerName;
    this.#status = props.status;
    this.#lines = new Map();
    for (const line of props.lines) {
      if (this.#lines.has(line.productId)) {
        throw new Error(
          `Order '${props.id}' has more than one line for product '${line.productId}'.`,
        );
      }
      this.#lines.set(line.productId, line);
    }
  }

  get status(): OrderStatus {
    return this.#status;
  }

  get lines(): readonly OrderLine[] {
    return [...this.#lines.values()];
  }

  addLine(snapshot: ProductSnapshot, quantity: Quantity): void {
    this.#assertDraft('add lines to');

    const existing = this.#lines.get(snapshot.productId);
    if (existing) {
      // One line per product: adding the same product again raises its
      // quantity and keeps the Price Snapshot it already captured.
      this.#lines.set(
        existing.productId,
        existing.withQuantity(existing.quantity.add(quantity)),
      );
      return;
    }

    this.#lines.set(
      snapshot.productId,
      new OrderLine({
        productId: snapshot.productId,
        productName: snapshot.productName,
        unitPrice: snapshot.unitPrice,
        quantity,
      }),
    );
  }

  removeLine(productId: string): void {
    this.#assertDraft('remove lines from');
    this.#lines.delete(productId);
  }

  place(): void {
    this.#assertDraft('place');
    if (this.#lines.size === 0) {
      throw new OrderHasNoLinesError(this.id);
    }
    this.#status = OrderStatus.Placed;
  }

  cancel(): void {
    if (this.#status === OrderStatus.Cancelled) {
      throw new InvalidOrderStateError('cancel', this.#status);
    }
    this.#status = OrderStatus.Cancelled;
  }

  totals(policy: DiscountPolicy): OrderTotals {
    const lines = this.lines;
    const subtotal = lines.reduce(
      (sum, line) => sum.add(line.lineAmount()),
      Money.zero(),
    );
    const discount = policy.discountFor(lines);
    return {
      subtotal,
      discount,
      total: subtotal.subtract(discount),
    };
  }

  #assertDraft(action: string): void {
    if (this.#status !== OrderStatus.Draft) {
      throw new InvalidOrderStateError(action, this.#status);
    }
  }
}
