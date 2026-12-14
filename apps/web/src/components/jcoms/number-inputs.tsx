import {
  formatINR,
  formatMobile,
  gramsToDecimal,
  normaliseMobile,
  parseGrams,
  parseRupees,
  type Mg,
  type Paise,
} from '@jcoms/domain';
import { useState, type ReactNode } from 'react';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/*
 * Inputs for money, weights and mobile numbers (docs/DESIGN_SYSTEM.md §10).
 * Staff type freely; the value is read when they leave the field and written back
 * the standard way. An empty field means "not given" (null), never zero.
 */

interface TypedInputProps<T> {
  label: ReactNode;
  value: T | null;
  onValueChange: (value: T | null) => void;
  hint?: ReactNode;
  /** A problem found when saving ("Enter the amount"); a mistyped value shows its own. */
  error?: string;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

function useTypedText<T>(value: T | null, show: (v: T) => string, read: (text: string) => T | null) {
  const [text, setText] = useState(() => (value === null ? '' : show(value)));
  const [left, setLeft] = useState(false);
  // Follow a value changed from outside (e.g. a known customer filled in).
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value === null ? text.trim() !== '' && read(text) !== null : read(text) !== value) {
      setText(value === null ? '' : show(value));
    }
  }
  const parsed = text.trim() === '' ? null : read(text);
  const invalid = left && text.trim() !== '' && parsed === null;
  return { text, setText, parsed, invalid, setLeft };
}

const rupeesText = (p: Paise) => formatINR(p).replace('₹', '');

/** `suffix`: what the amount is for, at the end of the field ("/10 g" beside a rate). */
export function MoneyInput({ label, value, onValueChange, hint, error, required, placeholder, className, suffix }: TypedInputProps<Paise> & { suffix?: ReactNode }) {
  const t = useTypedText(value, rupeesText, parseRupees);
  return (
    <Field
      label={label}
      hint={hint}
      required={required}
      className={className}
      error={t.invalid ? 'Enter an amount like 12,500 or 12,500.50.' : error}
    >
      {(control) => (
        <Input
          {...control}
          prefix="₹"
          suffix={suffix}
          align="end"
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          value={t.text}
          onChange={(e) => {
            t.setText(e.target.value);
            const next = e.target.value.trim() === '' ? null : parseRupees(e.target.value);
            if (next !== null || e.target.value.trim() === '') onValueChange(next);
          }}
          onBlur={() => {
            t.setLeft(true);
            if (t.parsed !== null) t.setText(rupeesText(t.parsed));
          }}
        />
      )}
    </Field>
  );
}

export function WeightInput({ label, value, onValueChange, hint, required, placeholder, className }: TypedInputProps<Mg>) {
  const t = useTypedText(value, gramsToDecimal, parseGrams);
  return (
    <Field
      label={label}
      hint={hint}
      required={required}
      className={className}
      error={t.invalid ? 'Enter grams with up to 3 decimals, like 10.456.' : undefined}
    >
      {(control) => (
        <Input
          {...control}
          suffix="g"
          align="end"
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          value={t.text}
          onChange={(e) => {
            t.setText(e.target.value);
            const next = e.target.value.trim() === '' ? null : parseGrams(e.target.value);
            if (next !== null || e.target.value.trim() === '') onValueChange(next);
          }}
          onBlur={() => {
            t.setLeft(true);
            if (t.parsed !== null) t.setText(gramsToDecimal(t.parsed));
          }}
        />
      )}
    </Field>
  );
}

/** Value is the 10 digits. `hint` is where the caller shows "Priya Shah · owes ₹18,400". */
export function MobileInput({ label, value, onValueChange, hint, required, placeholder, className }: TypedInputProps<string>) {
  const t = useTypedText(value, formatMobile, normaliseMobile);
  return (
    <Field
      label={label}
      hint={hint}
      required={required}
      className={className}
      error={t.invalid ? 'Enter the 10-digit mobile number.' : undefined}
    >
      {(control) => (
        <Input
          {...control}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          className="tabular-nums"
          placeholder={placeholder}
          value={t.text}
          onChange={(e) => {
            t.setText(e.target.value);
            onValueChange(normaliseMobile(e.target.value));
          }}
          onBlur={() => {
            t.setLeft(true);
            if (t.parsed !== null) t.setText(formatMobile(t.parsed));
          }}
        />
      )}
    </Field>
  );
}
