import { InvalidProductNameError } from '../errors/invalid-product-name.error.js';
import { PriceFloorViolationError } from '../errors/price-floor-violation.error.js';
import { Money } from '../../../shared/domain/value-objects/money.js';
import { Sku } from '../value-objects/sku.js';

export interface ProductProps {
  id: string;
  sku: Sku;
  name: string;
  costPrice: Money;
  salePrice: Money;
}

export class Product {
  readonly id: string;
  readonly sku: Sku;
  readonly name: string;
  readonly costPrice: Money;
  #salePrice: Money;

  constructor(props: ProductProps) {
    const name = typeof props.name === 'string' ? props.name.trim() : '';
    if (name.length === 0) {
      throw new InvalidProductNameError();
    }
    Product.assertPriceFloor(props.salePrice, props.costPrice);

    this.id = props.id;
    this.sku = props.sku;
    this.name = name;
    this.costPrice = props.costPrice;
    this.#salePrice = props.salePrice;
  }

  get salePrice(): Money {
    return this.#salePrice;
  }

  changePrice(newSalePrice: Money): void {
    Product.assertPriceFloor(newSalePrice, this.costPrice);
    this.#salePrice = newSalePrice;
  }

  private static assertPriceFloor(salePrice: Money, costPrice: Money): void {
    if (salePrice.lessThan(costPrice)) {
      throw new PriceFloorViolationError(
        salePrice.toDollars(),
        costPrice.toDollars(),
      );
    }
  }
}
