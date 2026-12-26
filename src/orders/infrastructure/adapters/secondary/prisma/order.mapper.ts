import type { Prisma } from '../../../../../generated/prisma/client.js';
import { Money } from '../../../../../shared/domain/value-objects/money.js';
import { Quantity } from '../../../../../shared/domain/value-objects/quantity.js';
import { Order, OrderStatus } from '../../../../domain/entities/order.js';
import { OrderLine } from '../../../../domain/entities/order-line.js';

/** The row shapes Prisma returns from `orders` and `order_lines`. */
export interface OrderLineRow {
  productId: string;
  productName: string;
  unitPrice: Prisma.Decimal;
  quantity: number;
}

export interface OrderRow {
  id: string;
  customerName: string;
  status: OrderStatus;
  lines: OrderLineRow[];
}

/** The shapes written to `orders` and `order_lines` (Decimal columns accept strings). */
export interface OrderLineWriteRow {
  productId: string;
  productName: string;
  unitPrice: string;
  quantity: number;
}

export interface OrderWriteRow {
  id: string;
  customerName: string;
  status: OrderStatus;
  lines: OrderLineWriteRow[];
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
          unitPrice: Money.fromDollars(line.unitPrice.toFixed(2)),
          quantity: new Quantity(line.quantity),
        }),
    ),
  });
}

export function toOrderPersistence(order: Order): OrderWriteRow {
  return {
    id: order.id,
    customerName: order.customerName,
    status: order.status,
    lines: order.lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      unitPrice: line.unitPrice.toDollars(),
      quantity: line.quantity.value,
    })),
  };
}
