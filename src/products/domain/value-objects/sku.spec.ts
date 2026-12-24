import { InvalidSkuError } from '../errors/invalid-sku.error.js';
import { Sku } from './sku.js';

describe('Sku', () => {
  it('trims and uppercases the input', () => {
    expect(new Sku('  cof-001 ').value).toBe('COF-001');
  });

  it('accepts 3 to 20 characters of A-Z, 0-9 and dashes', () => {
    expect(new Sku('ABC').value).toBe('ABC');
    expect(new Sku('A'.repeat(20)).value).toBe('A'.repeat(20));
  });

  it.each([
    'AB',
    'A'.repeat(21),
    'AB C',
    'AB_C',
    'AB.C',
    '',
    '   ',
  ])('rejects %j', (raw) => {
    expect(() => new Sku(raw)).toThrow(InvalidSkuError);
  });

  it('compares normalized values', () => {
    expect(new Sku('cof-001').equals(new Sku('COF-001'))).toBe(true);
    expect(new Sku('COF-001').equals(new Sku('COF-002'))).toBe(false);
  });
});
