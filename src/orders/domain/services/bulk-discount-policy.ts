import { Money } from '../../../shared/domain/value-objects/money.js';
import type { OrderLine } from '../entities/order-line.js';
import type { DiscountPolicy } from './discount-policy.js';

/**
 * The Bulk Discount rule: an order whose total quantity across all
 * lines is 10 or more gets 5% off its subtotal, rounded half-up to the cent.
 *
 * It lives in domain/services/ because it is not about one Order Line
 * alone — it needs the whole set of lines to decide.
 */
export class BulkDiscountPolicy implements DiscountPolicy {
  static readonly MIN_TOTAL_QUANTITY = 10;
  static readonly DISCOUNT_PERCENT = 5;

  discountFor(lines: readonly OrderLine[]): Money {
    const totalQuantity = lines.reduce(
      (sum, line) => sum + line.quantity.value,
      0,
    );
    if (totalQuantity < BulkDiscountPolicy.MIN_TOTAL_QUANTITY) {
      return Money.zero();
    }

    const subtotal = lines.reduce(
      (sum, line) => sum.add(line.lineAmount()),
      Money.zero(),
    );
    return subtotal.percent(BulkDiscountPolicy.DISCOUNT_PERCENT);
  }
}
