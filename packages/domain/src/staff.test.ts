import { describe, expect, it } from 'vitest';
import { afterWrongPin, initials, newStaffSchema, PIN_LOCK_MINUTES, PIN_TRIES, pinSchema, signInSchema, staffNameSchema } from './staff';

describe('PINs', () => {
  it.each(['0000', '1234', '9876'])('accepts %s', (pin) => {
    expect(pinSchema.safeParse(pin).success).toBe(true);
  });
  it.each(['', '123', '12345', '12a4', ' 1234', '१२३४'])('refuses %j', (pin) => {
    expect(pinSchema.safeParse(pin).success).toBe(false);
  });
});

describe('staff names', () => {
  it('tidies spaces', () => {
    expect(staffNameSchema.parse('  Asha   Patil ')).toBe('Asha Patil');
  });
  it('refuses an empty or very long name', () => {
    expect(staffNameSchema.safeParse('   ').success).toBe(false);
    expect(staffNameSchema.safeParse('x'.repeat(31)).success).toBe(false);
  });
  it('checks a new staff member as a whole', () => {
    expect(newStaffSchema.parse({ name: ' Kiran ', pin: '3333' })).toEqual({ name: 'Kiran', pin: '3333' });
    expect(newStaffSchema.safeParse({ name: 'Kiran', pin: '33' }).success).toBe(false);
  });
});

describe('signing in', () => {
  it('needs a staff id and a PIN', () => {
    expect(signInSchema.safeParse({ staffId: 2, pin: '2222' }).success).toBe(true);
    expect(signInSchema.safeParse({ staffId: '2', pin: '2222' }).success).toBe(false);
    expect(signInSchema.safeParse({ pin: '2222' }).success).toBe(false);
  });
});

describe('wrong PINs', () => {
  const now = new Date('2026-12-12T05:00:00Z');

  it(`counts up to ${PIN_TRIES} tries`, () => {
    expect(afterWrongPin(0, now)).toEqual({ failed: 1, lockedUntil: null });
    expect(afterWrongPin(PIN_TRIES - 2, now)).toEqual({ failed: PIN_TRIES - 1, lockedUntil: null });
  });

  it(`locks for ${PIN_LOCK_MINUTES} minutes on the last try, and starts counting again after`, () => {
    expect(afterWrongPin(PIN_TRIES - 1, now)).toEqual({ failed: 0, lockedUntil: new Date('2026-12-12T05:05:00Z') });
  });
});

describe('initials', () => {
  it.each([
    ['Asha', 'A'],
    ['om kale', 'OK'],
    ['Ravi Kumar Sharma', 'RS'],
    ['  Owner ', 'O'],
  ])('%j → %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
