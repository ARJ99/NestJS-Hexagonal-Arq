import { Money } from '../../../../../shared/domain/value-objects/money.js';
import { Quantity } from '../../../../../shared/domain/value-objects/quantity.js';
import { Order, OrderStatus } from '../../../../domain/entities/order.js';
import { OrderLine } from '../../../../domain/entities/order-line.js';

/** The row shapes Prisma stores in `orders` and `order_lines`. */
export interface OrderLineRow {
  productId: string;
  productName: string;
  unitPriceCents: number;
  quantity: number;
}

export interface OrderRow {
  id: string;
  customerName: string;
  status: OrderStatus;
  lines: OrderLineRow[];
}

export function toOrderDomain(row: OrderRow): Order {
  return new Order({
    id: row.id,
    customerName: row.customerName,
    status: row.status,
    lines: row.lines.map(
      (line) =>
        new OrderLine({
          productId: line.productId,
          productName: line.productName,
          unitPrice: Money.fromCents(line.unitPriceCents),
          quantity: new Quantity(line.quantity),
        }),
    ),
  });
}

export function toOrderPersistence(order: Order): OrderRow {
  return {
    id: order.id,
    customerName: order.customerName,
    status: order.status,
    lines: order.lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      unitPriceCents: line.unitPrice.cents,
      quantity: line.quantity.value,
    })),
  };
}
