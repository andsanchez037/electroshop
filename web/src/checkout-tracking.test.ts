import { beforeEach, describe, expect, it, vi } from 'vitest';
import { trackingToken } from './data/checkout-client';

const a = { token: 'a'.repeat(64), reference: 'ES-0000000000000001', preference: 'preference-a' };
const b = { token: 'b'.repeat(64), reference: 'ES-0000000000000002', preference: 'preference-b' };
const key = 'electroshop-payment-return';
const view = (path: string) => {
  history.pushState(null, '', path);
  return trackingToken();
};
const select = (context: typeof a) => sessionStorage.setItem(key, JSON.stringify(context));
const callback = '/pedido/retorno/?orden=';

beforeEach(() => {
  sessionStorage.clear();
  history.replaceState(null, '', '/pedido/');
});

describe('guest tracking context', () => {
  it.each(['approved', 'pending', 'failure'])('restores the active capability for a matching %s return and reload', (status) => {
    select(a);
    expect(view(callback + a.reference + '&status=' + status)).toBe(a.token);
    expect(location.search).toBe('');
    expect(trackingToken()).toBe(a.token);
  });

  it('keeps different manual history entries independent of the payment return', () => {
    select(a);
    expect(view('/pedido/#' + a.token)).toBe(a.token);
    const firstEntry = history.state;
    expect(view('/pedido/#' + b.token)).toBe(b.token);
    const secondEntry = history.state;
    history.replaceState(firstEntry, '', '/pedido/');
    expect(trackingToken()).toBe(a.token);
    history.replaceState(secondEntry, '', '/pedido/');
    expect(trackingToken()).toBe(b.token);
    expect(view(callback + a.reference)).toBe(a.token);
  });

  it('rejects stale return entries, mixed identifiers and fragments supplied with callbacks', () => {
    select(a);
    expect(view(callback + a.reference)).toBe(a.token);
    select(b);
    expect(trackingToken()).toBeUndefined();
    expect(view(callback + a.reference + '&preference_id=' + b.preference)).toBeUndefined();
    expect(view(callback + b.reference + '&orden=' + a.reference)).toBeUndefined();
    expect(view(callback + a.reference + '#' + b.token)).toBeUndefined();
    expect(view(callback + b.reference + '#' + a.token)).toBe(b.token);
  });

  it('requires an exact preference for older links and rejects status and references alone', () => {
    select(a);
    expect(view('/pedido/?status=approved&external_reference=' + a.reference)).toBeUndefined();
    expect(view('/pedido/?preference_id=' + b.preference)).toBeUndefined();
    expect(view('/pedido/?preference_id=' + a.preference)).toBe(a.token);
    expect(view('/pedido/retorno/')).toBeUndefined();
  });

  it('fails closed with missing context or invalid links, and accepts an explicitly recovered fragment', () => {
    expect(view(callback + a.reference)).toBeUndefined();
    expect(view('/pedido/#invalid')).toBeUndefined();
    expect(view('/pedido/')).toBeUndefined();
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    try {
      expect(view('/pedido/#' + a.token)).toBe(a.token);
      expect(location.hash).toBe('#' + a.token);
      expect(trackingToken()).toBe(a.token);
    } finally {
      blocked.mockRestore();
    }
  });
});
