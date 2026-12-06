// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkoutInput } from '../netlify/lib/commerce';
import { addressLength, addressLimits } from './data/checkout-address';

const form = {
  method: 'manual', items: [{ sku: 'QA-FIXTURE', quantity: 1 }], name: 'Fixture', email: 'buyer@example.invalid', phone: '5550001234',
  address: { postal_code: '01000', state: 'Fixture', municipality: 'Fixture', neighborhood: 'Fixture',
    street: 'Example', exterior: '12', interior: 'A', instructions: 'Sample' },
};

describe('shared Mexico delivery address limits', () => {
  it.each([['street',120],['exterior',20],['interior',20],['instructions',200]] as const)(
    '%s accepts exactly %s characters and rejects one more', (field, limit) => {
      expect(addressLimits[field]).toBe(limit);
      const accepted = '🧪'.repeat(limit);
      expect(addressLength(' ' + accepted + ' ')).toBe(limit);
      expect(checkoutInput({ ...form, address: { ...form.address, [field]: ' ' + accepted + ' ' } }, true))
        .toMatchObject({ address: { [field]: accepted } });
      expect(() => checkoutInput({ ...form, address: { ...form.address, [field]: accepted + 'a' } }, true))
        .toThrow('invalid_input');
    },
  );
  it('keeps interior and instructions optional', () => {
    const result = checkoutInput({ ...form, address: { ...form.address, interior: '', instructions: undefined } }, true);
    expect(result).toMatchObject({ address: { interior: undefined, instructions: undefined } });
  });
});
