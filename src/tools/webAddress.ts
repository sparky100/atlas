/**
 * A web address a person can open: only http and https. Anything else
 * (a `javascript:` address, a file path, half a typed address) is not a link, so
 * it is shown as plain text and the Open control stays off.
 */
export function webAddress(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  if (text === '' || /\s/.test(text)) return null;
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
