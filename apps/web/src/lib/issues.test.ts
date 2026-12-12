import { paymentSchema } from '@jcoms/domain';
import { describe, expect, it } from 'vitest';
import { issuesOf } from './issues';

describe('a form\'s problems by field', () => {
  it('names each field once, with what to do', () => {
    const result = paymentSchema.safeParse({ direction: 'in', amount: 0, method: null, reference: '' });
    expect(result.success).toBe(false);
    expect(issuesOf(result.error!)).toEqual({ amount: 'Enter the amount', method: 'Pick how it was paid' });
  });
});
