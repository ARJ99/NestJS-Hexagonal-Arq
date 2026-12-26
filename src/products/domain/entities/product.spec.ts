import { Money } from '../../../shared/domain/value-objects/money.js';
import { InvalidProductNameError } from '../errors/invalid-product-name.error.js';
import { PriceFloorViolationError } from '../errors/price-floor-violation.error.js';
import { Sku } from '../value-objects/sku.js';
import { Product } from './product.js';

function makeProduct(overrides: Partial<{ costPrice: string; salePrice: string; name: string }> = {}): Product {
  return new Product({
    id: 'p1',
    sku: new Sku('COF-001'),
    name: overrides.name ?? 'Coffee beans',
    costPrice: Money.fromDollars(overrides.costPrice ?? '8.00'),
    salePrice: Money.fromDollars(overrides.salePrice ?? '12.00'),
  });
}

describe('Product', () => {
  it('refuses a sale price below the cost price (Price Floor)', () => {
    expect(() =>
      makeProduct({ costPrice: '10.00', salePrice: '5.00' }),
    ).toThrow(PriceFloorViolationError);
  });

  it('allows a sale price equal to the cost price', () => {
    const product = makeProduct({ costPrice: '10.00', salePrice: '10.00' });
    expect(product.salePrice.toDollars()).toBe('10.00');
  });

  it('refuses a price change below the cost price', () => {
    const product = makeProduct({ costPrice: '8.00', salePrice: '12.00' });
    expect(() => product.changePrice(Money.fromDollars('7.00'))).toThrow(
      PriceFloorViolationError,
    );
    expect(product.salePrice.toDollars()).toBe('12.00');
  });

  it('changes the sale price when it stays above the Price Floor', () => {
    const product = makeProduct({ costPrice: '8.00', salePrice: '12.00' });
    product.changePrice(Money.fromDollars('15.00'));
    expect(product.salePrice.toDollars()).toBe('15.00');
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
