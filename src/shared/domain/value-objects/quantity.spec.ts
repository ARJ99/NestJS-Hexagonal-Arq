import { InvalidQuantityError } from '../errors/invalid-quantity.error.js';
import { Quantity } from './quantity.js';

describe('Quantity', () => {
  it('accepts whole numbers from 1 to 999', () => {
    expect(new Quantity(1).value).toBe(1);
    expect(new Quantity(999).value).toBe(999);
  });

  it.each([0, 1000, -1, 1.5, Number.NaN])('rejects %s', (value) => {
    expect(() => new Quantity(value)).toThrow(InvalidQuantityError);
  });

  it('adds two quantities', () => {
    expect(new Quantity(2).add(new Quantity(3)).value).toBe(5);
  });

  it('refuses a sum above 999', () => {
    expect(() => new Quantity(600).add(new Quantity(400))).toThrow(
      InvalidQuantityError,
    );
  });

  it('compares by value', () => {
    expect(new Quantity(3).equals(new Quantity(3))).toBe(true);
    expect(new Quantity(3).equals(new Quantity(4))).toBe(false);
  });
});
