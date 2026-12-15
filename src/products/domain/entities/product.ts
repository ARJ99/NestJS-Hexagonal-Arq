import { PriceFloorViolationError } from '../errors/price-floor-violation.error.js';

export interface ProductProps {
  id: string;
  name: string;
  costPrice: number;
  salePrice: number;
}

export class Product {
  readonly id: string;
  readonly name: string;
  readonly costPrice: number;
  private _salePrice: number;

  constructor(props: ProductProps) {
    Product.assertPriceFloor(props.salePrice, props.costPrice);
    this.id = props.id;
    this.name = props.name;
    this.costPrice = props.costPrice;
    this._salePrice = props.salePrice;
  }

  get salePrice(): number {
    return this._salePrice;
  }

  changePrice(newSalePrice: number): void {
    Product.assertPriceFloor(newSalePrice, this.costPrice);
    this._salePrice = newSalePrice;
  }

  private static assertPriceFloor(salePrice: number, costPrice: number): void {
    if (salePrice < costPrice) {
      throw new PriceFloorViolationError(salePrice, costPrice);
    }
  }
}
