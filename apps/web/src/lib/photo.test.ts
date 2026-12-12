import { describe, expect, it } from 'vitest';
import { fitWithin } from './photo';

describe('shrinking a photo before it is sent (D32)', () => {
  it('brings the long side down to 1600 px and keeps the shape', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 }); // iPad camera, held sideways
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 }); // held upright
  });
  it('never makes a small photo bigger', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
