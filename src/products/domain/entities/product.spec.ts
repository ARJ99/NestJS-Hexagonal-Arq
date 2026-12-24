import { Money } from '../../../shared/domain/value-objects/money.js';
import { InvalidProductNameError } from '../errors/invalid-product-name.error.js';
import { PriceFloorViolationError } from '../errors/price-floor-violation.error.js';
import { Sku } from '../value-objects/sku.js';
import { Product } from './product.js';

function makeProduct(overrides: Partial<{ costPriceCents: number; salePriceCents: number; name: string }> = {}): Product {
  return new Product({
    id: 'p1',
    sku: new Sku('COF-001'),
    name: overrides.name ?? 'Coffee beans',
    costPrice: Money.fromCents(overrides.costPriceCents ?? 800),
    salePrice: Money.fromCents(overrides.salePriceCents ?? 1200),
  });
}

describe('Product', () => {
  it('refuses a sale price below the cost price (Price Floor)', () => {
    expect(() =>
      makeProduct({ costPriceCents: 1000, salePriceCents: 500 }),
    ).toThrow(PriceFloorViolationError);
  });

  it('allows a sale price equal to the cost price', () => {
    const product = makeProduct({ costPriceCents: 1000, salePriceCents: 1000 });
    expect(product.salePrice.cents).toBe(1000);
  });

  it('refuses a price change below the cost price', () => {
    const product = makeProduct({ costPriceCents: 800, salePriceCents: 1200 });
    expect(() => product.changePrice(Money.fromCents(700))).toThrow(
      PriceFloorViolationError,
    );
    expect(product.salePrice.cents).toBe(1200);
  });

  it('changes the sale price when it stays above the Price Floor', () => {
    const product = makeProduct({ costPriceCents: 800, salePriceCents: 1200 });
    product.changePrice(Money.fromCents(1500));
    expect(product.salePrice.cents).toBe(1500);
  });

  it('trims the name and refuses an empty one', () => {
    expect(makeProduct({ name: '  Tea ' }).name).toBe('Tea');
    expect(() => makeProduct({ name: '   ' })).toThrow(InvalidProductNameError);
  });

  it('keeps its SKU value object', () => {
    const product = makeProduct();
    expect(product.sku.value).toBe('COF-001');
  });
});
