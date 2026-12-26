import { Order, OrderStatus } from '../../../../../domain/entities/order.js';
import { BulkDiscountPolicy } from '../../../../../domain/services/bulk-discount-policy.js';

export interface OrderLineResponse {
  productId: string;
  productName: string;
  unitPrice: string;
  quantity: number;
  lineAmount: string;
}

export interface OrderResponse {
  id: string;
  customerName: string;
  status: OrderStatus;
  lines: OrderLineResponse[];
  subtotal: string;
  discount: string;
  total: string;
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
      unitPrice: line.unitPrice.toDollars(),
      quantity: line.quantity.value,
      lineAmount: line.lineAmount().toDollars(),
    })),
    subtotal: totals.subtotal.toDollars(),
    discount: totals.discount.toDollars(),
    total: totals.total.toDollars(),
  };
}
