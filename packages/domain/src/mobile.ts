/**
 * Indian mobile numbers as staff type them from the slip: "98200 12345",
 * "+91 98200 12345", "098200-12345". Stored as the 10 digits.
 */

/** The 10 digits, or null if it isn't a 10-digit Indian mobile number. */
export function normaliseMobile(input: string): string | null {
  let digits = input.replace(/[\s\-().]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** "9820012345" → "98200 12345", the way it is read out on the phone. */
export function formatMobile(digits: string): string {
  return /^\d{10}$/.test(digits) ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}
