import { Money } from '../../../shared/domain/value-objects/money.js';
import { Quantity } from '../../../shared/domain/value-objects/quantity.js';

export interface OrderLineProps {
  productId: string;
  productName: string;
  /** Price Snapshot: the product's Sale Price when the line was added. */
  unitPrice: Money;
  quantity: Quantity;
}

/**
 * One Product on an Order. An Order Line is an entity inside the Order
 * aggregate: its identity is its productId, and it is only ever changed
 * through its parent Order.
 */
export class OrderLine {
  readonly productId: string;
  readonly productName: string;
  readonly unitPrice: Money;
  readonly quantity: Quantity;

  constructor(props: OrderLineProps) {
    this.productId = props.productId;
    this.productName = props.productName;
    this.unitPrice = props.unitPrice;
    this.quantity = props.quantity;
  }

  lineAmount(): Money {
    return this.unitPrice.multiplyBy(this.quantity.value);
  }

  withQuantity(quantity: Quantity): OrderLine {
    // A new line keeps the original Price Snapshot; only the quantity moves.
    return new OrderLine({
      productId: this.productId,
      productName: this.productName,
      unitPrice: this.unitPrice,
      quantity,
    });
  }
}
