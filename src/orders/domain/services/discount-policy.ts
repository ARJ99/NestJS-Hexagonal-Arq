import type { Money } from '../../../shared/domain/value-objects/money.js';
import type { OrderLine } from '../entities/order-line.js';

/**
 * A domain service contract: a rule that spans several Order Lines
 * and does not naturally belong to a single entity.
 */
export interface DiscountPolicy {
  discountFor(lines: readonly OrderLine[]): Money;
}
