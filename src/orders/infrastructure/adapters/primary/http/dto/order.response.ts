import { Order, OrderStatus } from '../../../../../domain/entities/order.js';
import { BulkDiscountPolicy } from '../../../../../domain/services/bulk-discount-policy.js';

export interface OrderLineResponse {
  productId: string;
  productName: string;
  unitPriceCents: number;
  quantity: number;
  lineAmountCents: number;
}

export interface OrderResponse {
  id: string;
  customerName: string;
  status: OrderStatus;
  lines: OrderLineResponse[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
}

const discountPolicy = new BulkDiscountPolicy();

export function toOrderResponse(order: Order): OrderResponse {
  const totals = order.totals(discountPolicy);
  return {
    id: order.id,
    customerName: order.customerName,
    status: order.status,
    lines: order.lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      unitPriceCents: line.unitPrice.cents,
      quantity: line.quantity.value,
      lineAmountCents: line.lineAmount().cents,
    })),
    subtotalCents: totals.subtotal.cents,
    discountCents: totals.discount.cents,
    totalCents: totals.total.cents,
  };
}
