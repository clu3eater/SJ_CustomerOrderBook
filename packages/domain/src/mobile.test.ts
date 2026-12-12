import { describe, expect, it } from 'vitest';
import { formatMobile, normaliseMobile } from './mobile';

describe('normaliseMobile', () => {
  it.each([
    ['9820012345', '9820012345'],
    ['98200 12345', '9820012345'],
    ['+91 98200 12345', '9820012345'],
    ['+91-98200-12345', '9820012345'],
    ['919820012345', '9820012345'],
    ['09820012345', '9820012345'],
    [' 6000000000 ', '6000000000'],
  ])('reads %j as %s', (input, expected) => {
    expect(normaliseMobile(input)).toBe(expected);
  });

  it.each(['', '98200', '982001234', '98200123456', '5820012345', '022 2345 6789', 'abc'])(
    'refuses %j',
    (input) => {
      expect(normaliseMobile(input)).toBeNull();
    },
  );
});

describe('formatMobile', () => {
  it('splits 5 + 5', () => {
    expect(formatMobile('9820012345')).toBe('98200 12345');
  });
  it('leaves anything else alone', () => {
    expect(formatMobile('98200')).toBe('98200');
  });
});
