import { Product } from './product.js';

describe('Product', () => {
  describe('creation', () => {
    it('is created when the sale price is not below the cost price', () => {
      const product = new Product({
        id: 'p1',
        name: 'Coffee beans',
        costPrice: 8,
        salePrice: 12,
      });

      expect(product.id).toBe('p1');
      expect(product.name).toBe('Coffee beans');
      expect(product.costPrice).toBe(8);
      expect(product.salePrice).toBe(12);
    });

    it('refuses to be created with a sale price below the cost price', () => {
      expect(
        () =>
          new Product({
            id: 'p1',
            name: 'Coffee beans',
            costPrice: 10,
            salePrice: 5,
          }),
      ).toThrow(/sale price/i);
    });
  });

  describe('changePrice', () => {
    let product: Product;

    beforeEach(() => {
      product = new Product({
        id: 'p1',
        name: 'Coffee beans',
        costPrice: 8,
        salePrice: 12,
      });
    });

    it('accepts a new sale price at or above the cost price', () => {
      product.changePrice(15);
      expect(product.salePrice).toBe(15);

      product.changePrice(8); // exactly the cost price is allowed
      expect(product.salePrice).toBe(8);
    });

    it('refuses a new sale price below the cost price', () => {
      expect(() => product.changePrice(7)).toThrow(/sale price/i);
      expect(product.salePrice).toBe(12); // unchanged
    });
  });
});
